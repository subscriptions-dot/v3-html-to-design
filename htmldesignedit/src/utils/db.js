/**
 * IndexedDB wrapper for large project storage
 */
const DB_NAME = 'HtmlEditorDB';
const STORE_NAME = 'projects';
const DB_VERSION = 1;

export const db = {
  /**
   * Initialize and get the database connection
   */
  _getDB() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };

      request.onsuccess = (event) => resolve(event.target.result);
      request.onerror = (event) => reject(event.error);
    });
  },

  /**
   * Set a value in the store
   */
  async set(key, value) {
    const database = await this._getDB();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.put(value, key);

      request.onsuccess = () => resolve();
      request.onerror = (event) => reject(event.error);
    });
  },

  /**
   * Get a value from the store
   */
  async get(key) {
    const database = await this._getDB();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction([STORE_NAME], 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(key);

      request.onsuccess = (event) => resolve(event.target.result);
      request.onerror = (event) => reject(event.error);
    });
  },

  /**
   * Delete a key from the store
   */
  async remove(key) {
    const database = await this._getDB();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(key);

      request.onsuccess = () => resolve();
      request.onerror = (event) => reject(event.error);
    });
  },

  /**
   * Clear all items in the store
   */
  async clear() {
    const database = await this._getDB();
    return new Promise((resolve, reject) => {
      const transaction = database.transaction([STORE_NAME], 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.clear();

      request.onsuccess = () => resolve();
      request.onerror = (event) => reject(event.error);
    });
  }
};
