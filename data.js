// server/src/routes/data.js
const express = require('express');
const router = express.Router();
const DataCollection = require('../models/DataCollection');
const Site = require('../models/Site');
const { authenticateSite, authenticateApiKey } = require('../middleware/auth');

// إضافة عنصر جديد
router.post('/:collection', authenticateSite, async (req, res) => {
  try {
    const { collection } = req.params;
    const { siteId } = req;
    const data = req.body;

    if (!data || typeof data !== 'object') {
      return res.status(400).json({
        success: false,
        error: 'Data is required and must be an object'
      });
    }

    // التحقق من حجم البيانات
    const dataSize = Buffer.byteLength(JSON.stringify(data), 'utf8');
    const maxSize = 5 * 1024 * 1024; // 5MB
    
    if (dataSize > maxSize) {
      return res.status(413).json({
        success: false,
        error: `Data too large. Maximum size is ${maxSize / 1024 / 1024}MB`
      });
    }

    // إضافة المجموعة للموقع إذا لم تكن موجودة
    const siteModel = require('../models/Site');
    siteModel.addCollection(siteId, collection);

    // حفظ البيانات
    const item = await DataCollection.create(siteId, collection, data);

    // زيادة عداد الطلبات
    siteModel.incrementRequestCount(siteId);

    res.status(201).json({
      success: true,
      message: 'Item created successfully',
      data: {
        item,
        collection,
        siteId
      }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// قراءة عناصر المجموعة
router.get('/:collection', authenticateSite, async (req, res) => {
  try {
    const { collection } = req.params;
    const { siteId } = req;
    const { query, limit, skip, sort } = req.query;

    let parsedQuery = {};
    if (query) {
      try {
        parsedQuery = JSON.parse(query);
      } catch (e) {
        return res.status(400).json({
          success: false,
          error: 'Invalid query format'
        });
      }
    }

    const options = {};
    if (limit) options.limit = parseInt(limit);
    if (skip) options.skip = parseInt(skip);
    if (sort) options.sort = sort;

    const items = await DataCollection.read(siteId, collection, parsedQuery, options);

    // زيادة عداد الطلبات
    const siteModel = require('../models/Site');
    siteModel.incrementRequestCount(siteId);

    res.json({
      success: true,
      data: {
        items,
        count: items.length,
        collection,
        siteId
      }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// البحث في المجموعة
router.get('/:collection/search', authenticateSite, async (req, res) => {
  try {
    const { collection } = req.params;
    const { siteId } = req;
    const { q, fields } = req.query;

    if (!q) {
      return res.status(400).json({
        success: false,
        error: 'Search query is required'
      });
    }

    const searchFields = fields ? fields.split(',') : [];
    const results = await DataCollection.search(siteId, collection, q, searchFields);

    res.json({
      success: true,
      data: {
        results,
        count: results.length,
        query: q,
        collection,
        siteId
      }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// الحصول على عنصر محدد
router.get('/:collection/:itemId', authenticateSite, async (req, res) => {
  try {
    const { collection, itemId } = req.params;
    const { siteId } = req;

    const items = await DataCollection.read(siteId, collection, { id: itemId });

    if (items.length === 0) {
      return res.status(404).json({
        success: false,
        error: 'Item not found'
      });
    }

    res.json({
      success: true,
      data: {
        item: items[0],
        collection,
        siteId
      }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// تحديث عنصر
router.put('/:collection/:itemId', authenticateSite, async (req, res) => {
  try {
    const { collection, itemId } = req.params;
    const { siteId } = req;
    const updateData = req.body;

    if (!updateData || typeof updateData !== 'object') {
      return res.status(400).json({
        success: false,
        error: 'Update data is required and must be an object'
      });
    }

    const updatedItem = await DataCollection.update(siteId, collection, itemId, updateData);

    res.json({
      success: true,
      message: 'Item updated successfully',
      data: {
        item: updatedItem,
        collection,
        siteId
      }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// حذف عنصر
router.delete('/:collection/:itemId', authenticateSite, async (req, res) => {
  try {
    const { collection, itemId } = req.params;
    const { siteId } = req;
    const { permanent } = req.query;

    const deleted = await DataCollection.delete(siteId, collection, itemId, permanent === 'true');

    if (deleted) {
      res.json({
        success: true,
        message: permanent === 'true' ? 'Item permanently deleted' : 'Item deleted successfully',
        data: {
          itemId,
          collection,
          siteId,
          permanent: permanent === 'true'
        }
      });
    }
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// إضافة عناصر متعددة دفعة واحدة
router.post('/:collection/bulk', authenticateSite, async (req, res) => {
  try {
    const { collection } = req.params;
    const { siteId } = req;
    const items = req.body;

    if (!Array.isArray(items)) {
      return res.status(400).json({
        success: false,
        error: 'Data must be an array of items'
      });
    }

    if (items.length > 100) {
      return res.status(400).json({
        success: false,
        error: 'Maximum 100 items per bulk operation'
      });
    }

    // التحقق من حجم البيانات
    const dataSize = Buffer.byteLength(JSON.stringify(items), 'utf8');
    const maxSize = 10 * 1024 * 1024; // 10MB
    
    if (dataSize > maxSize) {
      return res.status(413).json({
        success: false,
        error: `Data too large. Maximum size is ${maxSize / 1024 / 1024}MB`
      });
    }

    // إضافة المجموعة للموقع إذا لم تكن موجودة
    const siteModel = require('../models/Site');
    siteModel.addCollection(siteId, collection);

    // حفظ البيانات
    const createdItems = await DataCollection.bulkCreate(siteId, collection, items);

    res.status(201).json({
      success: true,
      message: `${createdItems.length} items created successfully`,
      data: {
        items: createdItems,
        count: createdItems.length,
        collection,
        siteId
      }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// الحصول على عدد العناصر
router.get('/:collection/count', authenticateSite, async (req, res) => {
  try {
    const { collection } = req.params;
    const { siteId } = req;
    const { query } = req.query;

    let parsedQuery = {};
    if (query) {
      try {
        parsedQuery = JSON.parse(query);
      } catch (e) {
        return res.status(400).json({
          success: false,
          error: 'Invalid query format'
        });
      }
    }

    const count = await DataCollection.count(siteId, collection, parsedQuery);

    res.json({
      success: true,
      data: {
        count,
        collection,
        siteId
      }
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message
    });
  }
});

// API للمطورين (باستخدام API Key)
router.post('/api/:collection', authenticateApiKey, async (req, res) => {
  try {
    const { collection } = req.params;
    const { userId } = req;
    const data = req.body;

    // الحصول على أول موقع للمستخدم
    const Site = require('../models/Site');
    const userSites = Site.findByUserId(userId);
    
    if (userSites.length === 0) {
      return res.status(400).json({
        success: false,
        error: 'No sites found for this user'
      });
    }

    const siteId = userSites[0].id;

    if (!data || typeof data !== 'object') {
      return res.status(400).json({
        success: false,
        error: 'Data is required and must be an object'
      });
    }

    // إضافة المجموعة للموقع إذا لم تكن موجودة
    Site.addCollection(siteId, collection);

    // حفظ البيانات
    const item = await DataCollection.create(siteId, collection, data);

    // زيادة عداد الطلبات
    Site.incrementRequestCount(siteId);

    res.status(201).json({
      success: true,
      message: 'Item created successfully via API',
      data: {
        item,
        collection,
        siteId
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