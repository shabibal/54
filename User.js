// server/src/models/User.js
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');

class User {
  constructor() {
    this.usersFilePath = path.join(__dirname, '../../data/users.json');
    this.loadUsers();
  }

  loadUsers() {
    if (fs.existsSync(this.usersFilePath)) {
      const data = fs.readFileSync(this.usersFilePath, 'utf8');
      this.users = JSON.parse(data);
    } else {
      this.users = [];
      this.saveUsers();
    }
  }

  saveUsers() {
    fs.writeFileSync(this.usersFilePath, JSON.stringify(this.users, null, 2));
  }

  async create(userData) {
    const { email, password, name, role = 'user' } = userData;
    
    // التحقق من وجود المستخدم
    const existingUser = this.users.find(u => u.email === email);
    if (existingUser) {
      throw new Error('User already exists');
    }

    // تشفير كلمة المرور
    const hashedPassword = await bcrypt.hash(password, 10);

    const newUser = {
      id: uuidv4(),
      email,
      password: hashedPassword,
      name: name || email.split('@')[0],
      role,
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      sites: [],
      apiKeys: []
    };

    this.users.push(newUser);
    this.saveUsers();

    // إرجاع بيانات المستخدم بدون كلمة المرور
    const { password: _, ...userWithoutPassword } = newUser;
    return userWithoutPassword;
  }

  async authenticate(email, password) {
    const user = this.users.find(u => u.email === email && u.isActive);
    if (!user) {
      throw new Error('Invalid credentials');
    }

    const isValid = await bcrypt.compare(password, user.password);
    if (!isValid) {
      throw new Error('Invalid credentials');
    }

    const { password: _, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }

  findById(id) {
    const user = this.users.find(u => u.id === id && u.isActive);
    if (!user) return null;
    
    const { password: _, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }

  findByEmail(email) {
    const user = this.users.find(u => u.email === email && u.isActive);
    if (!user) return null;
    
    const { password: _, ...userWithoutPassword } = user;
    return userWithoutPassword;
  }

  update(userId, updateData) {
    const index = this.users.findIndex(u => u.id === userId);
    if (index === -1) return null;

    this.users[index] = {
      ...this.users[index],
      ...updateData,
      updatedAt: new Date().toISOString()
    };

    this.saveUsers();

    const { password: _, ...userWithoutPassword } = this.users[index];
    return userWithoutPassword;
  }

  addSiteToUser(userId, siteId) {
    const user = this.users.find(u => u.id === userId);
    if (user && !user.sites.includes(siteId)) {
      user.sites.push(siteId);
      this.saveUsers();
    }
  }

  generateApiKey(userId, keyName) {
    const user = this.users.find(u => u.id === userId);
    if (!user) return null;

    const apiKey = {
      id: uuidv4(),
      key: `cdb_${uuidv4().replace(/-/g, '')}_${Date.now()}`,
      name: keyName || 'Default API Key',
      userId,
      createdAt: new Date().toISOString(),
      lastUsed: null,
      isActive: true
    };

    if (!user.apiKeys) user.apiKeys = [];
    user.apiKeys.push(apiKey);
    this.saveUsers();

    return apiKey;
  }

  validateApiKey(apiKey) {
    for (const user of this.users) {
      if (user.apiKeys) {
        const key = user.apiKeys.find(k => k.key === apiKey && k.isActive);
        if (key) {
          key.lastUsed = new Date().toISOString();
          this.saveUsers();
          return {
            userId: user.id,
            userEmail: user.email,
            keyId: key.id
          };
        }
      }
    }
    return null;
  }
}

module.exports = new User();