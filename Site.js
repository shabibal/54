// server/src/models/Site.js
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');

class Site {
  constructor() {
    this.sitesFilePath = path.join(__dirname, '../../data/sites.json');
    this.loadSites();
  }

  loadSites() {
    if (fs.existsSync(this.sitesFilePath)) {
      const data = fs.readFileSync(this.sitesFilePath, 'utf8');
      this.sites = JSON.parse(data);
    } else {
      this.sites = [];
      this.saveSites();
    }
  }

  saveSites() {
    fs.writeFileSync(this.sitesFilePath, JSON.stringify(this.sites, null, 2));
  }

  create(siteData) {
    const { userId, domain, name, description } = siteData;
    
    // التحقق من وجود الموقع
    const existingSite = this.sites.find(s => s.domain === domain);
    if (existingSite) {
      throw new Error('Site with this domain already exists');
    }

    const siteId = uuidv4();
    const secretKey = crypto.randomBytes(32).toString('hex');
    const webhookSecret = crypto.randomBytes(32).toString('hex');

    const newSite = {
      id: siteId,
      userId,
      domain,
      name: name || domain,
      description: description || '',
      secretKey,
      webhookSecret,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      collections: [],
      storageUsage: 0,
      requestCount: 0,
      settings: {
        autoBackup: true,
        dataRetentionDays: 365,
        maxFileSize: 5242880, // 5MB
        allowedOrigins: [domain]
      }
    };

    this.sites.push(newSite);
    this.saveSites();

    // إنشاء مجلد للموقع
    const siteDataPath = path.join(__dirname, `../../data/sites/${siteId}`);
    if (!fs.existsSync(siteDataPath)) {
      fs.mkdirSync(siteDataPath, { recursive: true });
      fs.mkdirSync(path.join(siteDataPath, 'collections'), { recursive: true });
      fs.mkdirSync(path.join(siteDataPath, 'uploads'), { recursive: true });
    }

    return newSite;
  }

  findById(siteId) {
    return this.sites.find(s => s.id === siteId && s.isActive);
  }

  findByDomain(domain) {
    return this.sites.find(s => s.domain === domain && s.isActive);
  }

  findByUserId(userId) {
    return this.sites.filter(s => s.userId === userId && s.isActive);
  }

  update(siteId, updateData) {
    const index = this.sites.findIndex(s => s.id === siteId);
    if (index === -1) return null;

    this.sites[index] = {
      ...this.sites[index],
      ...updateData,
      updatedAt: new Date().toISOString()
    };

    this.saveSites();
    return this.sites[index];
  }

  delete(siteId) {
    const index = this.sites.findIndex(s => s.id === siteId);
    if (index === -1) return false;

    this.sites[index].isActive = false;
    this.sites[index].deletedAt = new Date().toISOString();
    this.saveSites();

    // حذف بيانات الموقع بعد 30 يوم (يمكن تعديله)
    setTimeout(() => {
      this.permanentDelete(siteId);
    }, 30 * 24 * 60 * 60 * 1000);

    return true;
  }

  permanentDelete(siteId) {
    const index = this.sites.findIndex(s => s.id === siteId);
    if (index !== -1) {
      this.sites.splice(index, 1);
      this.saveSites();
    }

    // حذف مجلد الموقع
    const siteDataPath = path.join(__dirname, `../../data/sites/${siteId}`);
    if (fs.existsSync(siteDataPath)) {
      fs.rmSync(siteDataPath, { recursive: true, force: true });
    }
  }

  validateSecretKey(siteId, secretKey) {
    const site = this.findById(siteId);
    return site && site.secretKey === secretKey;
  }

  addCollection(siteId, collectionName) {
    const site = this.findById(siteId);
    if (!site) return false;

    if (!site.collections.includes(collectionName)) {
      site.collections.push(collectionName);
      site.updatedAt = new Date().toISOString();
      this.saveSites();

      // إنشاء ملف المجموعة
      const collectionPath = path.join(__dirname, `../../data/sites/${siteId}/collections/${collectionName}.json`);
      if (!fs.existsSync(collectionPath)) {
        fs.writeFileSync(collectionPath, JSON.stringify([]));
      }
    }

    return true;
  }

  incrementRequestCount(siteId) {
    const site = this.findById(siteId);
    if (site) {
      site.requestCount = (site.requestCount || 0) + 1;
      site.updatedAt = new Date().toISOString();
      this.saveSites();
    }
  }
}

module.exports = new Site();