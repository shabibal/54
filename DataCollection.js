// server/src/models/DataCollection.js
const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

class DataCollection {
  constructor() {
    this.basePath = path.join(__dirname, '../../data/sites');
  }

  getCollectionPath(siteId, collectionName) {
    return path.join(this.basePath, siteId, 'collections', `${collectionName}.json`);
  }

  getBackupPath(siteId, collectionName, timestamp) {
    const backupDir = path.join(this.basePath, siteId, 'backups');
    if (!fs.existsSync(backupDir)) {
      fs.mkdirSync(backupDir, { recursive: true });
    }
    return path.join(backupDir, `${collectionName}_${timestamp}.json`);
  }

  async create(siteId, collectionName, data) {
    const collectionPath = this.getCollectionPath(siteId, collectionName);
    const collectionDir = path.dirname(collectionPath);

    if (!fs.existsSync(collectionDir)) {
      fs.mkdirSync(collectionDir, { recursive: true });
    }

    const item = {
      id: uuidv4(),
      ...data,
      _siteId: siteId,
      _collection: collectionName,
      _createdAt: new Date().toISOString(),
      _updatedAt: new Date().toISOString(),
      _deleted: false
    };

    let collection = [];
    if (fs.existsSync(collectionPath)) {
      const fileData = fs.readFileSync(collectionPath, 'utf8');
      collection = JSON.parse(fileData);
    }

    collection.push(item);
    fs.writeFileSync(collectionPath, JSON.stringify(collection, null, 2));

    // عمل نسخة احتياطية
    this.createBackup(siteId, collectionName, collection);

    return item;
  }

  async read(siteId, collectionName, query = {}, options = {}) {
    const collectionPath = this.getCollectionPath(siteId, collectionName);
    
    if (!fs.existsSync(collectionPath)) {
      return [];
    }

    const fileData = fs.readFileSync(collectionPath, 'utf8');
    let items = JSON.parse(fileData);

    // تطبيق الفلترة
    items = items.filter(item => !item._deleted);

    if (Object.keys(query).length > 0) {
      items = items.filter(item => {
        return Object.keys(query).every(key => {
          if (key.startsWith('_')) return true;
          return item[key] === query[key];
        });
      });
    }

    // تطبيق الخيارات
    if (options.sort) {
      const [field, order] = options.sort.split(':');
      items.sort((a, b) => {
        if (order === 'desc') {
          return b[field] > a[field] ? 1 : -1;
        }
        return a[field] > b[field] ? 1 : -1;
      });
    }

    if (options.limit) {
      items = items.slice(0, options.limit);
    }

    if (options.skip) {
      items = items.slice(options.skip);
    }

    return items;
  }

  async update(siteId, collectionName, itemId, updateData) {
    const collectionPath = this.getCollectionPath(siteId, collectionName);
    
    if (!fs.existsSync(collectionPath)) {
      throw new Error('Collection not found');
    }

    const fileData = fs.readFileSync(collectionPath, 'utf8');
    let collection = JSON.parse(fileData);

    const index = collection.findIndex(item => item.id === itemId && !item._deleted);
    if (index === -1) {
      throw new Error('Item not found');
    }

    collection[index] = {
      ...collection[index],
      ...updateData,
      _updatedAt: new Date().toISOString()
    };

    fs.writeFileSync(collectionPath, JSON.stringify(collection, null, 2));

    // عمل نسخة احتياطية
    this.createBackup(siteId, collectionName, collection);

    return collection[index];
  }

  async delete(siteId, collectionName, itemId, permanent = false) {
    const collectionPath = this.getCollectionPath(siteId, collectionName);
    
    if (!fs.existsSync(collectionPath)) {
      throw new Error('Collection not found');
    }

    const fileData = fs.readFileSync(collectionPath, 'utf8');
    let collection = JSON.parse(fileData);

    const index = collection.findIndex(item => item.id === itemId);
    if (index === -1) {
      throw new Error('Item not found');
    }

    if (permanent) {
      collection.splice(index, 1);
    } else {
      collection[index]._deleted = true;
      collection[index]._deletedAt = new Date().toISOString();
    }

    fs.writeFileSync(collectionPath, JSON.stringify(collection, null, 2));

    // عمل نسخة احتياطية
    this.createBackup(siteId, collectionName, collection);

    return true;
  }

  async bulkCreate(siteId, collectionName, items) {
    const collectionPath = this.getCollectionPath(siteId, collectionName);
    const collectionDir = path.dirname(collectionPath);

    if (!fs.existsSync(collectionDir)) {
      fs.mkdirSync(collectionDir, { recursive: true });
    }

    let collection = [];
    if (fs.existsSync(collectionPath)) {
      const fileData = fs.readFileSync(collectionPath, 'utf8');
      collection = JSON.parse(fileData);
    }

    const newItems = items.map(data => ({
      id: uuidv4(),
      ...data,
      _siteId: siteId,
      _collection: collectionName,
      _createdAt: new Date().toISOString(),
      _updatedAt: new Date().toISOString(),
      _deleted: false
    }));

    collection.push(...newItems);
    fs.writeFileSync(collectionPath, JSON.stringify(collection, null, 2));

    // عمل نسخة احتياطية
    this.createBackup(siteId, collectionName, collection);

    return newItems;
  }

  createBackup(siteId, collectionName, data) {
    try {
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const backupPath = this.getBackupPath(siteId, collectionName, timestamp);
      fs.writeFileSync(backupPath, JSON.stringify(data, null, 2));
    } catch (error) {
      console.error('Backup failed:', error);
    }
  }

  async search(siteId, collectionName, searchQuery, searchFields = []) {
    const items = await this.read(siteId, collectionName);
    
    if (!searchQuery || searchFields.length === 0) {
      return items;
    }

    const query = searchQuery.toLowerCase();
    return items.filter(item => {
      return searchFields.some(field => {
        const value = item[field];
        if (typeof value === 'string') {
          return value.toLowerCase().includes(query);
        }
        return false;
      });
    });
  }

  async count(siteId, collectionName, query = {}) {
    const items = await this.read(siteId, collectionName, query);
    return items.length;
  }
}

module.exports = new DataCollection();