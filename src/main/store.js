/**
 * Simple persistent JSON store for app settings and chat history.
 * Uses the Electron userData directory. Atomic writes.
 */
const fs = require('fs');
const path = require('path');
const { app } = require('electron');

class Store {
  constructor(name = 'config') {
    this.filePath = path.join(app.getPath('userData'), `${name}.json`);
    this.data = {};
    this._load();
  }

  _load() {
    try {
      if (fs.existsSync(this.filePath)) {
        const raw = fs.readFileSync(this.filePath, 'utf-8');
        this.data = JSON.parse(raw);
      }
    } catch (e) {
      console.error(`Store: Failed to load ${this.filePath}:`, e.message);
      this.data = {};
    }
  }

  _save() {
    try {
      const dir = path.dirname(this.filePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      // Atomic write: write to temp file then rename
      const tmp = this.filePath + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf-8');
      fs.renameSync(tmp, this.filePath);
    } catch (e) {
      console.error(`Store: Failed to save ${this.filePath}:`, e.message);
    }
  }

  get(key, defaultValue) {
    return key in this.data ? this.data[key] : defaultValue;
  }

  set(key, value) {
    this.data[key] = value;
    this._save();
  }

  getAll() {
    return { ...this.data };
  }

  delete(key) {
    delete this.data[key];
    this._save();
  }
}

module.exports = { Store };
