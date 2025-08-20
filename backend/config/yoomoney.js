const axios = require('axios');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');

class YooMoneyClient {
    constructor() {
        this.clientId = process.env.YOOMONEY_CLIENT_ID;
        this.redirectUri = process.env.YOOMONEY_REDIRECT_URI || `${process.env.CLIENT_URL || 'http://localhost:3000'}/profile`;
        this.scope = process.env.YOOMONEY_SCOPE || 'account-info payment-p2p payment-shop';
        
        this.isConfigured = !!(this.clientId);
        
        if (this.isConfigured) {
            console.log('✅ YooMoney client configured successfully');
        } else {
            console.warn('⚠️ YooMoney client not configured');
            console.warn('💡 Set YOOMONEY_CLIENT_ID environment variable for payment functionality');
        }
    }

    // Генерация URL для авторизации
    getAuthorizationUrl(state = '') {
        if (!this.isConfigured) {
            throw new Error('YooMoney is not configured');
        }

        const params = new URLSearchParams({
            client_id: this.clientId,
            response_type: 'code',
            redirect_uri: this.redirectUri,
            scope: this.scope,
            state: state || uuidv4()
        });

        return `https://yoomoney.ru/oauth/authorize?${params.toString()}`;
    }

    // Получение access token по коду
    async getAccessToken(code) {
        if (!this.isConfigured) {
            throw new Error('YooMoney is not configured');
        }

        try {
            const response = await axios.post('https://yoomoney.ru/oauth/token', {
                code: code,
                client_id: this.clientId,
                grant_type: 'authorization_code',
                redirect_uri: this.redirectUri
            }, {
                headers: {
                    'Content-Type': 'application/x-www-form-urlencoded'
                }
            });

            return response.data;
        } catch (error) {
            console.error('YooMoney token error:', error.response?.data || error.message);
            throw new Error('Failed to get access token');
        }
    }

    // Создание платежа
    async createPayment(accessToken, paymentData) {
        try {
            const response = await axios.post('https://yoomoney.ru/api/request-payment', {
                pattern_id: 'p2p',
                to: paymentData.to, // Номер кошелька получателя
                amount: paymentData.amount,
                message: paymentData.message,
                label: paymentData.label,
                test: process.env.NODE_ENV !== 'production',
                success_url: paymentData.success_url
            }, {
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/x-www-form-urlencoded'
                }
            });

            return response.data;
        } catch (error) {
            console.error('YooMoney payment error:', error.response?.data || error.message);
            throw new Error('Payment creation failed');
        }
    }

    // Подтверждение платежа
    async processPayment(accessToken, requestId) {
        try {
            const response = await axios.post('https://yoomoney.ru/api/process-payment', {
                request_id: requestId
            }, {
                headers: {
                    'Authorization': `Bearer ${accessToken}`,
                    'Content-Type': 'application/x-www-form-urlencoded'
                }
            });

            return response.data;
        } catch (error) {
            console.error('YooMoney process error:', error.response?.data || error.message);
            throw new Error('Payment processing failed');
        }
    }

    // Получение информации об аккаунте
    async getAccountInfo(accessToken) {
        try {
            const response = await axios.get('https://yoomoney.ru/api/account-info', {
                headers: {
                    'Authorization': `Bearer ${accessToken}`
                }
            });

            return response.data;
        } catch (error) {
            console.error('YooMoney account info error:', error.response?.data || error.message);
            throw new Error('Failed to get account info');
        }
    }

    // Быстрый платеж (упрощенная версия)
    async quickPayment(userId, amount, description) {
        if (!this.isConfigured) {
            // Демо-режим - возвращаем успешный ответ
            return {
                success: true,
                payment_id: `demo_${uuidv4()}`,
                status: 'success',
                amount: amount,
                description: description,
                demo: true,
                message: 'Payment would be processed in production mode'
            };
        }

        // Здесь будет реальная интеграция
        // Для production нужно настроить OAuth flow

        return {
            success: true,
            payment_id: `ym_${uuidv4()}`,
            status: 'pending',
            amount: amount,
            description: description,
            authorization_url: this.getAuthorizationUrl(`payment_${userId}`)
        };
    }

    isReady() {
        return this.isConfigured;
    }
}

module.exports = YooMoneyClient;