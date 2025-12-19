// client-library/cloud-db-client.js
class CloudDB {
  constructor(config = {}) {
    this.siteId = config.siteId;
    this.secretKey = config.secretKey;
    this.baseUrl = config.baseUrl || 'http://localhost:3000/api';
    this.debug = config.debug || false;
    this.cache = new Map();
    this.cacheDuration = 5 * 60 * 1000; // 5 دقائق
  }

  log(...args) {
    if (this.debug) {
      console.log('[CloudDB]', ...args);
    }
  }

  async request(endpoint, options = {}) {
    const url = `${this.baseUrl}${endpoint}`;
    
    const headers = {
      'Content-Type': 'application/json',
      'X-Site-ID': this.siteId,
      'X-Secret-Key': this.secretKey,
      ...options.headers
    };

    const config = {
      method: options.method || 'GET',
      headers,
      ...options
    };

    if (options.body) {
      config.body = JSON.stringify(options.body);
    }

    try {
      this.log(`Request: ${config.method} ${url}`);
      const response = await fetch(url, config);
      
      if (!response.ok) {
        const error = await response.json().catch(() => ({
          error: `HTTP ${response.status}`
        }));
        throw new Error(error.error || `HTTP ${response.status}`);
      }

      const data = await response.json();
      
      if (!data.success) {
        throw new Error(data.error || 'Unknown error');
      }

      return data.data;
    } catch (error) {
      this.log('Error:', error.message);
      throw error;
    }
  }

  // CRUD Operations
  async create(collection, data) {
    return this.request(`/data/${collection}`, {
      method: 'POST',
      body: data
    });
  }

  async read(collection, query = {}, options = {}) {
    const queryString = Object.keys(query).length > 0 
      ? `?query=${encodeURIComponent(JSON.stringify(query))}` 
      : '';
    
    const optionString = Object.keys(options).length > 0
      ? `${queryString ? '&' : '?'}${Object.entries(options)
          .map(([key, value]) => `${key}=${value}`)
          .join('&')}`
      : '';

    const cacheKey = `${collection}-${JSON.stringify(query)}-${JSON.stringify(options)}`;
    const cached = this.cache.get(cacheKey);
    
    if (cached && Date.now() - cached.timestamp < this.cacheDuration) {
      this.log('Cache hit for:', cacheKey);
      return cached.data;
    }

    const data = await this.request(`/data/${collection}${queryString}${optionString}`);
    
    this.cache.set(cacheKey, {
      timestamp: Date.now(),
      data: data.items
    });

    return data.items;
  }

  async update(collection, itemId, data) {
    // إزالة العنصر من الكاش
    for (const [key] of this.cache) {
      if (key.startsWith(`${collection}-`)) {
        this.cache.delete(key);
      }
    }

    return this.request(`/data/${collection}/${itemId}`, {
      method: 'PUT',
      body: data
    });
  }

  async delete(collection, itemId, permanent = false) {
    // إزالة العنصر من الكاش
    for (const [key] of this.cache) {
      if (key.startsWith(`${collection}-`)) {
        this.cache.delete(key);
      }
    }

    return this.request(`/data/${collection}/${itemId}?permanent=${permanent}`, {
      method: 'DELETE'
    });
  }

  // Bulk Operations
  async bulkCreate(collection, items) {
    // إزالة الكاش للمجموعة
    for (const [key] of this.cache) {
      if (key.startsWith(`${collection}-`)) {
        this.cache.delete(key);
      }
    }

    return this.request(`/data/${collection}/bulk`, {
      method: 'POST',
      body: items
    });
  }

  // Search
  async search(collection, query, fields = []) {
    const params = new URLSearchParams();
    params.append('q', query);
    if (fields.length > 0) {
      params.append('fields', fields.join(','));
    }

    return this.request(`/data/${collection}/search?${params.toString()}`);
  }

  // Count
  async count(collection, query = {}) {
    const queryString = Object.keys(query).length > 0 
      ? `?query=${encodeURIComponent(JSON.stringify(query))}` 
      : '';

    return this.request(`/data/${collection}/count${queryString}`);
  }

  // Real-time updates (WebSocket simulation)
  subscribe(collection, callback) {
    // This is a simplified version. In production, use WebSockets.
    const interval = setInterval(async () => {
      try {
        const data = await this.read(collection);
        callback(data);
      } catch (error) {
        console.error('Subscription error:', error);
      }
    }, 5000); // تحديث كل 5 ثواني

    return () => clearInterval(interval);
  }

  // File Upload (simplified)
  async uploadFile(collection, file, metadata = {}) {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('metadata', JSON.stringify(metadata));

    const response = await fetch(`${this.baseUrl}/data/${collection}/upload`, {
      method: 'POST',
      headers: {
        'X-Site-ID': this.siteId,
        'X-Secret-Key': this.secretKey
      },
      body: formData
    });

    if (!response.ok) {
      throw new Error('Upload failed');
    }

    return response.json();
  }

  // Cache Management
  clearCache() {
    this.cache.clear();
  }

  setCacheDuration(duration) {
    this.cacheDuration = duration;
  }
}

// إنشاء نسخة عامة للاستخدام الفوري
window.CloudDB = CloudDB;

// تهيئة تلقائية إذا كانت البيانات موجودة
document.addEventListener('DOMContentLoaded', () => {
  const cloudDbConfig = window.cloudDbConfig;
  if (cloudDbConfig) {
    window.cloudDB = new CloudDB(cloudDbConfig);
    console.log('CloudDB initialized automatically');
  }
});

// تصدير للاستخدام في Node.js أو ES6
if (typeof module !== 'undefined' && module.exports) {
  module.exports = CloudDB;
}