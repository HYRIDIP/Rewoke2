const User = require('../models/User');
const Transaction = require('../models/Transaction');
const Station = require('../models/Station');

// @desc    Create payment for deposit/topup via YooMoney
// @route   POST /api/payment/create
// @access  Private
const createPayment = async (req, res) => {
    try {
        const { amount, type, description } = req.body;
        const user = await User.findById(req.user.id);

        if (!['deposit', 'topup'].includes(type)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid payment type'
            });
        }

        if (amount <= 0) {
            return res.status(400).json({
                success: false,
                message: 'Amount must be greater than 0'
            });
        }

        const yoomoney = req.app.get('yoomoney');
        const paymentResult = await yoomoney.quickPayment(
            user._id.toString(),
            amount,
            description || `${type} payment for ${user.username}`
        );

        // Save transaction
        const transaction = await Transaction.create({
            userId: user._id,
            type: type,
            amount: amount,
            description: description || `${type} payment`,
            status: paymentResult.demo ? 'completed' : 'pending',
            yoomoneyPaymentId: paymentResult.payment_id,
            metadata: {
                paymentData: paymentResult,
                type: type,
                demo: paymentResult.demo || false
            }
        });

        // Если демо-режим, сразу начисляем средства
        if (paymentResult.demo) {
            if (type === 'topup') {
                user.balance += amount;
            } else if (type === 'deposit') {
                user.deposit += amount;
            }
            await user.save();
        }

        res.json({
            success: true,
            message: paymentResult.demo ? 
                'Demo payment processed successfully' : 
                'Payment initiated. Redirect to YooMoney required.',
            data: {
                payment_id: paymentResult.payment_id,
                status: paymentResult.status,
                amount: amount,
                ...(paymentResult.authorization_url && { authorization_url: paymentResult.authorization_url }),
                demo: paymentResult.demo || false,
                transaction_id: transaction._id
            }
        });

    } catch (error) {
        console.error('Payment creation error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Payment creation failed'
        });
    }
};

// @desc    Handle YooMoney webhook
// @route   POST /api/payment/webhook
// @access  Public
const handleWebhook = async (req, res) => {
    try {
        // В реальном приложении здесь должна быть проверка подписи
        const { event, object } = req.body;

        if (event === 'payment.succeeded') {
            const payment = object;
            
            const transaction = await Transaction.findOne({
                yoomoneyPaymentId: payment.id
            }).populate('userId');

            if (transaction && transaction.status === 'pending') {
                const user = transaction.userId;

                if (transaction.type === 'topup') {
                    user.balance += transaction.amount;
                } else if (transaction.type === 'deposit') {
                    user.deposit += transaction.amount;
                }

                transaction.status = 'completed';
                transaction.metadata.paymentStatus = payment.status;
                transaction.metadata.processedAt = new Date();
                
                await user.save();
                await transaction.save();

                console.log(`Payment ${payment.id} processed successfully`);
            }
        }

        res.status(200).json({ success: true });

    } catch (error) {
        console.error('Webhook error:', error);
        res.status(500).json({ success: false, error: error.message });
    }
};

// @desc    Process rent payment
// @route   POST /api/payment/rent
// @access  Private
const processRent = async (req, res) => {
    try {
        const { stationId, hours } = req.body;
        const user = await User.findById(req.user.id);
        const station = await Station.findById(stationId);

        if (!station) {
            return res.status(404).json({
                success: false,
                message: 'Station not found'
            });
        }

        if (station.availableCount === 0) {
            return res.status(400).json({
                success: false,
                message: 'No available powerbanks at this station'
            });
        }

        const rentAmount = station.pricePerHour * hours;
        const totalAmount = rentAmount + station.depositAmount;

        if (user.balance + user.deposit < totalAmount) {
            return res.status(400).json({
                success: false,
                message: 'Insufficient funds'
            });
        }

        // Списание средств
        let depositDeduction = Math.min(user.deposit, station.depositAmount);
        let balanceDeduction = totalAmount - depositDeduction;

        user.deposit -= depositDeduction;
        user.balance -= balanceDeduction;

        // Создание транзакции аренды
        const rentTransaction = await Transaction.create({
            userId: user._id,
            type: 'rent',
            amount: totalAmount,
            description: `Rent at station ${station.name} for ${hours} hours`,
            status: 'completed',
            stationId: station._id,
            metadata: {
                hours: hours,
                pricePerHour: station.pricePerHour,
                depositAmount: station.depositAmount,
                rentAmount: rentAmount,
                totalAmount: totalAmount,
                stationName: station.name
            }
        });

        // Поиск доступного слота
        const availableSlot = station.slots.find(slot => 
            slot.isOccupied && slot.isCharged
        );

        if (!availableSlot) {
            // Возвращаем средства, если слот не найден
            user.deposit += depositDeduction;
            user.balance += balanceDeduction;
            await user.save();
            
            // Отменяем транзакцию
            await Transaction.findByIdAndUpdate(rentTransaction._id, {
                status: 'failed',
                metadata: { ...rentTransaction.metadata, error: 'No available slots' }
            });

            return res.status(400).json({
                success: false,
                message: 'No available slots despite counter'
            });
        }

        // Устанавливаем текущую аренду
        user.currentRent = {
            stationId: station._id,
            powerbankId: availableSlot.powerbankId,
            startTime: new Date(),
            hours: hours,
            totalCost: totalAmount
        };

        // Помечаем слот как занятый
        availableSlot.isCharged = false;

        await user.save();
        await station.save();

        res.json({
            success: true,
            message: 'Rent started successfully',
            data: {
                powerbankId: availableSlot.powerbankId,
                slotNumber: availableSlot.slotNumber,
                totalAmount: totalAmount,
                rentAmount: rentAmount,
                depositAmount: station.depositAmount,
                endTime: new Date(Date.now() + hours * 60 * 60 * 1000),
                transactionId: rentTransaction._id,
                stationName: station.name
            }
        });

    } catch (error) {
        console.error('Rent processing error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Rent processing failed'
        });
    }
};

// @desc    Process return and refund
// @route   POST /api/payment/return
// @access  Private
const processReturn = async (req, res) => {
    try {
        const user = await User.findById(req.user.id);

        if (!user.currentRent || !user.currentRent.stationId) {
            return res.status(400).json({
                success: false,
                message: 'No active rental'
            });
        }

        const station = await Station.findById(user.currentRent.stationId);
        const rentalDuration = Math.ceil((new Date() - user.currentRent.startTime) / (1000 * 60 * 60));
        const rentAmount = station.pricePerHour * rentalDuration;
        const refundAmount = Math.max(0, station.depositAmount - rentAmount);

        // Возврат средств
        if (refundAmount > 0) {
            user.balance += refundAmount;
        }

        // Создание транзакции возврата
        const refundTransaction = await Transaction.create({
            userId: user._id,
            type: 'refund',
            amount: refundAmount,
            description: `Refund for rental at ${station.name}, duration: ${rentalDuration}h`,
            status: 'completed',
            stationId: station._id,
            metadata: {
                rentalDuration: rentalDuration,
                rentAmount: rentAmount,
                originalDeposit: station.depositAmount,
                refundAmount: refundAmount,
                powerbankId: user.currentRent.powerbankId
            }
        });

        // Сброс текущей аренды
        user.currentRent = {
            stationId: null,
            powerbankId: null,
            startTime: null
        };

        await user.save();

        res.json({
            success: true,
            message: 'Return processed successfully',
            data: {
                rentalDuration: rentalDuration,
                rentAmount: rentAmount,
                refundAmount: refundAmount,
                depositAmount: station.depositAmount,
                transactionId: refundTransaction._id
            }
        });

    } catch (error) {
        console.error('Return processing error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Return processing failed'
        });
    }
};

// @desc    Get payment history
// @route   GET /api/payment/history
// @access  Private
const getPaymentHistory = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 10;
        const skip = (page - 1) * limit;

        const transactions = await Transaction.find({ userId: req.user.id })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate('stationId', 'name stationId');

        const total = await Transaction.countDocuments({ userId: req.user.id });

        res.json({
            success: true,
            data: transactions,
            pagination: {
                page,
                limit,
                total,
                pages: Math.ceil(total / limit)
            }
        });

    } catch (error) {
        console.error('Payment history error:', error);
        res.status(500).json({
            success: false,
            message: error.message || 'Failed to get payment history'
        });
    }
};

module.exports = {
    createPayment,
    handleWebhook,
    processRent,
    processReturn,
    getPaymentHistory
};