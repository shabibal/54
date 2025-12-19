// server/src/routes/sites.js
const express = require('express');
const router = express.Router();
const Site = require('../models/Site');
const User = require('../models/User');
const { authenticateToken } = require('../middleware/auth');

// إنشاء موقع جديد
router.post('/', authenticateToken, async (req, res) => {
  try {
    const { domain, name, description } = req.body;

    if (!domain) {
      return res.status(400).json({
        success: false,
        error: 'Domain is required'
      });
    }

    // التحقق من صحة النطاق
    const domainRegex = /^(https?:\/\/)?([\da-z.-]+)\.([a-z.]{2,6})([/\w .-]*)*\/?$/;
    if (!domainRegex.test(domain)) {
      return res.status(400).json({
        success: false,
        error: 'Invalid domain format'
      });
    }

    // إنشاء الموقع
    const site = Site.create({
      userId: req.userId,
      domain,
      name,
      description
    });

    // إضافة الموقع للمستخدم
    User.addSiteToUser(req.userId, site.id);

    res.status(201).json({
      success: true,
      message: 'Site created successfully',
      data: {
        site: {
          id: site.id,
          domain: site.domain,
          name: site.name,
          secretKey: site.secretKey,
          webhookSecret: site.webhookSecret,
          createdAt: site.createdAt
        }
      },
      warning: 'Save the secret key now. You will not be able to see it again.'
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// الحصول على جميع مواقع المستخدم
router.get('/', authenticateToken, (req, res) => {
  try {
    const sites = Site.findByUserId(req.userId);

    // إزالة المعلومات الحساسة
    const safeSites = sites.map(site => ({
      id: site.id,
      domain: site.domain,
      name: site.name,
      description: site.description,
      isActive: site.isActive,
      createdAt: site.createdAt,
      updatedAt: site.updatedAt,
      storageUsage: site.storageUsage,
      requestCount: site.requestCount,
      collections: site.collections || []
    }));

    res.json({
      success: true,
      data: {
        sites: safeSites,
        count: safeSites.length
      }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// الحصول على موقع معين
router.get('/:siteId', authenticateToken, (req, res) => {
  try {
    const { siteId } = req.params;
    const site = Site.findById(siteId);

    if (!site) {
      return res.status(404).json({
        success: false,
        error: 'Site not found'
      });
    }

    // التحقق من ملكية الموقع
    if (site.userId !== req.userId && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    // إزالة المعلومات الحساسة
    const safeSite = {
      id: site.id,
      domain: site.domain,
      name: site.name,
      description: site.description,
      isActive: site.isActive,
      createdAt: site.createdAt,
      updatedAt: site.updatedAt,
      storageUsage: site.storageUsage,
      requestCount: site.requestCount,
      collections: site.collections || [],
      settings: site.settings
    };

    res.json({
      success: true,
      data: {
        site: safeSite
      }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// تحديث موقع
router.put('/:siteId', authenticateToken, (req, res) => {
  try {
    const { siteId } = req.params;
    const { name, description, settings } = req.body;

    const site = Site.findById(siteId);
    if (!site) {
      return res.status(404).json({
        success: false,
        error: 'Site not found'
      });
    }

    // التحقق من ملكية الموقع
    if (site.userId !== req.userId && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    const updateData = {};
    if (name) updateData.name = name;
    if (description) updateData.description = description;
    if (settings) updateData.settings = { ...site.settings, ...settings };

    const updatedSite = Site.update(siteId, updateData);

    res.json({
      success: true,
      message: 'Site updated successfully',
      data: {
        site: {
          id: updatedSite.id,
          name: updatedSite.name,
          description: updatedSite.description,
          settings: updatedSite.settings,
          updatedAt: updatedSite.updatedAt
        }
      }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// إعادة توليد المفاتيح
router.post('/:siteId/regenerate-keys', authenticateToken, (req, res) => {
  try {
    const { siteId } = req.params;
    const site = Site.findById(siteId);

    if (!site) {
      return res.status(404).json({
        success: false,
        error: 'Site not found'
      });
    }

    // التحقق من ملكية الموقع
    if (site.userId !== req.userId && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    // توليد مفاتيح جديدة
    const crypto = require('crypto');
    const newSecretKey = crypto.randomBytes(32).toString('hex');
    const newWebhookSecret = crypto.randomBytes(32).toString('hex');

    const updatedSite = Site.update(siteId, {
      secretKey: newSecretKey,
      webhookSecret: newWebhookSecret
    });

    res.json({
      success: true,
      message: 'Keys regenerated successfully',
      data: {
        siteId: updatedSite.id,
        secretKey: updatedSite.secretKey,
        webhookSecret: updatedSite.webhookSecret
      },
      warning: 'Old keys are now invalid. Save the new keys now.'
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// حذف موقع
router.delete('/:siteId', authenticateToken, (req, res) => {
  try {
    const { siteId } = req.params;
    const site = Site.findById(siteId);

    if (!site) {
      return res.status(404).json({
        success: false,
        error: 'Site not found'
      });
    }

    // التحقق من ملكية الموقع
    if (site.userId !== req.userId && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    const deleted = Site.delete(siteId);

    if (deleted) {
      res.json({
        success: true,
        message: 'Site marked for deletion. Data will be permanently deleted after 30 days.'
      });
    } else {
      res.status(400).json({
        success: false,
        error: 'Failed to delete site'
      });
    }
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// الحصول على إحصائيات الموقع
router.get('/:siteId/stats', authenticateToken, (req, res) => {
  try {
    const { siteId } = req.params;
    const site = Site.findById(siteId);

    if (!site) {
      return res.status(404).json({
        success: false,
        error: 'Site not found'
      });
    }

    // التحقق من ملكية الموقع
    if (site.userId !== req.userId && req.user.role !== 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Access denied'
      });
    }

    // حساب حجم التخزين
    const fs = require('fs');
    const path = require('path');
    const siteDataPath = path.join(__dirname, `../../data/sites/${siteId}`);
    
    let totalSize = 0;
    
    const calculateSize = (dir) => {
      const items = fs.readdirSync(dir, { withFileTypes: true });
      items.forEach(item => {
        const itemPath = path.join(dir, item.name);
        if (item.isDirectory()) {
          calculateSize(itemPath);
        } else {
          const stats = fs.statSync(itemPath);
          totalSize += stats.size;
        }
      });
    };

    if (fs.existsSync(siteDataPath)) {
      calculateSize(siteDataPath);
    }

    res.json({
      success: true,
      data: {
        stats: {
          storageUsage: totalSize,
          requestCount: site.requestCount || 0,
          collectionsCount: site.collections?.length || 0,
          createdAt: site.createdAt,
          lastUpdated: site.updatedAt
        }
      }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

module.exports = router;