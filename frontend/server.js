const express = require('express');
const path = require('path');
const cors = require('cors');
const morgan = require('morgan');
const compression = require('compression');
const helmet = require('helmet');
const fs = require('fs');

const app = express();
const PORT = process.env.FRONTEND_PORT || 3000;
const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:5000';

// Middleware
app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", "https://unpkg.com", "https://fonts.googleapis.com"],
            scriptSrc: ["'self'", "https://unpkg.com", "https://api-maps.yandex.ru"],
            fontSrc: ["'self'", "https://fonts.gstatic.com", "https://unpkg.com"],
            imgSrc: ["'self'", "data:", "https:", "http:"],
            connectSrc: ["'self'", BACKEND_URL, "https://api-maps.yandex.ru"],
            frameSrc: ["'self'"]
        }
    },
    crossOriginEmbedderPolicy: false
}));

app.use(cors({
    origin: [
        'http://localhost:3000',
        'http://127.0.0.1:3000',
        'http://localhost:5000',
        'http://127.0.0.1:5000'
    ],
    credentials: true
}));

app.use(morgan('combined'));
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve static files with caching
app.use(express.static(path.join(__dirname), {
    maxAge: '1d',
    etag: true,
    lastModified: true,
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
    }
}));

// API proxy for development (optional)
app.use('/api', (req, res) => {
    res.status(503).json({
        success: false,
        message: 'API is served from backend server',
        backend_url: BACKEND_URL,
        documentation: `${BACKEND_URL}/api`
    });
});

// Health check endpoint
app.get('/health', (req, res) => {
    res.json({
        success: true,
        message: 'Frontend server is running',
        timestamp: new Date().toISOString(),
        frontend_port: PORT,
        backend_url: BACKEND_URL,
        environment: process.env.NODE_ENV || 'development'
    });
});

// Server info endpoint
app.get('/server-info', (req, res) => {
    res.json({
        success: true,
        server: {
            name: 'PowerBank Rental Frontend',
            version: '1.0.0',
            port: PORT,
            environment: process.env.NODE_ENV || 'development',
            backend: BACKEND_URL,
            endpoints: {
                frontend: `http://localhost:${PORT}`,
                backend: BACKEND_URL,
                health: `http://localhost:${PORT}/health`,
                api_docs: `${BACKEND_URL}/api`
            }
        }
    });
});

// Handle all SPA routes - serve index.html for any unknown route
app.get('*', (req, res) => {
    // Check if the file exists
    const filePath = path.join(__dirname, req.path);
    
    fs.stat(filePath, (err, stats) => {
        if (err || !stats.isFile()) {
            // File doesn't exist, serve index.html for SPA routing
            res.sendFile(path.join(__dirname, 'index.html'));
        } else {
            // File exists, serve it normally
            res.sendFile(filePath);
        }
    });
});

// Error handling middleware
app.use((err, req, res, next) => {
    console.error('Frontend Server Error:', err);
    
    res.status(err.status || 500).json({
        success: false,
        message: process.env.NODE_ENV === 'production' ? 
            'Internal server error' : err.message,
        ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
    });
});

// 404 handler (should be last)
app.use('*', (req, res) => {
    res.status(404).json({
        success: false,
        message: 'Endpoint not found',
        available_endpoints: [
            '/health',
            '/server-info',
            '/api/auth/login',
            '/api/auth/register'
        ]
    });
});

// Graceful shutdown
const gracefulShutdown = (signal) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    process.exit(0);
};

process.on('SIGINT', () => gracefulShutdown('SIGINT'));
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));

// Start server
app.listen(PORT, 'localhost', () => {
    console.log('='.repeat(60));
    console.log('🚀 PowerBank Rental Frontend Server');
    console.log('='.repeat(60));
    console.log(`📍 Server: http://localhost:${PORT}`);
    console.log(`🔧 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`⚡ Backend API: ${BACKEND_URL}`);
    console.log(`❤️  Health Check: http://localhost:${PORT}/health`);
    console.log(`📊 Server Info: http://localhost:${PORT}/server-info`);
    console.log('='.repeat(60));
    console.log('📁 Serving static files from:', __dirname);
    console.log('='.repeat(60));
    
    // Log available routes in development
    if (process.env.NODE_ENV !== 'production') {
        console.log('\n🌐 Available Pages:');
        console.log('   • Main Page: http://localhost:3000');
        console.log('   • Login: http://localhost:3000/login.html');
        console.log('   • Register: http://localhost:3000/register.html');
        console.log('   • Profile: http://localhost:3000/profile.html');
        console.log('   • Map: http://localhost:3000/map.html');
        console.log('   • Scanner: http://localhost:3000/scanner.html');
        console.log('   • Admin: http://localhost:3000/admin.html');
        console.log('='.repeat(60));
    }
});

module.exports = app;