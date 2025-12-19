// server/src/server.js
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const compression = require('compression');
const rateLimit = require('express-rate-limit');
const path = require('path');
const fs = require('fs');
require('dotenv').config();

// إنشاء مجلدات التخزين إذا لم تكن موجودة
const ensureDirectories = () => {
  const directories = [
    'data',
    'data/sites',
    'data/backups',
    'logs',
    'uploads'
  ];
  
  directories.forEach(dir => {
    const dirPath = path.join(__dirname, '..', dir);
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
      console.log(`Created directory: ${dirPath}`);
    }
  });
};

// تهيئة التطبيق
const app = express();

// وسائط الأمان
app.use(helmet({
  contentSecurityPolicy: false, // يمكن ضبطه ليكون أكثر أماناً
  crossOriginEmbedderPolicy: false
}));

app.use(compression());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// CORS configuration
const allowedOrigins = process.env.ALLOWED_ORIGINS 
  ? process.env.ALLOWED_ORIGINS.split(',') 
  : ['http://localhost:3000', 'http://localhost:8080'];

app.use(cors({
  origin: function (origin, callback) {
    if (!origin) return callback(null, true);
    if (allowedOrigins.indexOf(origin) === -1) {
      const msg = 'CORS policy does not allow access from this origin.';
      return callback(new Error(msg), false);
    }
    return callback(null, true);
  },
  credentials: true
}));

// Rate limiting
const limiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 15 * 60 * 1000,
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

app.use('/api/', limiter);

// مسارات API
const authRoutes = require('./routes/auth');
const siteRoutes = require('./routes/sites');
const dataRoutes = require('./routes/data');
const webhookRoutes = require('./routes/webhooks');

app.use('/api/auth', authRoutes);
app.use('/api/sites', siteRoutes);
app.use('/api/data', dataRoutes);
app.use('/api/webhooks', webhookRoutes);

// API الرئيسية
app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: 'Cloud Database API',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      sites: '/api/sites',
      data: '/api/data',
      webhooks: '/api/webhooks'
    }
  });
});

// خدمة لوحة التحكم
app.use('/dashboard', express.static(path.join(__dirname, '../../dashboard')));

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, '../../dashboard/index.html'));
});

// التحقق من صحة الخادم
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// معالج 404
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found'
  });
});

// معالج الأخطاء العام
app.use((err, req, res, next) => {
  console.error('Server Error:', err);
  
  res.status(err.status || 500).json({
    success: false,
    error: process.env.NODE_ENV === 'development' ? err.message : 'Internal server error',
    ...(process.env.NODE_ENV === 'development' && { stack: err.stack })
  });
});

// البدء في تشغيل الخادم
const startServer = () => {
  ensureDirectories();
  
  const PORT = process.env.PORT || 3000;
  const server = app.listen(PORT, () => {
    console.log(`
    ====================================
    Cloud Database Server Started!
    ====================================
    Server URL: http://localhost:${PORT}
    Dashboard: http://localhost:${PORT}/dashboard
    API Base URL: http://localhost:${PORT}/api
    Environment: ${process.env.NODE_ENV}
    ====================================
    `);
    
    // إنشاء المستخدم الإداري الافتراضي
    createDefaultAdmin();
  });
  
  return server;
};

// إنشاء مستخدم إداري افتراضي
const createDefaultAdmin = () => {
  const bcrypt = require('bcryptjs');
  const fs = require('fs');
  const path = require('path');
  
  const adminData = {
    email: process.env.ADMIN_EMAIL || 'admin@example.com',
    password: process.env.ADMIN_PASSWORD || 'Admin@123456',
    role: 'admin',
    createdAt: new Date().toISOString()
  };
  
  const usersFilePath = path.join(__dirname, '../data/users.json');
  
  if (!fs.existsSync(usersFilePath)) {
    const hashedPassword = bcrypt.hashSync(adminData.password, 10);
    const users = [{
      id: 'admin-001',
      email: adminData.email,
      password: hashedPassword,
      role: 'admin',
      createdAt: adminData.createdAt,
      isActive: true
    }];
    
    fs.writeFileSync(usersFilePath, JSON.stringify(users, null, 2));
    console.log('✅ Default admin user created');
    console.log(`📧 Email: ${adminData.email}`);
    console.log(`🔑 Password: ${adminData.password}`);
  }
};

// تصدير التطبيق للاختبارات
module.exports = { app, startServer };

// تشغيل الخادم إذا تم تنفيذ الملف مباشرة
if (require.main === module) {
  startServer();
}