/* Сервіс сховища: лише читання/запис у localStorage, без бізнес-логіки.
   Якщо браузер блокує localStorage (наприклад, для локальних файлів),
   дані тимчасово зберігаються в пам'яті сторінки. */
const STORAGE_KEY = "mlp-friends-quiz";
let memoryStore = null;

const StorageService = {
  getStorage() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) return JSON.parse(raw);
    } catch (e) { /* localStorage недоступний */ }
    return memoryStore;
  },
  setStorage(st) {
    const data = { ...st, timestamp: new Date().toISOString() };
    memoryStore = data;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); } catch (e) { /* лишаємо в пам'яті */ }
  },
  getKey(name) {
    const st = this.getStorage();
    return st ? st[name] : undefined;
  },
  setKey(name, value) {
    this.setStorage({ ...(this.getStorage() || {}), [name]: value });
  },
  findValue(key, pred, isList = true) {
    const v = this.getKey(key);
    if (isList) return (v || []).find(pred);
    return v !== undefined && v !== null && pred(v) ? v : undefined;
  },
  addValue(key, value, isList = true) {
    this.setKey(key, isList ? [...(this.getKey(key) || []), value] : value);
  },
  removeValue(key, value, isList = true) {
    const s = JSON.stringify(value);
    this.setKey(key, isList ? (this.getKey(key) || []).filter(x => JSON.stringify(x) !== s) : null);
  }
};
