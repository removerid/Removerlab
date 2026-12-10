const SS_ID = "1OGK7gei7-hSYwgFpjdftp_8nvu2pHVxYp6yaiNttUXk";
const WA_ADMIN = "6288219502862";
function doGet(e) {
  const page = e && e.parameter && e.parameter.page ? e.parameter.page : 'home';
  try {
    if (page === 'login') return HtmlService.createTemplateFromFile('Login').evaluate().setTitle('Masuk / Daftar').addMetaTag('viewport', 'width=device-width, initial-scale=1');
    if (page === 'dashboard') return HtmlService.createTemplateFromFile('Dashboard').evaluate().setTitle('Dashboard').addMetaTag('viewport', 'width=device-width, initial-scale=1');
    return HtmlService.createTemplateFromFile('Index').evaluate().setTitle('Remove Laboratory').addMetaTag('viewport', 'width=device-width, initial-scale=1');
  } catch (err) {
    return HtmlService.createHtmlOutput('<h2>ERROR: ' + err.toString() + '</h2><p>Page: ' + page + '</p>');
  }
}
function getWebAppUrl() { return ScriptApp.getService().getUrl(); }
function getSheet(nama) { return SpreadsheetApp.openById(SS_ID).getSheetByName(nama); }
function hashPassword(pass) {
  const d = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, pass);
  return d.map(b => ('0' + (b & 0xFF).toString(16)).slice(-2)).join('');
}
function registerUser(data) {
  try {
    var cleanUsername = String(data.username || '').trim().replace('@','').replace(/\s+/g,'').toLowerCase();
    data.username = cleanUsername;
    if(!cleanUsername) return { success: false, message: 'Isi Username IG dulu ya' };
    const sheet = getSheet('Users');
    const rows = sheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (rows[i][2] === data.email) return { success: false, message: 'Email sudah terdaftar, silahkan login.' };
      if (String(rows[i][1]).toLowerCase() === cleanUsername) return { success: false, message: 'Username IG sudah dipakai.' };
    }
    const user_id = 'USR-' + new Date().getTime();
    sheet.appendRow([user_id, cleanUsername, data.email, data.phone, data.name, data.city, new Date(), hashPassword(data.password), '']);
    return { success: true, user_id: user_id, username: cleanUsername, name: data.name, email: data.email, photo: '' };
  } catch (e) { return { success: false, message: 'Error register: ' + e.toString() }; }
}
function loginUser(email, password) {
  try {
    const sheet = getSheet('Users');
    const rows = sheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (rows[i][2] === email && rows[i][7] === hashPassword(password)) {
        return { success: true, user_id: rows[i][0], username: rows[i][1], email: rows[i][2], phone: rows[i][3], name: rows[i][4], city: rows[i][5], photo: '' };
      }
    }
    return { success: false, message: 'Email / password salah' };
  } catch (e) { return { success: false, message: 'Error login: ' + e.toString() }; }
}
function getUserPhoto(user_id) { return ''; }
function updateProfile(data) {
  try {
    const sheet = getSheet('Users');
    const rows = sheet.getDataRange().getValues();
    for (let i = 1; i < rows.length; i++) {
      if (rows[i][0] === data.user_id) {
        sheet.getRange(i + 1, 4).setValue(data.phone);
        sheet.getRange(i + 1, 5).setValue(data.name);
        sheet.getRange(i + 1, 6).setValue(data.city);
        sheet.getRange(i + 1, 7).setValue(new Date());
        return { success: true, message: 'Profil berhasil diupdate' };
      }
    }
    return { success: false, message: 'User tidak ditemukan' };
  } catch (e) { return { success: false, message: e.toString() }; }
}
function saveProfilePhoto(user_id, photoBase64) { return { success: true }; }
function addShoeOnly(data) {
  try {
    const sheet = getSheet('Shoes');
    const shoe_id = 'SHOE-' + new Date().getTime();
    sheet.appendRow([shoe_id, data.user_id, data.username, data.model, data.material, data.notes, '', 0, new Date(), data.jenis, data.warna]);
    return { success: true, shoe_id: shoe_id };
  } catch (e) { return { success: false, message: 'Gagal tambah sepatu: ' + e.toString() }; }
}
function getSepatuByUser(user_id) {
  try {
    const sheet = getSheet('Shoes');
    const rows = sheet.getDataRange().getValues();
    let out = [];
    for (let i = 1; i < rows.length; i++) {
      if (String(rows[i][1]) === String(user_id)) {
        out.push({ shoe_id: rows[i][0], user_id: rows[i][1], username: rows[i][2], model: rows[i][3], material: rows[i][4], notes: rows[i][5], photo_url: '', treatment_count: rows[i][7] || 0, created_at: rows[i][8], jenis: rows[i][9] || '', warna: rows[i][10] || '' });
      }
    }
    return out.reverse();
  } catch (e) { return []; }
}
function getTreatmentsByShoe(shoe_id) {
  try {
    const sheet = getSheet('Treatments');
    const rows = sheet.getDataRange().getValues();
    let out = [];
    for (let i = 1; i < rows.length; i++) {
      if (rows[i][3] === shoe_id) {
        out.push({ treatment_id: rows[i][0], user_id: rows[i][1], username: rows[i][2], shoe_id: rows[i][3], shoe_name: rows[i][4], service: rows[i][5], delivery: rows[i][6], date: rows[i][7], recorded_at: rows[i][8] });
      }
    }
    return out.reverse();
  } catch (e) { return []; }
}
function getDashboardData(user_id) {
  try {
    const shoes = getSepatuByUser(user_id);
    let allTreatments = [];
    for (let s of shoes) {
      try { allTreatments = allTreatments.concat(getTreatmentsByShoe(s.shoe_id)); } catch(e) {}
    }
    return { success: true, shoes: shoes, treatments: allTreatments, totalSepatu: shoes.length, totalTreatment: allTreatments.length };
  } catch (e) {
    return { success: false, message: e.toString(), shoes: [], treatments: [], totalSepatu: 0, totalTreatment: 0 };
  }
}
function getWAAdmin() { return WA_ADMIN; }
