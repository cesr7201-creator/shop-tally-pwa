/**
 * Offline storage engine (localStorage + IndexedDB mirror)
 * Zero external dependencies, safe across iOS Safari & Android Chrome PWAs.
 */

export const STORAGE_KEY = 'shop_tally_state_v1';
const IDB_NAME = 'shop_tally_db';
const IDB_STORE = 'kv';
const IDB_KEY = 'state_v1';

export const DEFAULT_PRODUCTS = [
  {
    id: 'beef-wrap',
    name: '牛肉烤肉卷饼',
    spec: '',
    category: '烤肉卷饼',
    price: null,
    tone: 'wrap',
    active: true,
    sortOrder: 1,
  },
  {
    id: 'chicken-wrap',
    name: '鸡肉烤肉卷饼',
    spec: '',
    category: '烤肉卷饼',
    price: null,
    tone: 'wrap',
    active: true,
    sortOrder: 2,
  },
  {
    id: 'ice-cream-36',
    name: '冰淇淋',
    spec: '36元',
    category: '冰淇淋',
    price: 36,
    tone: 'ice',
    active: true,
    sortOrder: 3,
  },
  {
    id: 'ice-cream-39',
    name: '冰淇淋',
    spec: '39元',
    category: '冰淇淋',
    price: 39,
    tone: 'ice',
    active: true,
    sortOrder: 4,
  },
  {
    id: 'butter-salt-bread',
    name: '黄油海盐面包',
    spec: '',
    category: '烘焙面包',
    price: null,
    tone: 'bread',
    active: true,
    sortOrder: 5,
  },
  {
    id: 'rose-yogurt-cheese',
    name: '玫瑰酸奶乳酪',
    spec: '',
    category: '烘焙面包',
    price: null,
    tone: 'bread',
    active: true,
    sortOrder: 6,
  },
  {
    id: 'bagel-bread',
    name: '贝果面包',
    spec: '',
    category: '烘焙面包',
    price: null,
    tone: 'bread',
    active: true,
    sortOrder: 7,
  },
];

/**
 * Format local YYYY-MM-DD string (immune to UTC midnight drift).
 * @param {Date|number} [input]
 * @returns {string}
 */
export function getLocalDateStr(input = new Date()) {
  const d = input instanceof Date ? input : new Date(input);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/**
 * Format local HH:MM:SS string.
 * @param {Date|number} input
 * @returns {string}
 */
export function getLocalTimeStr(input) {
  const d = input instanceof Date ? input : new Date(input);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/**
 * Format local HH:MM string.
 * @param {Date|number} input
 * @returns {string}
 */
export function getShortTimeStr(input) {
  const d = input instanceof Date ? input : new Date(input);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Shift a YYYY-MM-DD string by offsetDays.
 * @param {string} dateStr
 * @param {number} offsetDays
 * @returns {string}
 */
export function shiftDateStr(dateStr, offsetDays) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + offsetDays);
  return getLocalDateStr(dt);
}

/**
 * Format human-readable Chinese date label, e.g. "12月22日 周二".
 * @param {string} dateStr
 * @returns {string}
 */
export function formatDateLabel(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  return `${m}月${d}日 ${weekdays[dt.getDay()]}`;
}

/**
 * Cleanly format numeric money amount (drops trailing .00, keeps up to 2 decimals).
 * @param {number|null|undefined} value
 * @returns {string}
 */
export function formatPrice(value) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) {
    return '';
  }
  const num = Math.round(Number(value) * 100) / 100;
  return Number.isInteger(num) ? String(num) : num.toFixed(2).replace(/0$/, '');
}

/**
 * Normalize a raw price input into null or a non-negative number (max 2 decimals).
 * @param {string|number|null|undefined} raw
 * @returns {number|null}
 */
export function normalizePrice(raw) {
  if (raw === '' || raw === null || raw === undefined) return null;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

function cloneDefaultProducts() {
  return DEFAULT_PRODUCTS.map((p) => ({ ...p }));
}

export function createInitialState() {
  return {
    version: 1,
    products: cloneDefaultProducts(),
    records: [],
  };
}

function generateId(prefix) {
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}_${Date.now().toString(36)}_${rand}`;
}

// --- Optional IndexedDB mirror for offline durability ---

function openIDB() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function saveToIDB(state) {
  try {
    const db = await openIDB();
    if (!db) return;
    await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(state, IDB_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal: localStorage remains primary synchronous store.
  }
}

async function loadFromIDB() {
  try {
    const db = await openIDB();
    if (!db) return null;
    const data = await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve(req.result ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return data;
  } catch {
    return null;
  }
}

export function validateState(raw) {
  if (!raw || typeof raw !== 'object') return createInitialState();
  const products = Array.isArray(raw.products) && raw.products.length > 0
    ? raw.products.map((p, idx) => ({
        id: String(p.id || generateId('prod')),
        name: String(p.name || '未命名商品').trim() || '未命名商品',
        spec: p.spec ? String(p.spec).trim() : '',
        category: p.category ? String(p.category).trim() : '其他',
        price: normalizePrice(p.price),
        tone: ['wrap', 'ice', 'bread', 'other'].includes(p.tone) ? p.tone : 'other',
        active: p.active !== false,
        sortOrder: Number.isFinite(Number(p.sortOrder)) ? Number(p.sortOrder) : idx + 1,
      }))
    : cloneDefaultProducts();

  const records = Array.isArray(raw.records)
    ? raw.records
        .filter((r) => r && typeof r === 'object')
        .map((r) => {
          const ts = Number(r.timestamp) || Date.now();
          return {
            id: String(r.id || generateId('rec')),
            productId: String(r.productId || ''),
            productName: String(r.productName || '未知商品'),
            spec: r.spec ? String(r.spec) : '',
            unitPrice: normalizePrice(r.unitPrice),
            qty: Math.max(1, Math.round(Number(r.qty) || 1)),
            timestamp: ts,
            dateStr: typeof r.dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.dateStr)
              ? r.dateStr
              : getLocalDateStr(ts),
          };
        })
    : [];

  return {
    version: 1,
    products,
    records,
  };
}

/**
 * Create a self-contained store instance (injectable storage for easy testing).
 */
export function createStore(storageAdapter = null) {
  const ls = storageAdapter ?? (typeof localStorage !== 'undefined' ? localStorage : null);
  let state = loadSync();

  function loadSync() {
    if (!ls) return createInitialState();
    try {
      const raw = ls.getItem(STORAGE_KEY);
      if (!raw) return createInitialState();
      return validateState(JSON.parse(raw));
    } catch {
      return createInitialState();
    }
  }

  function persist() {
    if (ls) {
      try {
        ls.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch {
        // Storage quota error handled silently; IDB mirror still attempted.
      }
    }
    if (!storageAdapter) {
      void saveToIDB(state);
    }
  }

  async function hydrateFromIDBIfEmpty() {
    if (storageAdapter) return false;
    const hasLocal = ls && Boolean(ls.getItem(STORAGE_KEY));
    if (hasLocal) {
      // Ensure IDB is synced with latest localStorage state
      void saveToIDB(state);
      return false;
    }
    const idbData = await loadFromIDB();
    if (idbData) {
      state = validateState(idbData);
      if (ls) {
        try {
          ls.setItem(STORAGE_KEY, JSON.stringify(state));
        } catch {
          // ignore
        }
      }
      return true;
    }
    persist();
    return false;
  }

  function getState() {
    return state;
  }

  function getActiveProducts() {
    return state.products
      .filter((p) => p.active)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }

  function getAllProducts() {
    return [...state.products].sort((a, b) => a.sortOrder - b.sortOrder);
  }

  function getProductById(productId) {
    return state.products.find((p) => p.id === productId) || null;
  }

  function addRecord(productId, qty = 1, now = Date.now()) {
    const product = getProductById(productId);
    if (!product) return null;
    const safeQty = Math.max(1, Math.round(Number(qty) || 1));
    const rec = {
      id: generateId('rec'),
      productId: product.id,
      productName: product.name,
      spec: product.spec || '',
      unitPrice: product.price,
      qty: safeQty,
      timestamp: now,
      dateStr: getLocalDateStr(now),
    };
    state.records.push(rec);
    persist();
    return rec;
  }

  /**
   * Remove 1 unit from the most recent record of a specific product on a given date
   * (or remove the whole record if qty === 1). Used for quick "-1" adjustment.
   */
  function decrementProductToday(productId, dateStr = getLocalDateStr()) {
    for (let i = state.records.length - 1; i >= 0; i--) {
      const r = state.records[i];
      if (r.productId === productId && r.dateStr === dateStr) {
        if (r.qty > 1) {
          r.qty -= 1;
          persist();
          return { ...r, removedQty: 1 };
        }
        const [removed] = state.records.splice(i, 1);
        persist();
        return { ...removed, removedQty: 1 };
      }
    }
    return null;
  }

  /**
   * Undo the most recent record on a specific date (defaults to today).
   */
  function undoLastRecord(dateStr = getLocalDateStr()) {
    for (let i = state.records.length - 1; i >= 0; i--) {
      if (!dateStr || state.records[i].dateStr === dateStr) {
        const [removed] = state.records.splice(i, 1);
        persist();
        return removed;
      }
    }
    return null;
  }

  function getLastRecord(dateStr = getLocalDateStr()) {
    for (let i = state.records.length - 1; i >= 0; i--) {
      if (!dateStr || state.records[i].dateStr === dateStr) {
        return state.records[i];
      }
    }
    return null;
  }

  function deleteRecord(recordId) {
    const idx = state.records.findIndex((r) => r.id === recordId);
    if (idx === -1) return null;
    const [removed] = state.records.splice(idx, 1);
    persist();
    return removed;
  }

  function clearDateRecords(dateStr) {
    const before = state.records.length;
    state.records = state.records.filter((r) => r.dateStr !== dateStr);
    const removedCount = before - state.records.length;
    if (removedCount > 0) persist();
    return removedCount;
  }

  function updateProduct(productId, patch) {
    const product = getProductById(productId);
    if (!product) return null;
    if (patch.name !== undefined) {
      const cleanName = String(patch.name).trim();
      if (cleanName) product.name = cleanName;
    }
    if (patch.spec !== undefined) {
      product.spec = String(patch.spec).trim();
    }
    if (patch.category !== undefined) {
      product.category = String(patch.category).trim() || '其他';
    }
    if (patch.price !== undefined) {
      product.price = normalizePrice(patch.price);
    }
    if (patch.tone !== undefined && ['wrap', 'ice', 'bread', 'other'].includes(patch.tone)) {
      product.tone = patch.tone;
    }
    if (patch.active !== undefined) {
      product.active = Boolean(patch.active);
    }
    persist();
    return product;
  }

  function addProduct({ name, spec = '', category = '其他', price = null, tone = 'other' }) {
    const cleanName = String(name || '').trim();
    if (!cleanName) return null;
    const maxSort = state.products.reduce((m, p) => Math.max(m, p.sortOrder), 0);
    const product = {
      id: generateId('prod'),
      name: cleanName,
      spec: String(spec || '').trim(),
      category: String(category || '其他').trim() || '其他',
      price: normalizePrice(price),
      tone: ['wrap', 'ice', 'bread', 'other'].includes(tone) ? tone : 'other',
      active: true,
      sortOrder: maxSort + 1,
    };
    state.products.push(product);
    persist();
    return product;
  }

  function removeOrArchiveProduct(productId) {
    const idx = state.products.findIndex((p) => p.id === productId);
    if (idx === -1) return false;
    const hasRecords = state.records.some((r) => r.productId === productId);
    if (hasRecords) {
      state.products[idx].active = false;
    } else {
      state.products.splice(idx, 1);
    }
    persist();
    return true;
  }

  /**
   * Count records whose unitPrice is still null for a given product (or across all priced products).
   */
  function countUnpricedRecords(productId = null) {
    return state.records.filter((r) => {
      if (r.unitPrice !== null) return false;
      if (productId) return r.productId === productId;
      const p = getProductById(r.productId);
      return Boolean(p && p.price !== null);
    }).length;
  }

  /**
   * Backfill current product price(s) into historical records that had no price yet.
   * Useful when user adds prices later in the day ("价格后期自己加").
   */
  function backfillUnpricedRecords(productId = null) {
    let updated = 0;
    for (const r of state.records) {
      if (r.unitPrice !== null) continue;
      if (productId && r.productId !== productId) continue;
      const p = getProductById(r.productId);
      if (p && p.price !== null) {
        r.unitPrice = p.price;
        updated += 1;
      }
    }
    if (updated > 0) persist();
    return updated;
  }

  function getRecordsForDate(dateStr) {
    return state.records.filter((r) => r.dateStr === dateStr);
  }

  function getAllRecords() {
    return [...state.records];
  }

  function getAvailableDates() {
    const set = new Set(state.records.map((r) => r.dateStr));
    return [...set].sort((a, b) => (a < b ? 1 : -1));
  }

  function getProductCountsForDate(dateStr = getLocalDateStr()) {
    const map = {};
    for (const r of state.records) {
      if (r.dateStr === dateStr) {
        map[r.productId] = (map[r.productId] || 0) + r.qty;
      }
    }
    return map;
  }

  function exportBackupJSON() {
    return JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        app: 'shop-tally-pwa',
        state,
      },
      null,
      2
    );
  }

  function importBackupJSON(jsonText) {
    const parsed = JSON.parse(jsonText);
    const candidate = parsed && parsed.state ? parsed.state : parsed;
    if (!candidate || !Array.isArray(candidate.products) || !Array.isArray(candidate.records)) {
      throw new Error('备份文件格式不正确');
    }
    state = validateState(candidate);
    persist();
    return state;
  }

  return {
    hydrateFromIDBIfEmpty,
    getState,
    getActiveProducts,
    getAllProducts,
    getProductById,
    addRecord,
    decrementProductToday,
    undoLastRecord,
    getLastRecord,
    deleteRecord,
    clearDateRecords,
    updateProduct,
    addProduct,
    removeOrArchiveProduct,
    countUnpricedRecords,
    backfillUnpricedRecords,
    getRecordsForDate,
    getAllRecords,
    getAvailableDates,
    getProductCountsForDate,
    exportBackupJSON,
    importBackupJSON,
  };
}

/**
 * Summarize a list of records into totals and per-product breakdown.
 */
export function summarizeRecords(records, products = []) {
  const productOrder = new Map(products.map((p, idx) => [p.id, p.sortOrder ?? idx]));
  let totalQty = 0;
  let totalAmount = 0;
  let pricedQty = 0;
  let unpricedQty = 0;

  const grouped = new Map();

  for (const r of records) {
    const qty = r.qty || 1;
    totalQty += qty;
    const key = `${r.productId}::${r.productName}::${r.spec || ''}::${r.unitPrice === null ? 'null' : r.unitPrice}`;
    if (!grouped.has(key)) {
      grouped.set(key, {
        productId: r.productId,
        productName: r.productName,
        spec: r.spec || '',
        unitPrice: r.unitPrice,
        qty: 0,
        subtotal: 0,
        hasPrice: r.unitPrice !== null,
      });
    }
    const item = grouped.get(key);
    item.qty += qty;
    if (r.unitPrice !== null) {
      const sub = Math.round(r.unitPrice * qty * 100) / 100;
      item.subtotal = Math.round((item.subtotal + sub) * 100) / 100;
      totalAmount = Math.round((totalAmount + sub) * 100) / 100;
      pricedQty += qty;
    } else {
      unpricedQty += qty;
    }
  }

  const items = [...grouped.values()].sort((a, b) => {
    const oa = productOrder.has(a.productId) ? productOrder.get(a.productId) : 9999;
    const ob = productOrder.has(b.productId) ? productOrder.get(b.productId) : 9999;
    if (oa !== ob) return oa - ob;
    return b.qty - a.qty;
  });

  return {
    totalQty,
    totalAmount,
    pricedQty,
    unpricedQty,
    items,
  };
}
