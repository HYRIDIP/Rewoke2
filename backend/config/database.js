const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    const mongoURI = process.env.MONGODB_URI || 'mongodb://localhost:27017/powerbank-rental';
    
    if (!mongoURI) {
      throw new Error('MongoDB connection string is not defined. Please set MONGODB_URI environment variable.');
    }

    const conn = await mongoose.connect(mongoURI, {
      useNewUrlParser: true,
      useUnifiedTopology: true,
    });

    console.log(`✅ MongoDB Connected: ${conn.connection.host}`);
    console.log(`📊 Database: ${conn.connection.name}`);
    
  } catch (error) {
    console.error('❌ Database connection error:', error.message);
    
    // Более подробная информация для отладки
    if (error.message.includes('uri parameter')) {
      console.error('💡 Please check your MONGODB_URI environment variable');
      console.error('💡 Example: mongodb://localhost:27017/powerbank-rental');
    }
    
    process.exit(1);
  }
};

// Обработчики событий подключения
mongoose.connection.on('connected', () => {
  console.log('📡 Mongoose connected to DB');
});

mongoose.connection.on('error', (err) => {
  console.error('❌ Mongoose connection error:', err);
});

mongoose.connection.on('disconnected', () => {
  console.log('🔌 Mongoose disconnected');
});

module.exports = connectDB;