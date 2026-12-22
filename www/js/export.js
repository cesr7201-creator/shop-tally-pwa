/**
 * Export utilities:
 * 1. Excel/WPS/Numbers-friendly UTF-8 BOM CSV (Summary + Detailed Timeline)
 * 2. Clean plain-text summary for WeChat / Notes
 * 3. Mobile-native Web Share API (iOS & Android) with seamless download fallback
 */

import { formatPrice, getLocalTimeStr, summarizeRecords } from './storage.js';

function escapeCSVCell(val) {
  const str = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function csvRow(cells) {
  return cells.map(escapeCSVCell).join(',');
}

/**
 * Build a complete UTF-8 BOM CSV containing both product summary and per-tap timeline.
 */
export function buildCSV(records, titleLabel, products = []) {
  const summary = summarizeRecords(records, products);
  const lines = [];

  lines.push(csvRow([`${titleLabel} 销售汇总`]));
  lines.push(csvRow(['品名', '规格', '数量', '单价(元)', '小计(元)']));

  for (const item of summary.items) {
    lines.push(
      csvRow([
        item.productName,
        item.spec,
        item.qty,
        item.hasPrice ? formatPrice(item.unitPrice) : '未设价',
        item.hasPrice ? formatPrice(item.subtotal) : '-',
      ])
    );
  }

  lines.push(
    csvRow([
      '合计',
      summary.unpricedQty > 0 ? `含${summary.unpricedQty}份未设价` : '',
      summary.totalQty,
      '',
      summary.pricedQty > 0 ? formatPrice(summary.totalAmount) : '-',
    ])
  );

  lines.push('');
  lines.push(csvRow([`${titleLabel} 逐笔明细`]));
  lines.push(csvRow(['日期', '时间', '品名', '规格', '数量', '单价(元)', '小计(元)']));

  const sorted = [...records].sort((a, b) => a.timestamp - b.timestamp);
  for (const r of sorted) {
    const subtotal =
      r.unitPrice !== null ? formatPrice(Math.round(r.unitPrice * r.qty * 100) / 100) : '-';
    lines.push(
      csvRow([
        r.dateStr,
        getLocalTimeStr(r.timestamp),
        r.productName,
        r.spec || '',
        r.qty,
        r.unitPrice !== null ? formatPrice(r.unitPrice) : '未设价',
        subtotal,
      ])
    );
  }

  // UTF-8 BOM ensures Excel/WPS/Apple Numbers opens Chinese cleanly without garbled text
  return '\uFEFF' + lines.join('\r\n');
}

/**
 * Build a crisp plain-text summary suitable for pasting into WeChat or Notes.
 */
export function buildTextSummary(records, titleLabel, products = []) {
  const summary = summarizeRecords(records, products);
  const lines = [`【${titleLabel} 销售记录】`];

  if (summary.items.length === 0) {
    lines.push('暂无记录');
    return lines.join('\n');
  }

  for (const item of summary.items) {
    const nameWithSpec = item.spec ? `${item.productName}(${item.spec})` : item.productName;
    if (item.hasPrice) {
      lines.push(`${nameWithSpec} × ${item.qty}  ¥${formatPrice(item.subtotal)}`);
    } else {
      lines.push(`${nameWithSpec} × ${item.qty}`);
    }
  }

  lines.push('──────────');
  let footer = `合计：${summary.totalQty} 份`;
  if (summary.pricedQty > 0) {
    footer += ` | ¥${formatPrice(summary.totalAmount)}`;
  }
  if (summary.unpricedQty > 0 && summary.pricedQty > 0) {
    footer += `（另有 ${summary.unpricedQty} 份未设价）`;
  }
  lines.push(footer);
  return lines.join('\n');
}

/**
 * Share file via native Android bridge (when running in APK), native Web Share API
 * (iOS / Android browser), or standard anchor download fallback.
 * @returns {Promise<'shared' | 'downloaded' | 'cancelled'>}
 */
export async function shareOrDownloadFile(content, filename, mimeType = 'text/csv;charset=utf-8') {
  if (
    typeof window !== 'undefined' &&
    window.AndroidBridge &&
    typeof window.AndroidBridge.exportFile === 'function'
  ) {
    try {
      const res = window.AndroidBridge.exportFile(filename, mimeType, content);
      if (res === 'shared') return 'shared';
      if (res === 'saved') return 'downloaded';
    } catch {
      // Fall through to browser download
    }
  }

  const blob = new Blob([content], { type: mimeType });

  // Prefer native Web Share API with files on mobile (great for iOS PWA -> Save to Files / WeChat)
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function' && typeof File === 'function') {
    try {
      const file = new File([blob], filename, { type: mimeType });
      if (!navigator.canShare || navigator.canShare({ files: [file] })) {
        await navigator.share({
          files: [file],
          title: filename,
        });
        return 'shared';
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to standard anchor download
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    a.remove();
  }, 1500);
  return 'downloaded';
}

/**
 * Copy text to clipboard with legacy fallback for strict WebViews.
 */
export async function copyText(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && navigator.clipboard.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    ta.style.pointerEvents = 'none';
    document.body.appendChild(ta);
    ta.select();
    ta.setSelectionRange(0, text.length);
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}
