/**
 * REMOVERLAB Owner Dashboard API (Google Apps Script)
 * Membaca langsung dari tab `SEPATU MASUK` (dan opsional `EXPENSES` / `PENGELUARAN`)
 * tanpa migrasi/explode data ke tabel baru.
 */

const OWNER_DASHBOARD_CONFIG = {
const API_URL = "https://script.google.com/macros/s/AKfycbyNInM54mJa7V9pwC7jDwFl_i7VFzg3zYAD7T9aUve2CVAGjZkS4u6RL3_Qgnyt78fClw/exec";
  SHEET_ORDERS: 'SEPATU MASUK',
  SHEET_EXPENSES: 'EXPENSES',
  NON_SHOE_KEYWORDS: ['BAG CLEAN', 'BANDANA', 'KAOS KAKI']
};

function getOwnerDashboardData(filters = {}) {
  const ss = OWNER_DASHBOARD_CONFIG.SPREADSHEET_ID
    ? SpreadsheetApp.openById(OWNER_DASHBOARD_CONFIG.SPREADSHEET_ID)
    : SpreadsheetApp.getActiveSpreadsheet();

  const ordersSheet = ss.getSheetByName(OWNER_DASHBOARD_CONFIG.SHEET_ORDERS);
  if (!ordersSheet) {
    return { ok: false, error: 'Sheet tidak ditemukan: ' + OWNER_DASHBOARD_CONFIG.SHEET_ORDERS };
  }

  const rows = ordersSheet.getDataRange().getValues();
  if (rows.length < 2) {
    return {
      ok: true,
      summary: { totalOrders: 0, totalShoes: 0, totalRevenue: 0, totalExpenses: 0, netProfit: 0 },
      byKasir: {},
      byTreatment: {},
      recentOrders: []
    };
  }

  const headers = rows[0].map(h => String(h || '').trim().toUpperCase());
  const idx = (name) => headers.indexOf(name);

  const cOrderId = idx('ID ORDER');
  const cTglMasuk = idx('TANGGAL MASUK');
  const cTglKeluar = idx('TANGGAL KELUAR');
  const cKasir = idx('KASIR');
  const cNama = idx('NAMA');
  const cKet = idx('KET');
  const cNoHp = idx('NO HP');
  const cTreatment = idx('TREATMENT');
  const cJml = idx('JML');
  const cNote = idx('NOTE');
  const cTotalBayar = idx('TOTAL PEMBAYARAN');
  const cFotoBefore = idx('FOTO BEFORE');
  const cFotoAfter = idx('FOTO AFTER');

  const filterKasir = String(filters.kasir || '').trim().toUpperCase();
  const filterKet = String(filters.ket || '').trim().toUpperCase();

  let totalOrders = 0;
  let totalShoes = 0;
  let totalRevenue = 0;
  let nonShoeCount = 0;
  let zeroQtyCount = 0;

  const byKasir = {};
  const byTreatment = {};
  const orders = [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r];
    const orderId = cOrderId >= 0 ? String(row[cOrderId] || '').trim() : '';
    const nama = cNama >= 0 ? String(row[cNama] || '').trim() : '';
    const treatment = cTreatment >= 0 ? String(row[cTreatment] || '').trim() : '';

    if (!orderId && !nama && !treatment) continue;

    const kasir = cKasir >= 0 ? String(row[cKasir] || '').trim() : '';
    const ket = cKet >= 0 ? String(row[cKet] || '').trim() : '';

    if (filterKasir && kasir.toUpperCase() !== filterKasir) continue;
    if (filterKet && ket.toUpperCase() !== filterKet) continue;

    const jml = parseOwnerInt_(cJml >= 0 ? row[cJml] : 0);
    const totalBayar = parseOwnerCurrency_(cTotalBayar >= 0 ? row[cTotalBayar] : 0);
    const upperTreatment = treatment.toUpperCase();
    const isNonShoe = OWNER_DASHBOARD_CONFIG.NON_SHOE_KEYWORDS.some(k => upperTreatment.indexOf(k) !== -1);

    if (isNonShoe) nonShoeCount++;
    if (jml <= 0) zeroQtyCount++;

    totalOrders++;
    totalShoes += jml;
    totalRevenue += totalBayar;

    const kasirKey = kasir || 'TANPA KASIR';
    if (!byKasir[kasirKey]) byKasir[kasirKey] = { orders: 0, shoes: 0, revenue: 0 };
    byKasir[kasirKey].orders++;
    byKasir[kasirKey].shoes += jml;
    byKasir[kasirKey].revenue += totalBayar;

    const treatKey = treatment || 'TANPA TREATMENT';
    if (!byTreatment[treatKey]) byTreatment[treatKey] = { orders: 0, shoes: 0, revenue: 0 };
    byTreatment[treatKey].orders++;
    byTreatment[treatKey].shoes += jml;
    byTreatment[treatKey].revenue += totalBayar;

    orders.push({
      orderId: orderId,
      tanggalMasuk: cTglMasuk >= 0 ? formatOwnerDate_(row[cTglMasuk]) : '',
      tanggalKeluar: cTglKeluar >= 0 ? formatOwnerDate_(row[cTglKeluar]) : '',
      kasir: kasir,
      nama: nama,
      ket: ket,
      noHp: cNoHp >= 0 ? String(row[cNoHp] || '').trim() : '',
      treatment: treatment,
      jml: jml,
      isNonShoe: isNonShoe,
      note: cNote >= 0 ? String(row[cNote] || '').trim() : '',
      totalPembayaran: totalBayar,
      fotoBeforeRef: cFotoBefore >= 0 ? String(row[cFotoBefore] || '').trim() : '',
      fotoAfterRef: cFotoAfter >= 0 ? String(row[cFotoAfter] || '').trim() : ''
    });
  }

  const totalExpenses = getOwnerExpensesTotal_(ss);
  const netProfit = totalRevenue - totalExpenses;

  return {
    ok: true,
    updatedAt: new Date().toISOString(),
    summary: {
      totalOrders: totalOrders,
      totalShoes: totalShoes,
      totalRevenue: totalRevenue,
      totalExpenses: totalExpenses,
      netProfit: netProfit,
      nonShoeCount: nonShoeCount,
      zeroQtyCount: zeroQtyCount
    },
    byKasir: byKasir,
    byTreatment: byTreatment,
    recentOrders: orders.slice(-50).reverse()
  };
}

function getOwnerExpensesTotal_(ss) {
  const expSheet = ss.getSheetByName(OWNER_DASHBOARD_CONFIG.SHEET_EXPENSES) || ss.getSheetByName('PENGELUARAN');
  if (!expSheet) return 0;

  const data = expSheet.getDataRange().getValues();
  if (data.length < 2) return 0;

  const headers = data[0].map(h => String(h || '').trim().toUpperCase());
  const idxTunai = headers.indexOf('TUNAI');
  const idxKas = headers.indexOf('KAS');

  let total = 0;
  for (let r = 1; r < data.length; r++) {
    const row = data[r];
    const valTunai = idxTunai >= 0 ? parseOwnerCurrency_(row[idxTunai]) : 0;
    const valKas = idxKas >= 0 ? parseOwnerCurrency_(row[idxKas]) : 0;
    total += (valTunai || valKas || 0);
  }
  return total;
}

function doGet(e) {
  const params = (e && e.parameter) || {};
  const action = String(params.action || 'ownerDashboard');

  let payload;
  if (action === 'ownerDashboard') {
    payload = getOwnerDashboardData({
      kasir: params.kasir || '',
      ket: params.ket || ''
    });
  } else {
    payload = { ok: false, error: 'Action tidak dikenali: ' + action };
  }

  return ContentService
    .createTextOutput(JSON.stringify(payload))
    .setMimeType(ContentService.MimeType.JSON);
}

function parseOwnerInt_(val) {
  const n = parseInt(String(val || '0').replace(/[^0-9-]/g, ''), 10);
  return isNaN(n) ? 0 : Math.max(0, n);
}

function parseOwnerCurrency_(val) {
  if (typeof val === 'number') return val;
  const cleaned = String(val || '0').replace(/[^0-9.-]/g, '');
  const n = Number(cleaned);
  return isNaN(n) ? 0 : n;
}

function formatOwnerDate_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, Session.getScriptTimeZone() || 'Asia/Makassar', 'dd/MM/yyyy');
  }
  return String(val).trim();
}
