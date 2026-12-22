import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  DEFAULT_PRODUCTS,
  createStore,
  getLocalDateStr,
  summarizeRecords,
} from '../www/js/storage.js';
import { buildCSV, buildTextSummary } from '../www/js/export.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WWW_DIR = path.resolve(__dirname, '../www');

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
  };
}

test('default products match the 7 requested items and initial prices', () => {
  const store = createStore(createMemoryStorage());
  const products = store.getActiveProducts();
  assert.equal(products.length, 7);

  const expected = [
    ['牛肉烤肉卷饼', null],
    ['鸡肉烤肉卷饼', null],
    ['冰淇淋', 36],
    ['冰淇淋', 39],
    ['黄油海盐面包', null],
    ['玫瑰酸奶乳酪', null],
    ['贝果面包', null],
  ];
  assert.deepEqual(
    products.map((p) => [p.name, p.price]),
    expected
  );
  assert.equal(DEFAULT_PRODUCTS.length, 7);
});

test('single tap recording, quick quantity, decrement, and undo work accurately', () => {
  const store = createStore(createMemoryStorage());
  const today = getLocalDateStr();

  store.addRecord('beef-wrap', 1);
  store.addRecord('ice-cream-36', 2);
  store.addRecord('bagel-bread', 1);

  let counts = store.getProductCountsForDate(today);
  assert.equal(counts['beef-wrap'], 1);
  assert.equal(counts['ice-cream-36'], 2);
  assert.equal(counts['bagel-bread'], 1);

  // Undo last record (bagel-bread)
  const undone = store.undoLastRecord(today);
  assert.equal(undone.productId, 'bagel-bread');
  assert.equal(store.getProductCountsForDate(today)['bagel-bread'] || 0, 0);

  // Decrement 1 from ice-cream-36 (qty 2 -> 1)
  store.decrementProductToday('ice-cream-36', today);
  counts = store.getProductCountsForDate(today);
  assert.equal(counts['ice-cream-36'], 1);
});

test('late pricing update and backfill into unpriced historical records', () => {
  const store = createStore(createMemoryStorage());
  const today = getLocalDateStr();

  store.addRecord('beef-wrap', 2);
  store.addRecord('ice-cream-39', 1);
  store.addRecord('butter-salt-bread', 3);

  // Initially beef-wrap and butter-salt-bread have no price
  let summary = summarizeRecords(store.getRecordsForDate(today), store.getAllProducts());
  assert.equal(summary.totalQty, 6);
  assert.equal(summary.totalAmount, 39);
  assert.equal(summary.unpricedQty, 5);

  // User sets prices later
  store.updateProduct('beef-wrap', { price: 28 });
  store.updateProduct('butter-salt-bread', { price: 14.5 });

  assert.equal(store.countUnpricedRecords(), 2);
  const updatedCount = store.backfillUnpricedRecords();
  assert.equal(updatedCount, 2);
  assert.equal(store.countUnpricedRecords(), 0);

  summary = summarizeRecords(store.getRecordsForDate(today), store.getAllProducts());
  assert.equal(summary.totalQty, 6);
  assert.equal(summary.unpricedQty, 0);
  // 2*28 + 1*39 + 3*14.5 = 56 + 39 + 43.5 = 138.5
  assert.equal(summary.totalAmount, 138.5);
});

test('CSV export includes UTF-8 BOM, summary section, and detailed timeline', () => {
  const store = createStore(createMemoryStorage());
  const today = getLocalDateStr();
  store.addRecord('ice-cream-36', 2);
  store.addRecord('rose-yogurt-cheese', 1);

  const records = store.getRecordsForDate(today);
  const csv = buildCSV(records, today, store.getAllProducts());

  assert.ok(csv.startsWith('\uFEFF'), 'CSV should start with UTF-8 BOM for Excel Chinese support');
  assert.ok(csv.includes('冰淇淋,36元,2,36,72'));
  assert.ok(csv.includes('玫瑰酸奶乳酪,,1,未设价,-'));
  assert.ok(csv.includes('逐笔明细'));

  const text = buildTextSummary(records, today, store.getAllProducts());
  assert.ok(text.includes('冰淇淋(36元) × 2  ¥72'));
  assert.ok(text.includes('玫瑰酸奶乳酪 × 1'));
  assert.ok(text.includes('合计：3 份 | ¥72'));
});

test('backup JSON export and restore round-trip preserves records and custom products', () => {
  const ls1 = createMemoryStorage();
  const store1 = createStore(ls1);
  const added = store1.addProduct({ name: '海盐可颂', price: 16, tone: 'bread' });
  store1.addRecord(added.id, 3);
  const backup = store1.exportBackupJSON();

  const ls2 = createMemoryStorage();
  const store2 = createStore(ls2);
  store2.importBackupJSON(backup);

  assert.equal(store2.getAllProducts().length, 8);
  assert.equal(store2.getAllRecords().length, 1);
  assert.equal(store2.getAllRecords()[0].productName, '海盐可颂');
  assert.equal(store2.getAllRecords()[0].qty, 3);
});

test('all assets listed in Service Worker APP_ASSETS exist on disk', () => {
  const swSrc = fs.readFileSync(path.join(WWW_DIR, 'sw.js'), 'utf8');
  const match = swSrc.match(/APP_ASSETS\s*=\s*\[([\s\S]*?)\];/);
  assert.ok(match, 'APP_ASSETS array found in sw.js');

  const entries = [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
  assert.ok(entries.length >= 8, 'Expected all app shell assets to be cached');

  for (const rel of entries) {
    if (rel === './') continue;
    const full = path.join(WWW_DIR, rel.replace(/^\.\//, ''));
    assert.ok(fs.existsSync(full), `Service worker asset missing: ${rel}`);
  }
});
