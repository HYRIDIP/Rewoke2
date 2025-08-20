const sqlite3 = require('sqlite3').verbose();
const path = require('path');

class Database {
    constructor() {
        this.db = null;
    }

    async connect() {
        return new Promise((resolve, reject) => {
            const dbPath = path.join(__dirname, 'powerbank.db');
            this.db = new sqlite3.Database(dbPath, (err) => {
                if (err) {
                    console.error('❌ Database connection error:', err.message);
                    reject(err);
                } else {
                    console.log('✅ Connected to SQLite database');
                    this.initTables().then(resolve).catch(reject);
                }
            });
        });
    }

    async initTables() {
        return new Promise((resolve, reject) => {
            // Users table
            this.db.run(`CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                username TEXT UNIQUE NOT NULL,
                email TEXT UNIQUE NOT NULL,
                password TEXT NOT NULL,
                balance REAL DEFAULT 0,
                deposit REAL DEFAULT 0,
                isAdmin BOOLEAN DEFAULT 0,
                isBlocked BOOLEAN DEFAULT 0,
                yookassaId TEXT,
                currentRent TEXT,
                createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
                updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP
            )`, (err) => {
                if (err) reject(err);
            });

            // Stations table
            this.db.run(`CREATE TABLE IF NOT EXISTS stations (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                stationId TEXT UNIQUE NOT NULL,
                name TEXT NOT NULL,
                latitude REAL NOT NULL,
                longitude REAL NOT NULL,
                address TEXT NOT NULL,
                pricePerHour REAL NOT NULL,
                depositAmount REAL NOT NULL,
                availableCount INTEGER DEFAULT 0,
                totalSlots INTEGER DEFAULT 6,
                isActive BOOLEAN DEFAULT 1,
                imageUrl TEXT,
                createdAt DATETIME DEFAULT CURRENT_TIMESTAMP
            )`, (err) => {
                if (err) reject(err);
            });

            // Transactions table
            this.db.run(`CREATE TABLE IF NOT EXISTS transactions (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                userId INTEGER NOT NULL,
                type TEXT NOT NULL,
                amount REAL NOT NULL,
                description TEXT NOT NULL,
                status TEXT DEFAULT 'pending',
                yoomoneyPaymentId TEXT,
                stationId INTEGER,
                powerbankId TEXT,
                metadata TEXT,
                createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (userId) REFERENCES users (id),
                FOREIGN KEY (stationId) REFERENCES stations (id)
            )`, (err) => {
                if (err) reject(err);
            });

            // Slots table
            this.db.run(`CREATE TABLE IF NOT EXISTS slots (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                stationId INTEGER NOT NULL,
                slotNumber INTEGER NOT NULL,
                isOccupied BOOLEAN DEFAULT 0,
                isCharging BOOLEAN DEFAULT 0,
                isCharged BOOLEAN DEFAULT 0,
                powerbankId TEXT,
                lastStatusUpdate DATETIME DEFAULT CURRENT_TIMESTAMP,
                FOREIGN KEY (stationId) REFERENCES stations (id),
                UNIQUE(stationId, slotNumber)
            )`, (err) => {
                if (err) reject(err);
            });

            console.log('✅ Database tables initialized');
            this.insertDemoData().then(resolve).catch(resolve);
        });
    }

    async insertDemoData() {
        // Insert demo stations
        const stations = [
            {
                stationId: 'STATION_001',
                name: 'Central Station',
                latitude: 55.7558,
                longitude: 37.6176,
                address: 'Main Street 1, Moscow',
                pricePerHour: 50,
                depositAmount: 700,
                availableCount: 4,
                imageUrl: '/images/station1.jpg'
            },
            {
                stationId: 'STATION_002', 
                name: 'Shopping Mall Station',
                latitude: 55.7338,
                longitude: 37.5876,
                address: 'Shopping Center, Moscow',
                pricePerHour: 60,
                depositAmount: 700,
                availableCount: 2,
                imageUrl: '/images/station2.jpg'
            }
        ];

        for (const station of stations) {
            await this.run(
                `INSERT OR IGNORE INTO stations (stationId, name, latitude, longitude, address, pricePerHour, depositAmount, availableCount, imageUrl)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [station.stationId, station.name, station.latitude, station.longitude, station.address, 
                 station.pricePerHour, station.depositAmount, station.availableCount, station.imageUrl]
            );

            // Insert slots for each station
            const stationId = await this.get('SELECT id FROM stations WHERE stationId = ?', [station.stationId]);
            for (let i = 1; i <= 6; i++) {
                await this.run(
                    `INSERT OR IGNORE INTO slots (stationId, slotNumber, isOccupied, isCharged)
                     VALUES (?, ?, ?, ?)`,
                    [stationId.id, i, i > station.availableCount ? 0 : 1, i > station.availableCount ? 0 : 1]
                );
            }
        }

        // Insert demo users
        await this.run(
            `INSERT OR IGNORE INTO users (username, email, password, balance, deposit, isAdmin)
             VALUES ('admin', 'admin@powerbank.ru', 'admin123', 10000, 5000, 1)`
        );

        await this.run(
            `INSERT OR IGNORE INTO users (username, email, password, balance, deposit)
             VALUES ('user1', 'user1@powerbank.ru', 'user123', 5000, 2000, 0)`
        );

        console.log('✅ Demo data inserted');
    }

    run(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.run(sql, params, function(err) {
                if (err) reject(err);
                else resolve({ id: this.lastID, changes: this.changes });
            });
        });
    }

    get(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.get(sql, params, (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });
    }

    all(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.all(sql, params, (err, rows) => {
                if (err) reject(err);
                else resolve(rows);
            });
        });
    }

    close() {
        if (this.db) {
            this.db.close();
            console.log('✅ Database connection closed');
        }
    }
}

module.exports = new Database();