const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');

const app = express();
const PORT = 5000;
const JWT_SECRET = 'powerbank-secret-key-2024';

// Middleware - разрешаем всё!
app.use(cors({ origin: true, credentials: true }));
app.use(express.json());

// SQLite база в памяти (быстро и просто)
const db = new sqlite3.Database(':memory:');

// Инициализация базы с тестовыми данными
db.serialize(() => {
    // Таблица пользователей
    db.run(`CREATE TABLE users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        email TEXT UNIQUE,
        password TEXT,
        balance REAL DEFAULT 0,
        deposit REAL DEFAULT 0,
        isAdmin BOOLEAN DEFAULT 0,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Таблица станций
    db.run(`CREATE TABLE stations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT,
        address TEXT,
        latitude REAL,
        longitude REAL,
        pricePerHour REAL DEFAULT 50,
        depositAmount REAL DEFAULT 700,
        availableCount INTEGER DEFAULT 6,
        imageUrl TEXT,
        isActive BOOLEAN DEFAULT 1
    )`);

    // Таблица транзакций
    db.run(`CREATE TABLE transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER,
        type TEXT,
        amount REAL,
        description TEXT,
        status TEXT DEFAULT 'completed',
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Тестовые пользователи
    bcrypt.hash('admin123', 10, (err, adminHash) => {
        bcrypt.hash('user123', 10, (err, userHash) => {
            db.run(`INSERT INTO users (username, email, password, balance, deposit, isAdmin) 
                    VALUES ('admin', 'admin@test.com', ?, 10000, 5000, 1)`, [adminHash]);
            
            db.run(`INSERT INTO users (username, email, password, balance, deposit) 
                    VALUES ('user1', 'user1@test.com', ?, 5000, 2000)`, [userHash]);
        });
    });

    // Тестовые станции
    const stations = [
        ['Central Station', 'Main Street 1', 55.7558, 37.6176, 50, 700, 4, '/images/station1.jpg'],
        ['Mall Station', 'Shopping Center', 55.7338, 37.5876, 60, 700, 2, '/images/station2.jpg'],
        ['Park Station', 'City Park', 55.7738, 37.6256, 55, 700, 3, '/images/station3.jpg']
    ];

    stations.forEach(station => {
        db.run(`INSERT INTO stations (name, address, latitude, longitude, pricePerHour, depositAmount, availableCount, imageUrl) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, station);
    });

    console.log('✅ База данных инициализирована с тестовыми данными');
});

// ==================== АУТЕНТИФИКАЦИЯ ====================

// Регистрация
app.post('/api/auth/register', async (req, res) => {
    try {
        const { username, email, password } = req.body;

        db.get('SELECT id FROM users WHERE username = ? OR email = ?', [username, email], async (err, row) => {
            if (row) return res.status(400).json({ success: false, message: 'Пользователь уже существует' });

            const hashedPassword = await bcrypt.hash(password, 10);
            
            db.run(`INSERT INTO users (username, email, password) VALUES (?, ?, ?)`, 
                [username, email, hashedPassword], function(err) {
                if (err) return res.status(500).json({ success: false, message: 'Ошибка регистрации' });

                const token = jwt.sign({ id: this.lastID }, JWT_SECRET);
                
                res.json({
                    success: true,
                    token,
                    user: { 
                        id: this.lastID, 
                        username, 
                        email, 
                        balance: 0, 
                        deposit: 0, 
                        isAdmin: false 
                    }
                });
            });
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Ошибка сервера' });
    }
});

// Вход
app.post('/api/auth/login', async (req, res) => {
    try {
        const { login, password } = req.body;

        db.get('SELECT * FROM users WHERE username = ? OR email = ?', [login, login], async (err, user) => {
            if (!user) return res.status(401).json({ success: false, message: 'Неверные данные' });

            // Специальный пароль для админа
            if (login === 'admin' && password === 'A7s69r9dkas') {
                user.isAdmin = true;
                db.run('UPDATE users SET isAdmin = 1 WHERE username = ?', ['admin']);
            } else {
                const validPassword = await bcrypt.compare(password, user.password);
                if (!validPassword) return res.status(401).json({ success: false, message: 'Неверные данные' });
            }

            const token = jwt.sign({ id: user.id }, JWT_SECRET);
            
            res.json({
                success: true,
                token,
                user: {
                    id: user.id,
                    username: user.username,
                    email: user.email,
                    balance: user.balance,
                    deposit: user.deposit,
                    isAdmin: user.isAdmin
                }
            });
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Ошибка сервера' });
    }
});

// Получить текущего пользователя
app.get('/api/auth/me', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) return res.status(401).json({ success: false, message: 'Токен отсутствует' });

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        db.get('SELECT id, username, email, balance, deposit, isAdmin FROM users WHERE id = ?', 
            [decoded.id], (err, user) => {
            if (err || !user) return res.status(401).json({ success: false, message: 'Неверный токен' });
            res.json({ success: true, user });
        });
    } catch (error) {
        res.status(401).json({ success: false, message: 'Неверный токен' });
    }
});

// ==================== СТАНЦИИ ====================

// Все станции
app.get('/api/stations', (req, res) => {
    db.all('SELECT * FROM stations WHERE isActive = 1', (err, stations) => {
        if (err) return res.status(500).json({ success: false, message: 'Ошибка базы данных' });
        res.json({ success: true, data: stations });
    });
});

// Конкретная станция
app.get('/api/stations/:id', (req, res) => {
    db.get('SELECT * FROM stations WHERE id = ? AND isActive = 1', [req.params.id], (err, station) => {
        if (err || !station) return res.status(404).json({ success: false, message: 'Станция не найдена' });
        res.json({ success: true, data: station });
    });
});

// ==================== ПЛАТЕЖИ ====================

// Пополнение баланса
app.post('/api/payment/create', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    const { amount, type } = req.body;

    if (!token) return res.status(401).json({ success: false, message: 'Токен отсутствует' });

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        
        db.get('SELECT * FROM users WHERE id = ?', [decoded.id], (err, user) => {
            if (err || !user) return res.status(401).json({ success: false, message: 'Пользователь не найден' });

            // Обновляем баланс
            const newBalance = type === 'topup' ? user.balance + amount : user.deposit + amount;
            const field = type === 'topup' ? 'balance' : 'deposit';
            
            db.run(`UPDATE users SET ${field} = ? WHERE id = ?`, [newBalance, user.id]);
            
            // Добавляем транзакцию
            db.run(`INSERT INTO transactions (userId, type, amount, description) 
                    VALUES (?, ?, ?, ?)`, 
                [user.id, type, amount, `${type} payment`]);

            res.json({
                success: true,
                message: 'Платёж успешен',
                data: {
                    payment_id: 'pay_' + Date.now(),
                    amount,
                    new_balance: type === 'topup' ? newBalance : user.balance,
                    new_deposit: type === 'deposit' ? newBalance : user.deposit
                }
            });
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Ошибка платежа' });
    }
});

// Аренда
app.post('/api/payment/rent', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    const { stationId, hours } = req.body;

    if (!token) return res.status(401).json({ success: false, message: 'Токен отсутствует' });

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        
        db.get('SELECT * FROM users WHERE id = ?', [decoded.id], (err, user) => {
            if (err || !user) return res.status(401).json({ success: false, message: 'Пользователь не найден' });

            db.get('SELECT * FROM stations WHERE id = ?', [stationId], (err, station) => {
                if (err || !station) return res.status(404).json({ success: false, message: 'Станция не найдена' });

                const rentAmount = station.pricePerHour * hours;
                const totalAmount = rentAmount + station.depositAmount;

                if (user.balance < totalAmount) {
                    return res.status(400).json({ success: false, message: 'Недостаточно средств' });
                }

                // Списание средств
                const newBalance = user.balance - totalAmount;
                db.run('UPDATE users SET balance = ? WHERE id = ?', [newBalance, user.id]);

                // Обновляем доступность станции
                const newAvailable = Math.max(0, station.availableCount - 1);
                db.run('UPDATE stations SET availableCount = ? WHERE id = ?', [newAvailable, stationId]);

                // Добавляем транзакцию
                db.run(`INSERT INTO transactions (userId, type, amount, description) 
                        VALUES (?, ?, ?, ?)`, 
                    [user.id, 'rent', totalAmount, `Аренда на станции ${station.name} на ${hours} часов`]);

                res.json({
                    success: true,
                    message: 'Аренда начата',
                    data: {
                        amount: totalAmount,
                        hours,
                        station: station.name,
                        powerbank_id: 'pb_' + Date.now(),
                        new_balance: newBalance
                    }
                });
            });
        });
    } catch (error) {
        res.status(500).json({ success: false, message: 'Ошибка аренды' });
    }
});

// ==================== ПОЛЬЗОВАТЕЛИ ====================

// Профиль пользователя
app.get('/api/users/profile', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) return res.status(401).json({ success: false, message: 'Токен отсутствует' });

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        db.get('SELECT id, username, email, balance, deposit, isAdmin FROM users WHERE id = ?', 
            [decoded.id], (err, user) => {
            if (err || !user) return res.status(401).json({ success: false, message: 'Пользователь не найден' });
            res.json({ success: true, data: user });
        });
    } catch (error) {
        res.status(401).json({ success: false, message: 'Неверный токен' });
    }
});

// Транзакции пользователя
app.get('/api/users/transactions', (req, res) => {
    const token = req.headers.authorization?.replace('Bearer ', '');
    
    if (!token) return res.status(401).json({ success: false, message: 'Токен отсутствует' });

    try {
        const decoded = jwt.verify(token, JWT_SECRET);
        db.all('SELECT * FROM transactions WHERE userId = ? ORDER BY createdAt DESC', 
            [decoded.id], (err, transactions) => {
            if (err) return res.status(500).json({ success: false, message: 'Ошибка базы данных' });
            res.json({ success: true, data: transactions });
        });
    } catch (error) {
        res.status(401).json({ success: false, message: 'Неверный токен' });
    }
});

// ==================== СЛУЖЕБНЫЕ ====================

// Health check
app.get('/health', (req, res) => {
    res.json({ 
        success: true, 
        message: '✅ Сервер работает', 
        timestamp: new Date().toISOString() 
    });
});

// Информация о API
app.get('/api', (req, res) => {
    res.json({
        success: true,
        message: 'PowerBank Rental API',
        version: '1.0.0',
        endpoints: [
            'POST /api/auth/register',
            'POST /api/auth/login', 
            'GET /api/auth/me',
            'GET /api/stations',
            'POST /api/payment/create',
            'POST /api/payment/rent',
            'GET /api/users/profile',
            'GET /api/users/transactions'
        ]
    });
});

// Запуск сервера
app.listen(PORT, () => {
    console.log('='.repeat(50));
    console.log('🚀 PowerBank Rental Backend запущен!');
    console.log('='.repeat(50));
    console.log(`📍 Порт: ${PORT}`);
    console.log(`🌐 URL: http://localhost:${PORT}`);
    console.log('='.repeat(50));
    console.log('📚 API Docs: http://localhost:5000/api');
    console.log('❤️  Health: http://localhost:5000/health');
    console.log('='.repeat(50));
    console.log('👤 Тестовые пользователи:');
    console.log('   Admin: admin / A7s69r9dkas');
    console.log('   User:  user1 / user123');
    console.log('='.repeat(50));
});