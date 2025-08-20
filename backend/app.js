const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const bodyParser = require('body-parser');
const { v4: uuidv4 } = require('uuid');

dotenv.config();

const app = express();

// Middleware
app.use(cors({
    origin: ['http://localhost:3000', 'http://127.0.0.1:3000', 'http://localhost:5000'],
    credentials: true
}));

app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

// Mock database
let users = [
    { id: '1', username: 'admin', email: 'admin@test.com', password: 'admin123', balance: 1000, deposit: 500, isAdmin: true },
    { id: '2', username: 'user1', email: 'user1@test.com', password: 'user123', balance: 500, deposit: 300, isAdmin: false }
];

let stations = [
    { id: '1', name: 'Central Station', address: 'Main Street 1', availableCount: 3, pricePerHour: 50, depositAmount: 700 },
    { id: '2', name: 'Mall Station', address: 'Shopping Center', availableCount: 2, pricePerHour: 60, depositAmount: 700 }
];

let transactions = [];

// Auth routes
app.post('/api/auth/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;
        
        // Check if user exists
        const existingUser = users.find(u => u.email === email || u.username === username);
        if (existingUser) {
            return res.status(400).json({
                success: false,
                message: 'User already exists'
            });
        }

        // Create new user
        const newUser = {
            id: uuidv4(),
            username,
            email,
            password, // In real app, hash this!
            balance: 0,
            deposit: 0,
            isAdmin: false,
            createdAt: new Date()
        };

        users.push(newUser);

        res.status(201).json({
            success: true,
            message: 'User created successfully',
            user: {
                id: newUser.id,
                username: newUser.username,
                email: newUser.email,
                balance: newUser.balance,
                isAdmin: newUser.isAdmin
            }
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Registration failed'
        });
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        const { login, password } = req.body;
        
        // Find user by email or username
        const user = users.find(u => 
            (u.email === login || u.username === login) && u.password === password
        );

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Invalid credentials'
            });
        }

        // Check for admin login
        if (login === 'admin' && password === 'A7s69r9dkas') {
            user.isAdmin = true;
        }

        res.json({
            success: true,
            message: 'Login successful',
            token: 'demo_token_' + user.id,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                balance: user.balance,
                isAdmin: user.isAdmin
            }
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Login failed'
        });
    }
});

app.get('/api/auth/me', async (req, res) => {
    try {
        // Mock auth - in real app, verify JWT token
        const token = req.headers.authorization?.replace('Bearer ', '');
        const userId = token?.replace('demo_token_', '');
        const user = users.find(u => u.id === userId);

        if (!user) {
            return res.status(401).json({
                success: false,
                message: 'Not authenticated'
            });
        }

        res.json({
            success: true,
            user: {
                id: user.id,
                username: user.username,
                email: user.email,
                balance: user.balance,
                deposit: user.deposit,
                isAdmin: user.isAdmin
            }
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Auth failed'
        });
    }
});

// Stations routes
app.get('/api/stations', async (req, res) => {
    try {
        res.json({
            success: true,
            data: stations
        });
    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to get stations'
        });
    }
});

app.get('/api/stations/:id', async (req, res) => {
    try {
        const station = stations.find(s => s.id === req.params.id);
        if (!station) {
            return res.status(404).json({
                success: false,
                message: 'Station not found'
            });
        }

        res.json({
            success: true,
            data: station
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to get station'
        });
    }
});

// Payment routes
app.post('/api/payment/create', async (req, res) => {
    try {
        const { amount, type } = req.body;
        const token = req.headers.authorization?.replace('Bearer ', '');
        const userId = token?.replace('demo_token_', '');
        const user = users.find(u => u.id === userId);

        if (!user) {
            return res.status(401).json({ success: false, message: 'Not authenticated' });
        }

        // Update user balance
        if (type === 'topup') {
            user.balance += amount;
        } else if (type === 'deposit') {
            user.deposit += amount;
        }

        // Add transaction
        transactions.push({
            id: uuidv4(),
            userId: user.id,
            type,
            amount,
            description: `${type} payment`,
            status: 'completed',
            createdAt: new Date()
        });

        res.json({
            success: true,
            message: 'Payment successful',
            data: {
                payment_id: 'pay_' + uuidv4(),
                amount,
                new_balance: user.balance,
                new_deposit: user.deposit
            }
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Payment failed'
        });
    }
});

app.post('/api/payment/rent', async (req, res) => {
    try {
        const { stationId, hours } = req.body;
        const token = req.headers.authorization?.replace('Bearer ', '');
        const userId = token?.replace('demo_token_', '');
        const user = users.find(u => u.id === userId);
        const station = stations.find(s => s.id === stationId);

        if (!user) return res.status(401).json({ success: false, message: 'Not authenticated' });
        if (!station) return res.status(404).json({ success: false, message: 'Station not found' });

        const rentAmount = station.pricePerHour * hours;
        const totalAmount = rentAmount + station.depositAmount;

        if (user.balance < totalAmount) {
            return res.status(400).json({
                success: false,
                message: 'Insufficient funds'
            });
        }

        // Process payment
        user.balance -= totalAmount;
        station.availableCount = Math.max(0, station.availableCount - 1);

        transactions.push({
            id: uuidv4(),
            userId: user.id,
            type: 'rent',
            amount: totalAmount,
            description: `Rent at ${station.name} for ${hours}h`,
            status: 'completed',
            stationId,
            createdAt: new Date()
        });

        res.json({
            success: true,
            message: 'Rent started',
            data: {
                amount: totalAmount,
                hours,
                station: station.name,
                powerbankId: 'pb_' + uuidv4().substring(0, 8)
            }
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Rent failed'
        });
    }
});

// User routes
app.get('/api/users/profile', async (req, res) => {
    try {
        const token = req.headers.authorization?.replace('Bearer ', '');
        const userId = token?.replace('demo_token_', '');
        const user = users.find(u => u.id === userId);

        if (!user) {
            return res.status(401).json({ success: false, message: 'Not authenticated' });
        }

        res.json({
            success: true,
            data: user
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to get profile'
        });
    }
});

app.get('/api/users/transactions', async (req, res) => {
    try {
        const token = req.headers.authorization?.replace('Bearer ', '');
        const userId = token?.replace('demo_token_', '');
        
        const userTransactions = transactions.filter(t => t.userId === userId);
        
        res.json({
            success: true,
            data: userTransactions
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: 'Failed to get transactions'
        });
    }
});

// Health check
app.get('/health', (req, res) => {
    res.json({
        success: true,
        message: 'Server is running',
        timestamp: new Date().toISOString(),
        users: users.length,
        stations: stations.length
    });
});

// API info
app.get('/api', (req, res) => {
    res.json({
        success: true,
        message: 'PowerBank Rental API',
        version: '1.0.0',
        endpoints: [
            'POST /api/auth/login',
            'POST /api/auth/register',
            'GET /api/auth/me',
            'GET /api/stations',
            'POST /api/payment/create',
            'POST /api/payment/rent',
            'GET /api/users/profile',
            'GET /api/users/transactions'
        ]
    });
});

// Error handling
app.use((err, req, res, next) => {
    console.error('Error:', err);
    res.status(500).json({
        success: false,
        message: 'Internal server error'
    });
});

// 404 handler
app.use('*', (req, res) => {
    res.status(404).json({
        success: false,
        message: 'Endpoint not found'
    });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
    console.log('='.repeat(50));
    console.log('🚀 PowerBank Rental Server Started');
    console.log('='.repeat(50));
    console.log(`📍 Port: ${PORT}`);
    console.log(`🌐 URL: http://localhost:${PORT}`);
    console.log(`🔧 Mode: Demo (No database required)`);
    console.log('='.repeat(50));
    console.log('📚 API: http://localhost:5000/api');
    console.log('❤️  Health: http://localhost:5000/health');
    console.log('='.repeat(50));
    console.log('👤 Demo users:');
    console.log('   Admin: admin / A7s69r9dkas');
    console.log('   User: user1 / user123');
    console.log('='.repeat(50));
});