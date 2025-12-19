// server/src/middleware/auth.js
const jwt = require('jsonwebtoken');
const User = require('../models/User');

const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({
      success: false,
      error: 'Access token required'
    });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = User.findById(decoded.userId);
    
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'User not found'
      });
    }

    req.user = user;
    req.userId = decoded.userId;
    next();
  } catch (error) {
    return res.status(403).json({
      success: false,
      error: 'Invalid or expired token'
    });
  }
};

const authenticateApiKey = (req, res, next) => {
  const apiKey = req.headers['x-api-key'] || req.query.apiKey;

  if (!apiKey) {
    return res.status(401).json({
      success: false,
      error: 'API key required'
    });
  }

  const keyInfo = User.validateApiKey(apiKey);
  if (!keyInfo) {
    return res.status(403).json({
      success: false,
      error: 'Invalid API key'
    });
  }

  req.apiKey = apiKey;
  req.userId = keyInfo.userId;
  req.userEmail = keyInfo.userEmail;
  req.keyId = keyInfo.keyId;
  
  next();
};

const authenticateSite = (req, res, next) => {
  const siteId = req.headers['x-site-id'] || req.query.siteId;
  const secretKey = req.headers['x-secret-key'] || req.query.secretKey;

  if (!siteId || !secretKey) {
    return res.status(401).json({
      success: false,
      error: 'Site ID and Secret Key required'
    });
  }

  const Site = require('../models/Site');
  const isValid = Site.validateSecretKey(siteId, secretKey);

  if (!isValid) {
    return res.status(403).json({
      success: false,
      error: 'Invalid site credentials'
    });
  }

  req.siteId = siteId;
  next();
};

const authorizeRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required'
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        error: 'Insufficient permissions'
      });
    }

    next();
  };
};

module.exports = {
  authenticateToken,
  authenticateApiKey,
  authenticateSite,
  authorizeRole
};