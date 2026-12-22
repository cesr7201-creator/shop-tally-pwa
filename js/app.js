import {
  createStore,
  formatDateLabel,
  formatPrice,
  getLocalDateStr,
  getShortTimeStr,
  shiftDateStr,
  summarizeRecords,
} from './storage.js';
import { buildCSV, buildTextSummary, copyText, shareOrDownloadFile } from './export.js';

const store = createStore();

// UI state
let activeView = 'home'; // 'home' | 'records' | 'settings'
let recordFilter = 'today'; // 'today' | 'yesterday' | 'all' | 'custom'
let customDateStr = getLocalDateStr();
let quickTargetProductId = null;
let editingProductId = null;
let selectedTone = 'bread';
let toastTimer = null;

// DOM elements
const $ = (id) => document.getElementById(id);

const viewHome = $('view-home');
const viewRecords = $('view-records');
const viewSettings = $('view-settings');

const homeDateLabel = $('home-date-label');
const homeSummaryLine = $('home-summary-line');
const productGrid = $('product-grid');
const homeHint = $('home-hint');
const undoBar = $('undo-bar');
const undoText = $('undo-text');
const btnUndo = $('btn-undo');

const recordsDateInput = $('records-date-input');
const recordsTotalQty = $('records-total-qty');
const recordsTotalAmount = $('records-total-amount');
const recordsUnpricedNote = $('records-unpriced-note');
const recordsBreakdown = $('records-breakdown');
const recordsTimeline = $('records-timeline');
const btnExportCSV = $('btn-export-csv');
const btnCopyText = $('btn-copy-text');
const btnClearDay = $('btn-clear-day');

const backfillBanner = $('backfill-banner');
const backfillText = $('backfill-text');
const btnBackfill = $('btn-backfill');
const settingsProductList = $('settings-product-list');
const archivedSection = $('archived-section');
const archivedProductList = $('archived-product-list');

const quickModal = $('quick-modal');
const quickModalTitle = $('quick-modal-title');
const quickModalSub = $('quick-modal-sub');
const btnQuickMinus = $('btn-quick-minus');

const productModal = $('product-modal');
const productForm = $('product-form');
const productModalTitle = $('product-modal-title');
const fieldName = $('field-name');
const fieldSpec = $('field-spec');
const fieldPrice = $('field-price');
const btnDeleteProduct = $('btn-delete-product');

const toastEl = $('toast');

function showToast(message) {
  toastEl.textContent = message;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl.classList.add('hidden');
  }, 2000);
}

function haptic(ms = 12) {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(ms);
    } catch {
      // ignore unsupported platforms
    }
  }
}

function escapeHTML(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function productDisplayTitle(p) {
  return p.spec ? `${p.name} · ${p.spec}` : p.name;
}

// ================= VIEW SWITCHING =================

function openView(name) {
  activeView = name;
  viewRecords.hidden = name !== 'records';
  viewSettings.hidden = name !== 'settings';
  if (name === 'home') {
    renderHome();
  } else if (name === 'records') {
    renderRecords();
  } else if (name === 'settings') {
    renderSettings();
  }
}

// ================= HOME RENDERING =================

function renderHome() {
  const today = getLocalDateStr();
  homeDateLabel.textContent = `今天 · ${formatDateLabel(today)}`;

  const todayRecords = store.getRecordsForDate(today);
  const summary = summarizeRecords(todayRecords, store.getAllProducts());

  if (summary.pricedQty > 0) {
    homeSummaryLine.innerHTML = `今日 ${summary.totalQty} 份<span class="money-inline">¥${formatPrice(summary.totalAmount)}</span>`;
  } else {
    homeSummaryLine.textContent = `今日 ${summary.totalQty} 份`;
  }

  const counts = store.getProductCountsForDate(today);
  const products = store.getActiveProducts();

  productGrid.innerHTML = products
    .map((p) => {
      const count = counts[p.id] || 0;
      const metaParts = [];
      const priceText = p.price !== null ? formatPrice(p.price) : '';
      if (p.spec && p.spec !== `${priceText}元` && p.spec !== `¥${priceText}`) {
        metaParts.push(p.spec);
      }
      if (p.price !== null) {
        metaParts.push(`¥${priceText}`);
      }
      const metaHtml = metaParts.length
        ? `<div class="product-meta">${escapeHTML(metaParts.join(' · '))}</div>`
        : '';

      return `
        <button
          class="product-card"
          type="button"
          role="listitem"
          data-product-id="${escapeHTML(p.id)}"
          aria-label="${escapeHTML(productDisplayTitle(p))}，今日已记${count}份，点击加1"
        >
          <div class="card-top">
            <span class="dot tone-${escapeHTML(p.tone)}"></span>
            <span class="count-badge ${count > 0 ? '' : 'hidden'}">${count}</span>
          </div>
          <div class="card-body">
            <div class="product-name">${escapeHTML(p.name)}</div>
            ${metaHtml}
          </div>
        </button>
      `;
    })
    .join('');

  const last = store.getLastRecord(today);
  if (last) {
    const label = last.spec ? `${last.productName}(${last.spec})` : last.productName;
    const qtyText = last.qty > 1 ? ` ×${last.qty}` : '';
    undoText.textContent = `已记 ${label}${qtyText} · ${getShortTimeStr(last.timestamp)}`;
    undoBar.classList.remove('hidden');
    homeHint.classList.add('hidden');
  } else {
    undoBar.classList.add('hidden');
    homeHint.classList.remove('hidden');
  }
}

function recordTap(productId, qty = 1, cardEl = null) {
  const rec = store.addRecord(productId, qty);
  if (!rec) return;
  haptic(12);

  if (cardEl) {
    // Visual micro-feedback before/during re-render
    const rectCardId = productId;
    renderHome();
    const updatedCard = productGrid.querySelector(`[data-product-id="${CSS.escape(rectCardId)}"]`);
    if (updatedCard) {
      updatedCard.classList.add('flash');
      const badge = updatedCard.querySelector('.count-badge');
      if (badge) badge.classList.add('pop');
      const floatEl = document.createElement('span');
      floatEl.className = 'plus-float';
      floatEl.textContent = `+${qty}`;
      updatedCard.appendChild(floatEl);
      setTimeout(() => {
        updatedCard.classList.remove('flash');
        floatEl.remove();
      }, 540);
    }
  } else {
    renderHome();
  }
}

// Pointer tap + long-press handling on product grid (zero double-fire on touch/mouse)
let pressTimer = null;
let longPressTriggered = false;
let pressedCard = null;
let pressStartX = 0;
let pressStartY = 0;

productGrid.addEventListener('pointerdown', (e) => {
  const card = e.target.closest('.product-card');
  if (!card) return;
  pressedCard = card;
  longPressTriggered = false;
  pressStartX = e.clientX;
  pressStartY = e.clientY;
  card.classList.add('is-pressed');

  clearTimeout(pressTimer);
  pressTimer = setTimeout(() => {
    longPressTriggered = true;
    card.classList.remove('is-pressed');
    haptic(25);
    openQuickModal(card.dataset.productId);
  }, 420);
});

productGrid.addEventListener('pointermove', (e) => {
  if (!pressedCard) return;
  const dx = Math.abs(e.clientX - pressStartX);
  const dy = Math.abs(e.clientY - pressStartY);
  if (dx > 12 || dy > 12) {
    clearTimeout(pressTimer);
    pressedCard.classList.remove('is-pressed');
    pressedCard = null;
  }
});

function clearPressState() {
  clearTimeout(pressTimer);
  if (pressedCard) {
    pressedCard.classList.remove('is-pressed');
    pressedCard = null;
  }
}

productGrid.addEventListener('pointerup', (e) => {
  const card = e.target.closest('.product-card');
  const wasCurrent = card && card === pressedCard;
  clearPressState();
  if (wasCurrent && !longPressTriggered) {
    recordTap(card.dataset.productId, 1, card);
  }
});

productGrid.addEventListener('pointercancel', clearPressState);
productGrid.addEventListener('contextmenu', (e) => {
  if (e.target.closest('.product-card')) e.preventDefault();
});

// Keyboard accessibility (Enter / Space)
productGrid.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' || e.key === ' ') {
    const card = e.target.closest('.product-card');
    if (card) {
      e.preventDefault();
      recordTap(card.dataset.productId, 1, card);
    }
  }
});

btnUndo.addEventListener('click', () => {
  const today = getLocalDateStr();
  const removed = store.undoLastRecord(today);
  if (!removed) return;
  haptic(15);
  renderHome();
  const label = removed.spec ? `${removed.productName}(${removed.spec})` : removed.productName;
  showToast(`已撤销：${label}${removed.qty > 1 ? ` ×${removed.qty}` : ''}`);
});

// ================= QUICK QUANTITY MODAL =================

function openQuickModal(productId) {
  const p = store.getProductById(productId);
  if (!p) return;
  quickTargetProductId = productId;
  const todayCount = store.getProductCountsForDate(getLocalDateStr())[productId] || 0;
  quickModalTitle.textContent = productDisplayTitle(p);
  quickModalSub.textContent = `今日已记 ${todayCount} 份`;
  btnQuickMinus.disabled = todayCount <= 0;
  quickModal.classList.remove('hidden');
}

function closeQuickModal() {
  quickTargetProductId = null;
  quickModal.classList.add('hidden');
}

$('btn-close-quick').addEventListener('click', closeQuickModal);
quickModal.addEventListener('click', (e) => {
  if (e.target === quickModal) closeQuickModal();
});

quickModal.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-quick-qty]');
  if (!btn || !quickTargetProductId) return;
  const delta = Number(btn.dataset.quickQty);
  const pid = quickTargetProductId;
  closeQuickModal();
  if (delta > 0) {
    const card = productGrid.querySelector(`[data-product-id="${CSS.escape(pid)}"]`);
    recordTap(pid, delta, card);
  } else if (delta === -1) {
    const res = store.decrementProductToday(pid, getLocalDateStr());
    if (res) {
      haptic(15);
      renderHome();
      showToast(`已减 1 份：${res.productName}`);
    }
  }
});

// ================= RECORDS & EXPORT VIEW =================

function getCurrentFilterRecords() {
  const today = getLocalDateStr();
  if (recordFilter === 'today') {
    return {
      records: store.getRecordsForDate(today),
      titleLabel: today,
      fileSlug: today,
      clearableDate: today,
    };
  }
  if (recordFilter === 'yesterday') {
    const yest = shiftDateStr(today, -1);
    return {
      records: store.getRecordsForDate(yest),
      titleLabel: yest,
      fileSlug: yest,
      clearableDate: yest,
    };
  }
  if (recordFilter === 'custom') {
    return {
      records: store.getRecordsForDate(customDateStr),
      titleLabel: customDateStr,
      fileSlug: customDateStr,
      clearableDate: customDateStr,
    };
  }
  return {
    records: store.getAllRecords(),
    titleLabel: '全部日期',
    fileSlug: `all_${today}`,
    clearableDate: null,
  };
}

function renderRecords() {
  document.querySelectorAll('.seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.filter === recordFilter);
  });

  const today = getLocalDateStr();
  if (recordFilter === 'today') recordsDateInput.value = today;
  else if (recordFilter === 'yesterday') recordsDateInput.value = shiftDateStr(today, -1);
  else if (recordFilter === 'custom') recordsDateInput.value = customDateStr;
  else recordsDateInput.value = '';

  const { records, clearableDate } = getCurrentFilterRecords();
  const summary = summarizeRecords(records, store.getAllProducts());

  recordsTotalQty.textContent = `${summary.totalQty} 份`;
  recordsTotalAmount.textContent =
    summary.pricedQty > 0 ? `¥${formatPrice(summary.totalAmount)}` : '—';

  if (summary.unpricedQty > 0) {
    recordsUnpricedNote.textContent =
      summary.pricedQty > 0
        ? `另有 ${summary.unpricedQty} 份未设单价，可在「价格」页补填`
        : `${summary.unpricedQty} 份暂未设单价，可在「价格」页随时添加`;
    recordsUnpricedNote.classList.remove('hidden');
  } else {
    recordsUnpricedNote.classList.add('hidden');
  }

  btnExportCSV.disabled = records.length === 0;
  btnCopyText.disabled = records.length === 0;

  if (clearableDate && records.length > 0) {
    btnClearDay.classList.remove('hidden');
  } else {
    btnClearDay.classList.add('hidden');
  }

  // Breakdown list
  if (summary.items.length === 0) {
    recordsBreakdown.innerHTML = `<div class="empty-state">这段时间还没有记录</div>`;
  } else {
    recordsBreakdown.innerHTML = summary.items
      .map((item) => {
        const name = item.spec ? `${item.productName} · ${item.spec}` : item.productName;
        const unitSub = item.hasPrice ? `单价 ¥${formatPrice(item.unitPrice)}` : '未设价';
        const moneyHtml = item.hasPrice
          ? `<span class="money-tag">¥${formatPrice(item.subtotal)}</span>`
          : `<span class="money-tag muted">未设价</span>`;
        return `
          <div class="list-row">
            <div class="row-main">
              <div class="row-title">${escapeHTML(name)}</div>
              <div class="row-sub">${escapeHTML(unitSub)}</div>
            </div>
            <div class="row-right">
              <span class="qty-tag">× ${item.qty}</span>
              ${moneyHtml}
            </div>
          </div>
        `;
      })
      .join('');
  }

  // Timeline list (newest first)
  if (records.length === 0) {
    recordsTimeline.innerHTML = `<div class="empty-state">暂无逐笔明细</div>`;
  } else {
    const sorted = [...records].sort((a, b) => b.timestamp - a.timestamp);
    recordsTimeline.innerHTML = sorted
      .map((r) => {
        const name = r.spec ? `${r.productName} · ${r.spec}` : r.productName;
        const timeStr =
          recordFilter === 'all'
            ? `${r.dateStr} ${getShortTimeStr(r.timestamp)}`
            : getShortTimeStr(r.timestamp);
        const subtotal =
          r.unitPrice !== null
            ? `¥${formatPrice(Math.round(r.unitPrice * r.qty * 100) / 100)}`
            : '未设价';
        return `
          <div class="list-row">
            <div class="row-main">
              <div class="row-title">${escapeHTML(name)}${r.qty > 1 ? ` ×${r.qty}` : ''}</div>
              <div class="row-sub">${escapeHTML(timeStr)}</div>
            </div>
            <div class="row-right">
              <span class="money-tag ${r.unitPrice === null ? 'muted' : ''}">${escapeHTML(subtotal)}</span>
              <button class="row-del-btn" data-delete-record="${escapeHTML(r.id)}" type="button" aria-label="删除此条记录">×</button>
            </div>
          </div>
        `;
      })
      .join('');
  }
}

document.querySelectorAll('.seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    recordFilter = btn.dataset.filter;
    renderRecords();
  });
});

recordsDateInput.addEventListener('change', () => {
  if (!recordsDateInput.value) return;
  customDateStr = recordsDateInput.value;
  recordFilter = 'custom';
  renderRecords();
});

recordsTimeline.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-delete-record]');
  if (!btn) return;
  const removed = store.deleteRecord(btn.dataset.deleteRecord);
  if (removed) {
    renderRecords();
    showToast(`已删除：${removed.productName}`);
  }
});

btnClearDay.addEventListener('click', () => {
  const { clearableDate } = getCurrentFilterRecords();
  if (!clearableDate) return;
  if (!window.confirm(`确定清空 ${clearableDate} 的全部记录吗？此操作不可恢复。`)) {
    return;
  }
  const n = store.clearDateRecords(clearableDate);
  renderRecords();
  showToast(`已清空 ${n} 条记录`);
});

btnExportCSV.addEventListener('click', async () => {
  const { records, titleLabel, fileSlug } = getCurrentFilterRecords();
  if (records.length === 0) return;
  const csv = buildCSV(records, titleLabel, store.getAllProducts());
  const filename = `销售记录_${fileSlug}.csv`;
  const result = await shareOrDownloadFile(csv, filename, 'text/csv;charset=utf-8');
  if (result === 'shared') showToast('已调起分享 / 保存表格');
  else if (result === 'downloaded') showToast(`已导出 ${filename}`);
});

btnCopyText.addEventListener('click', async () => {
  const { records, titleLabel } = getCurrentFilterRecords();
  if (records.length === 0) return;
  const text = buildTextSummary(records, titleLabel, store.getAllProducts());
  const ok = await copyText(text);
  showToast(ok ? '已复制汇总，可直接粘贴发送' : '复制失败，请尝试导出 CSV');
});

// ================= SETTINGS / PRICES VIEW =================

function renderSettings() {
  const backfillable = store.countUnpricedRecords();
  if (backfillable > 0) {
    backfillText.textContent = `有 ${backfillable} 条历史记录当时未设价，现可按已设单价补填`;
    backfillBanner.classList.remove('hidden');
  } else {
    backfillBanner.classList.add('hidden');
  }

  const all = store.getAllProducts();
  const active = all.filter((p) => p.active);
  const archived = all.filter((p) => !p.active);

  settingsProductList.innerHTML = active
    .map((p) => {
      const priceVal = p.price !== null ? formatPrice(p.price) : '';
      return `
        <div class="price-row">
          <button class="price-item-info" data-edit-product="${escapeHTML(p.id)}" type="button">
            <span class="dot tone-${escapeHTML(p.tone)}"></span>
            <div class="price-item-text">
              <div class="row-title">${escapeHTML(p.name)}</div>
              ${p.spec ? `<div class="row-sub">${escapeHTML(p.spec)} · 点此编辑</div>` : `<div class="row-sub">点此编辑名称</div>`}
            </div>
          </button>
          <label class="price-input-box" aria-label="${escapeHTML(p.name)}单价">
            <span class="yen-sign">¥</span>
            <input
              class="price-input"
              type="number"
              inputmode="decimal"
              step="0.01"
              min="0"
              placeholder="待定"
              value="${escapeHTML(priceVal)}"
              data-price-product="${escapeHTML(p.id)}"
            />
          </label>
        </div>
      `;
    })
    .join('');

  if (archived.length > 0) {
    archivedSection.classList.remove('hidden');
    archivedProductList.innerHTML = archived
      .map(
        (p) => `
          <div class="list-row">
            <div class="row-main">
              <div class="row-title">${escapeHTML(productDisplayTitle(p))}</div>
            </div>
            <button class="restore-btn" data-restore-product="${escapeHTML(p.id)}" type="button">恢复显示</button>
          </div>
        `
      )
      .join('');
  } else {
    archivedSection.classList.add('hidden');
  }
}

settingsProductList.addEventListener('change', (e) => {
  const input = e.target.closest('[data-price-product]');
  if (!input) return;
  const pid = input.dataset.priceProduct;
  const updated = store.updateProduct(pid, { price: input.value });
  if (updated) {
    input.value = updated.price !== null ? formatPrice(updated.price) : '';
    const backfillable = store.countUnpricedRecords();
    if (backfillable > 0) {
      backfillText.textContent = `有 ${backfillable} 条历史记录当时未设价，现可按已设单价补填`;
      backfillBanner.classList.remove('hidden');
    } else {
      backfillBanner.classList.add('hidden');
    }
    showToast(updated.price !== null ? `${updated.name} 已设为 ¥${formatPrice(updated.price)}` : `${updated.name} 已清空单价`);
  }
});

settingsProductList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-edit-product]');
  if (!btn) return;
  openProductModal(btn.dataset.editProduct);
});

archivedProductList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-restore-product]');
  if (!btn) return;
  store.updateProduct(btn.dataset.restoreProduct, { active: true });
  renderSettings();
  showToast('已恢复到主页');
});

btnBackfill.addEventListener('click', () => {
  const count = store.backfillUnpricedRecords();
  renderSettings();
  showToast(count > 0 ? `已为 ${count} 条历史记录补填单价` : '没有需要补填的记录');
});

// ================= PRODUCT ADD / EDIT MODAL =================

function setSelectedTone(tone) {
  selectedTone = tone;
  document.querySelectorAll('.tone-choice').forEach((btn) => {
    btn.classList.toggle('selected', btn.dataset.tone === tone);
  });
}

document.querySelectorAll('.tone-choice').forEach((btn) => {
  btn.addEventListener('click', () => setSelectedTone(btn.dataset.tone));
});

function openProductModal(productId = null) {
  editingProductId = productId;
  if (productId) {
    const p = store.getProductById(productId);
    if (!p) return;
    productModalTitle.textContent = '编辑商品';
    fieldName.value = p.name;
    fieldSpec.value = p.spec || '';
    fieldPrice.value = p.price !== null ? formatPrice(p.price) : '';
    setSelectedTone(p.tone || 'other');
    btnDeleteProduct.classList.remove('hidden');
  } else {
    productModalTitle.textContent = '新增商品';
    fieldName.value = '';
    fieldSpec.value = '';
    fieldPrice.value = '';
    setSelectedTone('bread');
    btnDeleteProduct.classList.add('hidden');
  }
  productModal.classList.remove('hidden');
  setTimeout(() => fieldName.focus(), 60);
}

function closeProductModal() {
  editingProductId = null;
  productModal.classList.add('hidden');
}

$('btn-add-product').addEventListener('click', () => openProductModal(null));
$('btn-close-product-modal').addEventListener('click', closeProductModal);
productModal.addEventListener('click', (e) => {
  if (e.target === productModal) closeProductModal();
});

productForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const name = fieldName.value.trim();
  if (!name) return;
  const payload = {
    name,
    spec: fieldSpec.value.trim(),
    price: fieldPrice.value,
    tone: selectedTone,
  };
  if (editingProductId) {
    store.updateProduct(editingProductId, payload);
    showToast('商品已更新');
  } else {
    store.addProduct(payload);
    showToast(`已添加：${name}`);
  }
  closeProductModal();
  renderSettings();
});

btnDeleteProduct.addEventListener('click', () => {
  if (!editingProductId) return;
  const p = store.getProductById(editingProductId);
  if (!p) return;
  if (!window.confirm(`确定从主页隐藏/删除「${productDisplayTitle(p)}」吗？已有销售记录不会丢失。`)) {
    return;
  }
  store.removeOrArchiveProduct(editingProductId);
  closeProductModal();
  renderSettings();
  showToast('已移出主页');
});

// ================= BACKUP / RESTORE =================

$('btn-backup-export').addEventListener('click', async () => {
  const json = store.exportBackupJSON();
  const filename = `轻记备份_${getLocalDateStr()}.json`;
  const res = await shareOrDownloadFile(json, filename, 'application/json;charset=utf-8');
  if (res === 'shared') showToast('已调起备份分享');
  else if (res === 'downloaded') showToast(`已下载 ${filename}`);
});

const backupFileInput = $('input-backup-file');
$('btn-backup-import').addEventListener('click', () => {
  backupFileInput.value = '';
  backupFileInput.click();
});

backupFileInput.addEventListener('change', async () => {
  const file = backupFileInput.files && backupFileInput.files[0];
  if (!file) return;
  try {
    const text = await file.text();
    if (!window.confirm('恢复备份会覆盖当前本机数据，确定继续吗？')) return;
    store.importBackupJSON(text);
    renderSettings();
    renderHome();
    showToast('备份已恢复');
  } catch {
    showToast('备份文件无法识别，请检查文件');
  }
});

// ================= NAVIGATION BINDINGS =================

$('btn-open-records').addEventListener('click', () => {
  recordFilter = 'today';
  openView('records');
});

$('btn-open-settings').addEventListener('click', () => {
  openView('settings');
});

document.querySelectorAll('[data-back]').forEach((btn) => {
  btn.addEventListener('click', () => openView('home'));
});

// Refresh date automatically when app returns to foreground (e.g., next morning!)
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (activeView === 'home') renderHome();
    else if (activeView === 'records') renderRecords();
  }
});

// Allow native Android Back button to close modals / sheets before exiting app
window.__qingjiHandleBack = () => {
  if (!quickModal.classList.contains('hidden')) {
    closeQuickModal();
    return true;
  }
  if (!productModal.classList.contains('hidden')) {
    closeProductModal();
    return true;
  }
  if (activeView !== 'home') {
    openView('home');
    return true;
  }
  return false;
};

// ================= SERVICE WORKER & PERSISTENT STORAGE =================

async function initApp() {
  renderHome();

  const hydrated = await store.hydrateFromIDBIfEmpty();
  if (hydrated) {
    renderHome();
  }

  // Request persistent storage so mobile OS avoids evicting offline records
  if (navigator.storage && typeof navigator.storage.persist === 'function') {
    try {
      await navigator.storage.persist();
    } catch {
      // ignore
    }
  }

  const isLocalNativeApk =
    typeof window !== 'undefined' && window.location && window.location.hostname === 'qingji.local';

  if (!isLocalNativeApk && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // SW requires HTTPS or localhost; app still works via localStorage
      });
    });
  }
}

initApp();
