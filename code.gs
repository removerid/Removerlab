
/*******************************************************
 * REMOVE LABORATORY — BACKEND API
 * Google Apps Script Web App
 *
 * Spreadsheet:
 * 1OGK7gei7-hSYwgFpjdftp_8nvu2pHVxYp6yaiNttUXk
 *
 * Drive:
 * Profiles: 12oLpy-RFlNrtTtWcbgOAPI_q_1xf948v
 * Shoes:   1cdkJIaBrhJK3n2CXXh-BrS_OshVbO6a3
 *******************************************************/

const RL_CONFIG = {
  SPREADSHEET_ID: "1OGK7gei7-hSYwgFpjdftp_8nvu2pHVxYp6yaiNttUXk",
  PROFILE_FOLDER_ID: "12oLpy-RFlNrtTtWcbgOAPI_q_1xf948v",
  SHOES_FOLDER_ID: "1cdkJIaBrhJK3n2CXXh-BrS_OshVbO6a3",
  SESSION_TTL_SECONDS: 21600,
  REQUEST_TTL_SECONDS: 300,
  MAX_IMAGE_BYTES: 2 * 1024 * 1024,
  WA_ADMIN: "6288219502862"
};

// Role tetap Remove Laboratory. Perubahan mapping akun dilakukan melalui
// bootstrapRemoveLabRoles() setelah semua akun dipastikan sudah terdaftar.
const RL_ROLE_ACCOUNTS = {
  "djulfirafif@gmail.com": "owner",
  "info.removerid@gmail.com": "manager",
  "sapriansyah185@gmail.com": "bootblack"
};

const RL_HEADERS = {
  Users: [
    "user_id", "username", "name", "email", "phone",
    "city", "password", "photo_url", "created_at",
    "role", "account_status"
  ],
  Shoes: [
    "shoe_id", "user_id", "username", "model", "jenis",
    "material", "warna", "notes", "photo_url",
    "treatment_count", "created_at"
  ],
  Orders: [
    "order_id", "order_group_id", "user_id", "shoe_id", "username", "customer_name",
    "phone", "city", "delivery_method", "shoe_model", "shoe_jenis", "shoe_material",
    "shoe_warna", "shoe_photo_url", "customer_notes", "service",
    "addons", "price", "cashier_id", "cashier_name", "cashier_notes",
    "status", "payment_method", "payment_status", "created_at",
    "offered_at", "responded_at", "approved_at", "updated_at",
    "washing_by", "washing_name", "started_at",
    "handed_over_by", "handed_over_name", "handed_over_at",
    "payment_received_by", "payment_received_name", "payment_received_at",
    "delivery_option", "delivery_fee", "estimated_treatment_total", "estimated_total"
  ],
  OrderLogs: [
    "log_id", "order_id", "actor_id", "actor_name", "action",
    "old_status", "new_status", "notes", "created_at"
  ]
};

/* =========================
   HTTP ENTRY POINTS
========================= */

function doGet(e) {
  const p = (e && e.parameter) || {};
  const action = String(p.action || "ping").trim();

  try {
    let result;

    if (action === "ping") {
      result = {
        success: true,
        message: "Remove Laboratory API Ready",
        version: "2.4.0"
      };
    } else if (action === "poll") {
      result = pollRequest_(p.request_id);
    } else if (action === "getDashboard") {
      result = handleGetDashboard_(p);
    } else if (action === "getRecentShoes") {
      result = handleGetRecentShoes_(p);
    } else if (action === "getCashierDashboard") {
      result = handleGetCashierDashboard_(p);
    } else if (action === "getManagerDashboard") {
      result = handleGetManagerDashboard_(p);
    } else if (action === "getOwnerDashboard") {
      result = handleGetOwnerDashboard_(p);
    } else if (action === "getOwnerFinanceDashboard") {
      result = handleGetOwnerFinanceDashboard_(p);
    } else if (action === "getMyOrders") {
      result = handleGetMyOrders_(p);
    } else {
      result = {
        success: false,
        message: "Action GET tidak dikenal: " + action
      };
    }

    return outputResponse_(result, p.callback);

  } catch (err) {
    return outputResponse_({
      success: false,
      message: safeError_(err)
    }, p.callback);
  }
}

function doPost(e) {
  let requestId = "";

  try {
    const raw = e && e.postData && e.postData.contents
      ? String(e.postData.contents)
      : "";

    if (!raw) {
      throw new Error("Request body kosong.");
    }

    const body = JSON.parse(raw);
    const action = String(body.action || "").trim();
    const payload = body.payload || {};

    requestId = String(body.request_id || "").trim();

    if (!requestId) {
      throw new Error("request_id wajib dikirim.");
    }

    const cachedRequest = CacheService.getScriptCache().get("rl_req_" + requestId);
    if (cachedRequest) {
      return ContentService.createTextOutput(JSON.stringify({
        accepted: true, request_id: requestId, duplicate: true
      })).setMimeType(ContentService.MimeType.JSON);
    }

    let result;

    const writeActions = [
      "register",
      "updateProfile",
      "addShoe",
      "createOrder",
      "offerOrder",
      "confirmOrderGroup",
      "setOwnerPin",
      "resetOwnerPin",
      "requestPasswordReset",
      "resetPassword",
      "createWalkInOrder",
      "rejectOrder",
      "respondOrderOffer",
      "updateOrderStatus",
      "adjustConfirmedOrderPrice",
      "updateOrderGroupStatus",
      "setUserRole"
    ];

    if (writeActions.indexOf(action) !== -1) {
      const lock = LockService.getScriptLock();
      lock.waitLock(20000);

      try {
        result = dispatchPostAction_(action, payload);
      } finally {
        lock.releaseLock();
      }
    } else {
      result = dispatchPostAction_(action, payload);
    }

    CacheService.getScriptCache().put(
      "rl_req_" + requestId,
      JSON.stringify(result),
      RL_CONFIG.REQUEST_TTL_SECONDS
    );

    return ContentService
      .createTextOutput(JSON.stringify({
        accepted: true,
        request_id: requestId
      }))
      .setMimeType(ContentService.MimeType.JSON);

  } catch (err) {
    const failure = {
      success: false,
      message: safeError_(err)
    };

    if (requestId) {
      try {
        CacheService.getScriptCache().put(
          "rl_req_" + requestId,
          JSON.stringify(failure),
          RL_CONFIG.REQUEST_TTL_SECONDS
        );
      } catch (_) {}
    }

    return ContentService
      .createTextOutput(JSON.stringify(failure))
      .setMimeType(ContentService.MimeType.JSON);
  }
}

function dispatchPostAction_(action, payload) {
  switch (action) {
    case "register":
      return handleRegister_(payload);

    case "login":
      return handleLogin_(payload);

    case "updateProfile":
      return handleUpdateProfile_(payload);

    case "addShoe":
      return handleAddShoe_(payload);

    case "createOrder":
      return handleCreateOrder_(payload);

    case "offerOrder":
      return handleOfferOrder_(payload);

    case "confirmOrderGroup":
      return handleConfirmOrderGroup_(payload);

    case "setOwnerPin":
      return handleSetOwnerPin_(payload);

    case "resetOwnerPin":
      return handleResetOwnerPin_(payload);

    case "requestPasswordReset":
      return handleRequestPasswordReset_(payload);

    case "resetPassword":
      return handleResetPassword_(payload);

    case "createWalkInOrder":
      return handleCreateWalkInOrder_(payload);

    case "rejectOrder":
      return handleRejectOrder_(payload);

    case "respondOrderOffer":
      return handleRespondOrderOffer_(payload);

    case "updateOrderStatus":
      return handleUpdateOrderStatus_(payload);

    case "adjustConfirmedOrderPrice":
      return handleAdjustConfirmedOrderPrice_(payload);

    case "updateOrderGroupStatus":
      return handleUpdateOrderGroupStatus_(payload);

    case "setUserRole":
      return handleSetUserRole_(payload);

    default:
      return {
        success: false,
        message: "Action POST tidak dikenal: " + action
      };
  }
}

function outputResponse_(data, callback) {
  const json = JSON.stringify(data);
  const cb = String(callback || "")
    .replace(/[^a-zA-Z0-9_$.]/g, "");

  if (cb) {
    return ContentService
      .createTextOutput(cb + "(" + json + ");")
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }

  return ContentService
    .createTextOutput(json)
    .setMimeType(ContentService.MimeType.JSON);
}

function pollRequest_(requestId) {
  const id = String(requestId || "").trim();

  if (!id) {
    return {
      success: false,
      message: "request_id tidak ditemukan."
    };
  }

  const raw = CacheService.getScriptCache()
    .get("rl_req_" + id);

  if (!raw) {
    return {
      success: false,
      pending: true,
      message: "Menunggu proses server..."
    };
  }

  try {
    return JSON.parse(raw);
  } catch (_) {
    return {
      success: false,
      message: "Respons server tidak valid."
    };
  }
}

function safeError_(err) {
  const message = err && err.message
    ? err.message
    : String(err || "Unknown error");

  return message.substring(0, 500);
}

/* =========================
   SHEETS / HEADER MAPPING
========================= */

function getSpreadsheet_() {
  return SpreadsheetApp.openById(
    RL_CONFIG.SPREADSHEET_ID
  );
}

function getSheet_(name, requiredHeaders) {
  const ss = getSpreadsheet_();
  let sheet = ss.getSheetByName(name);

  if (!sheet) {
    sheet = ss.insertSheet(name);

    sheet.getRange(
      1,
      1,
      1,
      requiredHeaders.length
    ).setValues([requiredHeaders]);

    sheet.setFrozenRows(1);
    return sheet;
  }

  if (
    sheet.getLastRow() === 0 ||
    sheet.getLastColumn() === 0
  ) {
    sheet.getRange(
      1,
      1,
      1,
      requiredHeaders.length
    ).setValues([requiredHeaders]);

    sheet.setFrozenRows(1);
    return sheet;
  }

  const current = sheet.getRange(
    1,
    1,
    1,
    Math.max(
      sheet.getLastColumn(),
      requiredHeaders.length
    )
  )
    .getDisplayValues()[0]
    .map(v => String(v || "").trim().toLowerCase());

  const missing = requiredHeaders.filter(
    h => current.indexOf(h.toLowerCase()) === -1
  );

  // Migrasi aman: hanya menambahkan kolom baru di paling kanan.
  // Data dan urutan kolom lama tidak disentuh.
  if (missing.length) {
    sheet.getRange(1, sheet.getLastColumn() + 1, 1, missing.length)
      .setValues([missing]);
    sheet.setFrozenRows(1);
  }

  return sheet;
}

function headerMap_(sheet) {
  const headers = sheet.getRange(
    1,
    1,
    1,
    sheet.getLastColumn()
  )
    .getDisplayValues()[0]
    .map(v => String(v || "").trim().toLowerCase());

  const map = {};

  headers.forEach((h, i) => {
    if (h) map[h] = i;
  });

  return map;
}

function cell_(row, map, key) {
  const index = map[key];
  return index === undefined ? "" : row[index];
}

function setCell_(row, map, key, value) {
  const index = map[key];

  if (index !== undefined) {
    row[index] = value;
  }
}

/* =========================
   NORMALIZATION / SECURITY
========================= */

function cleanUsername_(value) {
  let username = String(value || "").trim();

  username = username.replace(
    /^https?:\/\/(www\.)?instagram\.com\//i,
    ""
  );

  username = username.split(/[/?#]/)[0];

  return username
    .replace(/^@+/, "")
    .replace(/\s+/g, "")
    .toLowerCase();
}

function normalizePhone62_(value) {
  const digits = String(value || "").replace(/\D/g, "");

  if (!digits) return "";

  if (digits.startsWith("628")) return digits;

  if (digits.startsWith("62")) {
    return "62" + digits.slice(2).replace(/^0+/, "");
  }

  if (digits.startsWith("08")) {
    return "62" + digits.slice(1);
  }

  if (digits.startsWith("8")) {
    return "62" + digits;
  }

  return digits;
}

function makePasswordHash_(password, salt) {
  const digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(salt) + ":" + String(password),
    Utilities.Charset.UTF_8
  );

  return digest.map(b =>
    ("0" + (b & 0xff).toString(16)).slice(-2)
  ).join("");
}

function makeSalt_() {
  return Utilities.getUuid().replace(/-/g, "") +
    Utilities.getUuid().replace(/-/g, "");
}

function createSession_(userId) {
  const token =
    Utilities.getUuid().replace(/-/g, "") +
    Utilities.getUuid().replace(/-/g, "");

  const version = PropertiesService.getScriptProperties()
    .getProperty("RL_AUTH_VERSION_" + String(userId)) || "0";

  CacheService.getScriptCache().put(
    "rl_session_" + token,
    String(userId) + "|" + version,
    RL_CONFIG.SESSION_TTL_SECONDS
  );

  return token;
}

function requireSession_(payload) {
  const token = String(payload.token || "").trim();

  if (!token) {
    throw new Error(
      "Sesi login tidak ditemukan. Silakan login kembali."
    );
  }

  const rawSession = CacheService.getScriptCache()
    .get("rl_session_" + token);

  if (!rawSession) {
    throw new Error(
      "Sesi login sudah berakhir. Silakan login kembali."
    );
  }

  const parts = String(rawSession).split("|");
  const userId = parts[0];
  const sessionVersion = parts.length > 1 ? parts[1] : null;
  const currentVersion = PropertiesService.getScriptProperties()
    .getProperty("RL_AUTH_VERSION_" + userId);

  // Legacy sessions are accepted until an account password reset.
  // A reset creates an auth version and invalidates every prior session.
  if (currentVersion !== null && sessionVersion !== currentVersion) {
    CacheService.getScriptCache().remove("rl_session_" + token);
    throw new Error("Sesi login telah dicabut. Silakan login kembali.");
  }

  if (
    payload.user_id &&
    String(payload.user_id) !== String(userId)
  ) {
    throw new Error("Sesi tidak cocok dengan akun.");
  }

  return String(userId);
}

function publicUser_(row, map) {
  return {
    user_id: String(cell_(row, map, "user_id") || ""),
    username: cleanUsername_(
      cell_(row, map, "username")
    ),
    name: String(cell_(row, map, "name") || ""),
    email: String(cell_(row, map, "email") || ""),
    phone: normalizePhone62_(
      cell_(row, map, "phone")
    ),
    city: String(cell_(row, map, "city") || ""),
    photo: displayDriveUrl_(
      cell_(row, map, "photo_url"),
      "w400"
    ),
    role: String(cell_(row, map, "role") || "customer").trim().toLowerCase(),
    account_status: String(cell_(row, map, "account_status") || "active").trim().toLowerCase()
  };
}

/* =========================
   REGISTRATION / LOGIN
========================= */

function handleRegister_(payload) {
  const username = cleanUsername_(payload.username);
  const name = String(payload.name || "").trim();
  const email = String(payload.email || "")
    .trim()
    .toLowerCase();

  const phone = normalizePhone62_(payload.phone);
  const city = String(payload.city || "").trim();
  const password = String(payload.password || "");

  if (
    !username ||
    !name ||
    !email ||
    !phone ||
    !city ||
    !password
  ) {
    return {
      success: false,
      message: "Semua kolom wajib diisi."
    };
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return {
      success: false,
      message: "Format email tidak valid."
    };
  }

  if (name.split(/\s+/).filter(Boolean).length < 2) {
    return {
      success: false,
      message: "Nama lengkap minimal 2 kata."
    };
  }

  if (password.length < 8) {
    return {
      success: false,
      message: "Password minimal 8 karakter."
    };
  }

  const sheet = getSheet_("Users", RL_HEADERS.Users);
  const map = headerMap_(sheet);
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    const oldEmail = String(
      cell_(rows[i], map, "email") || ""
    ).trim().toLowerCase();

    const oldUsername = cleanUsername_(
      cell_(rows[i], map, "username")
    );

    if (oldEmail === email) {
      return {
        success: false,
        message: "Email sudah terdaftar. Silakan login."
      };
    }

    if (oldUsername === username) {
      return {
        success: false,
        message: "Username IG sudah dipakai."
      };
    }
  }

  const userId = "USR-" +
    Utilities.getUuid().slice(0, 8).toUpperCase();

  const salt = makeSalt_();
  const row = new Array(sheet.getLastColumn()).fill("");

  setCell_(row, map, "user_id", userId);
  setCell_(row, map, "username", username);
  setCell_(row, map, "name", name);
  setCell_(row, map, "email", email);
  setCell_(row, map, "phone", phone);
  setCell_(row, map, "city", city);

  setCell_(
    row,
    map,
    "password",
    salt + ":" + makePasswordHash_(password, salt)
  );

  setCell_(row, map, "photo_url", "");
  setCell_(row, map, "created_at", new Date());
  // Role dari form registrasi sengaja diabaikan. Semua pendaftar = customer.
  setCell_(row, map, "role", "customer");
  setCell_(row, map, "account_status", "active");

  sheet.appendRow(row);
  SpreadsheetApp.flush();

  const verifyRow = sheet.getRange(
    sheet.getLastRow(),
    1,
    1,
    sheet.getLastColumn()
  ).getValues()[0];

  if (
    String(cell_(verifyRow, map, "user_id")) !== userId
  ) {
    throw new Error(
      "Akun belum berhasil diverifikasi di Google Sheets."
    );
  }

  const token = createSession_(userId);

  return {
    success: true,
    user_id: userId,
    token: token,
    username: username,
    name: name,
    email: email,
    phone: phone,
    city: city,
    photo: ""
  };
}

function handleLogin_(payload) {
  const email = String(payload.email || "")
    .trim()
    .toLowerCase();

  const password = String(payload.password || "");

  if (!email || !password) {
    return {
      success: false,
      message: "Email dan password wajib diisi."
    };
  }

  const sheet = getSheet_("Users", RL_HEADERS.Users);
  const map = headerMap_(sheet);
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    const rowEmail = String(
      cell_(rows[i], map, "email") || ""
    ).trim().toLowerCase();

    if (rowEmail !== email) continue;

    const stored = String(
      cell_(rows[i], map, "password") || ""
    );

    let valid = false;

    if (stored.indexOf(":") > 0) {
      const parts = stored.split(":");

      valid = parts[1] === makePasswordHash_(
        password,
        parts[0]
      );

    } else {
      const digest = Utilities.computeDigest(
        Utilities.DigestAlgorithm.SHA_256,
        password,
        Utilities.Charset.UTF_8
      );

      const legacyHash = digest.map(b =>
        ("0" + (b & 0xff).toString(16)).slice(-2)
      ).join("");

      valid =
        stored === legacyHash ||
        stored === password;
    }

    if (!valid) {
      return {
        success: false,
        message: "Email atau password salah."
      };
    }

    const accountStatus = String(cell_(rows[i], map, "account_status") || "active").toLowerCase();
    if (accountStatus !== "active") {
      return { success: false, message: "Akun sedang dinonaktifkan. Hubungi Remove Laboratory." };
    }

    const token = createSession_(
      String(cell_(rows[i], map, "user_id"))
    );

    const user = publicUser_(rows[i], map);
    user.token = token;

    return Object.assign(
      { success: true },
      user
    );
  }

  return {
    success: false,
    message: "Email atau password salah."
  };
}


/* =========================
   FORGOT PASSWORD — EMAIL OTP
========================= */

function passwordResetCacheKey_(email) {
  return "rl_pwreset_" + Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(email).toLowerCase(),
    Utilities.Charset.UTF_8
  ).map(b => ("0" + (b & 255).toString(16)).slice(-2)).join("");
}

function handleRequestPasswordReset_(payload) {
  const email = String(payload.email || "").trim().toLowerCase();

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { success: false, message: "Masukkan alamat email yang valid." };
  }

  const cache = CacheService.getScriptCache();
  const key = passwordResetCacheKey_(email);
  const throttleKey = key + "_cooldown";

  // Same response for registered and unregistered addresses.
  const genericMessage = "Jika email terdaftar dan aktif, kode verifikasi akan dikirim. Periksa kotak masuk atau folder spam.";

  if (cache.get(throttleKey)) {
    return { success: true, message: genericMessage };
  }

  cache.put(throttleKey, "1", 60);

  const sheet = getSheet_("Users", RL_HEADERS.Users);
  const map = headerMap_(sheet);
  const rows = sheet.getDataRange().getValues();

  let account = null;
  for (let i = 1; i < rows.length; i++) {
    const rowEmail = String(cell_(rows[i], map, "email") || "").trim().toLowerCase();
    if (rowEmail === email) {
      const status = String(cell_(rows[i], map, "account_status") || "active").toLowerCase();
      if (status === "active") {
        account = {
          userId: String(cell_(rows[i], map, "user_id") || ""),
          name: String(cell_(rows[i], map, "name") || "Remove Gang")
        };
      }
      break;
    }
  }

  if (!account) return { success: true, message: genericMessage };

  const otp = String(Math.floor(100000 + Math.random() * 900000));
  const salt = makeSalt_();
  const record = {
    email: email,
    user_id: account.userId,
    salt: salt,
    otp_hash: makePasswordHash_(otp, salt),
    attempts: 0,
    created_at: Date.now()
  };

  cache.put(key, JSON.stringify(record), 600);

  const subject = "Kode Reset Password — Remove Laboratory";
  const body =
    "Halo " + account.name + ",\n\n" +
    "Kami menerima permintaan untuk mengatur ulang password akun Remove Laboratory.\n\n" +
    "Kode OTP kamu: " + otp + "\n\n" +
    "Kode ini berlaku selama 10 menit dan hanya dapat digunakan satu kali. " +
    "Jangan berikan kode ini kepada siapa pun.\n\n" +
    "Jika kamu tidak meminta reset password, abaikan email ini.\n\n" +
    "Remove Laboratory";

  try {
    MailApp.sendEmail({
      to: email,
      subject: subject,
      body: body,
      name: "Remove Laboratory"
    });
  } catch (err) {
    cache.remove(key);
    return {
      success: false,
      message: "Email OTP gagal dikirim. Pastikan izin MailApp sudah diberikan pada Apps Script."
    };
  }

  return { success: true, message: genericMessage };
}

function handleResetPassword_(payload) {
  const email = String(payload.email || "").trim().toLowerCase();
  const otp = String(payload.otp || "").trim();
  const newPassword = String(payload.new_password || "");
  const confirmPassword = String(payload.confirm_password || "");

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { success: false, message: "Email tidak valid." };
  }
  if (!/^\d{6}$/.test(otp)) {
    return { success: false, message: "OTP harus terdiri dari 6 angka." };
  }
  if (newPassword.length < 8) {
    return { success: false, message: "Password baru minimal 8 karakter." };
  }
  if (newPassword !== confirmPassword) {
    return { success: false, message: "Konfirmasi password tidak sama." };
  }

  const cache = CacheService.getScriptCache();
  const key = passwordResetCacheKey_(email);
  const raw = cache.get(key);

  if (!raw) {
    return { success: false, message: "OTP sudah kedaluwarsa atau belum diminta. Minta OTP baru." };
  }

  let record;
  try {
    record = JSON.parse(raw);
  } catch (err) {
    cache.remove(key);
    return { success: false, message: "Data OTP tidak valid. Minta OTP baru." };
  }

  if (record.attempts >= 5) {
    cache.remove(key);
    return { success: false, message: "Batas percobaan OTP tercapai. Minta OTP baru." };
  }

  const suppliedHash = makePasswordHash_(otp, record.salt);
  if (suppliedHash !== record.otp_hash) {
    record.attempts += 1;
    const remaining = 5 - record.attempts;
    if (remaining <= 0) {
      cache.remove(key);
      return { success: false, message: "Batas percobaan OTP tercapai. Minta OTP baru." };
    }
    cache.put(key, JSON.stringify(record), 600);
    return { success: false, message: "Kode OTP salah. Sisa percobaan: " + remaining + "." };
  }

  const sheet = getSheet_("Users", RL_HEADERS.Users);
  const map = headerMap_(sheet);
  const rows = sheet.getDataRange().getValues();
  let rowNumber = 0;
  let userId = "";

  for (let i = 1; i < rows.length; i++) {
    const rowEmail = String(cell_(rows[i], map, "email") || "").trim().toLowerCase();
    if (rowEmail === email && String(cell_(rows[i], map, "user_id") || "") === record.user_id) {
      const status = String(cell_(rows[i], map, "account_status") || "active").toLowerCase();
      if (status !== "active") {
        cache.remove(key);
        return { success: false, message: "Akun sedang dinonaktifkan. Hubungi Remove Laboratory." };
      }
      rowNumber = i + 1;
      userId = record.user_id;
      break;
    }
  }

  if (!rowNumber) {
    cache.remove(key);
    return { success: false, message: "Akun tidak ditemukan atau data akun berubah. Minta OTP baru." };
  }

  const salt = makeSalt_();
  const passwordHash = salt + ":" + makePasswordHash_(newPassword, salt);
  sheet.getRange(rowNumber, map.password + 1).setValue(passwordHash);
  SpreadsheetApp.flush();

  // Increment account auth version to revoke all previously issued sessions.
  const props = PropertiesService.getScriptProperties();
  const versionKey = "RL_AUTH_VERSION_" + userId;
  const currentVersion = Number(props.getProperty(versionKey) || 0);
  props.setProperty(versionKey, String(currentVersion + 1));

  cache.remove(key);
  cache.remove(key + "_cooldown");

  return {
    success: true,
    message: "Password berhasil diubah. Silakan login kembali dengan password baru."
  };
}

/* =========================
   PROFILE UPDATE
========================= */

function handleUpdateProfile_(payload) {
  let userId;

  try {
    userId = requireSession_(payload);
  } catch (err) {
    return {
      success: false,
      message: safeError_(err)
    };
  }

  const sheet = getSheet_("Users", RL_HEADERS.Users);
  const map = headerMap_(sheet);
  const rows = sheet.getDataRange().getValues();

  for (let i = 1; i < rows.length; i++) {
    if (
      String(cell_(rows[i], map, "user_id")) !== userId
    ) continue;

    const rowNumber = i + 1;
    const row = rows[i].slice();

    const username = payload.username !== undefined
      ? cleanUsername_(payload.username)
      : cleanUsername_(cell_(row, map, "username"));

    const name = payload.name !== undefined
      ? String(payload.name).trim()
      : String(cell_(row, map, "name") || "");

    const phone = payload.phone !== undefined
      ? normalizePhone62_(payload.phone)
      : normalizePhone62_(cell_(row, map, "phone"));

    const city = payload.city !== undefined
      ? String(payload.city).trim()
      : String(cell_(row, map, "city") || "");

    if (!username || !name) {
      return {
        success: false,
        message: "Username IG dan nama wajib diisi."
      };
    }

    for (let j = 1; j < rows.length; j++) {
      if (j === i) continue;

      const otherUsername = cleanUsername_(
        cell_(rows[j], map, "username")
      );

      if (otherUsername === username) {
        return {
          success: false,
          message: "Username IG sudah digunakan akun lain."
        };
      }
    }

    setCell_(row, map, "username", username);
    setCell_(row, map, "name", name);
    setCell_(row, map, "phone", phone);
    setCell_(row, map, "city", city);

    const incomingPhoto = String(
      payload.photoBase64 || ""
    );

    if (incomingPhoto) {
      const photoUrl = saveImageToDrive_(
        incomingPhoto,
        RL_CONFIG.PROFILE_FOLDER_ID,
        "profile_" + userId
      );

      if (!photoUrl) {
        return {
          success: false,
          message: "Foto profil gagal diunggah."
        };
      }

      setCell_(row, map, "photo_url", photoUrl);
    }

    sheet.getRange(
      rowNumber,
      1,
      1,
      row.length
    ).setValues([row]);

    SpreadsheetApp.flush();

    const saved = sheet.getRange(
      rowNumber,
      1,
      1,
      sheet.getLastColumn()
    ).getValues()[0];

    const user = publicUser_(saved, map);

    if (
      user.username !== username ||
      user.name !== name ||
      user.phone !== phone ||
      user.city !== city ||
      (incomingPhoto && !user.photo)
    ) {
      throw new Error(
        "Pemeriksaan ulang profil gagal. Periksa data di Google Sheets."
      );
    }

    return {
      success: true,
      user: user,
      photo: user.photo,
      message: "Profil berhasil disimpan."
    };
  }

  return {
    success: false,
    message: "Akun tidak ditemukan."
  };
}

/* =========================
   ADD SHOE
========================= */

function handleAddShoe_(payload) {
  let userId;

  try {
    userId = requireSession_(payload);
  } catch (err) {
    return {
      success: false,
      message: safeError_(err)
    };
  }

  const model = String(
    payload.model || payload.shoe_name || ""
  ).trim();

  if (!model) {
    return {
      success: false,
      message: "Model sepatu wajib diisi."
    };
  }

  const userSheet = getSheet_(
    "Users",
    RL_HEADERS.Users
  );

  const userMap = headerMap_(userSheet);
  const userRows = userSheet.getDataRange().getValues();

  let user = null;

  for (let i = 1; i < userRows.length; i++) {
    if (
      String(cell_(userRows[i], userMap, "user_id")) === userId
    ) {
      user = publicUser_(userRows[i], userMap);
      break;
    }
  }

  if (!user) {
    return {
      success: false,
      message: "Akun tidak ditemukan."
    };
  }

  let photoUrl = "";

  const incomingPhoto = String(
    payload.photoBase64 || ""
  );

  if (incomingPhoto) {
    photoUrl = saveImageToDrive_(
      incomingPhoto,
      RL_CONFIG.SHOES_FOLDER_ID,
      "shoe_" + userId
    );

    if (!photoUrl) {
      return {
        success: false,
        message: "Foto sepatu gagal diunggah."
      };
    }
  }

  const sheet = getSheet_("Shoes", RL_HEADERS.Shoes);
  const map = headerMap_(sheet);

  const row = new Array(sheet.getLastColumn()).fill("");

  const shoeId = "SH-" +
    Utilities.getUuid().slice(0, 8).toUpperCase();

  setCell_(row, map, "shoe_id", shoeId);
  setCell_(row, map, "user_id", userId);
  setCell_(row, map, "username", user.username);
  setCell_(row, map, "model", model);

  setCell_(
    row,
    map,
    "jenis",
    String(payload.jenis || "").trim()
  );

  setCell_(
    row,
    map,
    "material",
    String(payload.material || "").trim()
  );

  setCell_(
    row,
    map,
    "warna",
    String(payload.warna || "").trim()
  );

  setCell_(
    row,
    map,
    "notes",
    String(payload.notes || "").trim()
  );

  setCell_(row, map, "photo_url", photoUrl);
  setCell_(row, map, "treatment_count", 0);
  setCell_(row, map, "created_at", new Date());

  sheet.appendRow(row);
  SpreadsheetApp.flush();

  const lastRow = sheet.getLastRow();

  const saved = sheet.getRange(
    lastRow,
    1,
    1,
    sheet.getLastColumn()
  ).getValues()[0];

  if (
    String(cell_(saved, map, "shoe_id")) !== shoeId ||
    String(cell_(saved, map, "user_id")) !== userId ||
    String(cell_(saved, map, "model")) !== model ||
    (
      photoUrl &&
      String(cell_(saved, map, "photo_url")) !== photoUrl
    )
  ) {
    throw new Error(
      "Pemeriksaan ulang sepatu gagal. Data belum terverifikasi."
    );
  }

  return {
    success: true,
    shoe_id: shoeId,
    photo_url: displayDriveUrl_(photoUrl, "w800"),
    message: "Sepatu berhasil disimpan."
  };
}

/* =========================
   DASHBOARD / TREATMENTS
========================= */

function handleGetDashboard_(params) {
  let userId;

  try {
    userId = requireSession_(params);
  } catch (err) {
    return {
      success: false,
      message: safeError_(err)
    };
  }

  const userSheet = getSheet_(
    "Users",
    RL_HEADERS.Users
  );

  const userMap = headerMap_(userSheet);
  const userRows = userSheet.getDataRange().getValues();

  let user = null;

  for (let i = 1; i < userRows.length; i++) {
    if (
      String(cell_(userRows[i], userMap, "user_id")) === userId
    ) {
      user = publicUser_(userRows[i], userMap);
      break;
    }
  }

  if (!user) {
    return {
      success: false,
      message: "Data pengguna tidak ditemukan."
    };
  }

  const shoeSheet = getSheet_(
    "Shoes",
    RL_HEADERS.Shoes
  );

  const shoeMap = headerMap_(shoeSheet);
  const shoeRows = shoeSheet.getDataRange().getValues();

  const shoes = [];
  const treatmentCountByShoe = {};

  const treatmentSheet = getSpreadsheet_()
    .getSheetByName("Treatments");

  const treatments = [];

  if (
    treatmentSheet &&
    treatmentSheet.getLastRow() > 1
  ) {
    const tRows = treatmentSheet.getDataRange().getValues();

    const tHeaders = tRows[0].map(
      v => String(v || "").trim().toLowerCase()
    );

    const tMap = {};

    tHeaders.forEach((h, i) => {
      if (h) tMap[h] = i;
    });

    const idx = (name, fallback) =>
      tMap[name] !== undefined
        ? tMap[name]
        : fallback;

    for (let i = tRows.length - 1; i >= 1; i--) {
      const tUserId = String(
        tRows[i][idx("user_id", 1)] || ""
      ).trim();

      if (tUserId !== userId) continue;

      const shoeId = String(
        tRows[i][idx("shoe_id", 3)] || ""
      ).trim();

      treatments.push({
        treatment_id: String(
          tRows[i][idx("treatment_id", 0)] || ""
        ),
        user_id: tUserId,
        username: cleanUsername_(
          tRows[i][idx("username", 2)] || ""
        ),
        shoe_id: shoeId,
        shoe_name: String(
          tRows[i][idx("shoe_name", 4)] || ""
        ),
        service: String(
          tRows[i][idx("service", 5)] || ""
        ),
        delivery: String(
          tRows[i][idx("delivery", 6)] || ""
        ),
        date: formatDateValue_(
          tRows[i][idx("date", 7)]
        ),
        recorded_at: formatDateValue_(
          tRows[i][idx("recorded_at", 8)]
        )
      });

      if (shoeId) {
        treatmentCountByShoe[shoeId] =
          (treatmentCountByShoe[shoeId] || 0) + 1;
      }
    }
  }

  for (let i = 1; i < shoeRows.length; i++) {
    if (
      String(cell_(shoeRows[i], shoeMap, "user_id")) !== userId
    ) continue;

    const shoeId = String(
      cell_(shoeRows[i], shoeMap, "shoe_id") || ""
    );

    const sheetCount = Number(
      cell_(shoeRows[i], shoeMap, "treatment_count") || 0
    );

    const count =
      treatmentCountByShoe[shoeId] !== undefined
        ? treatmentCountByShoe[shoeId]
        : sheetCount;

    shoes.push({
      shoe_id: shoeId,
      user_id: userId,
      username: cleanUsername_(
        cell_(shoeRows[i], shoeMap, "username")
      ),
      model: String(
        cell_(shoeRows[i], shoeMap, "model") || ""
      ),
      jenis: String(
        cell_(shoeRows[i], shoeMap, "jenis") || ""
      ),
      material: String(
        cell_(shoeRows[i], shoeMap, "material") || ""
      ),
      warna: String(
        cell_(shoeRows[i], shoeMap, "warna") || ""
      ),
      notes: String(
        cell_(shoeRows[i], shoeMap, "notes") || ""
      ),
      photo_url: displayDriveUrl_(
        cell_(shoeRows[i], shoeMap, "photo_url"),
        "w800"
      ),
      treatment_count: count
    });
  }

  shoes.reverse();

  return {
    success: true,
    user: user,
    shoes: shoes,
    treatments: treatments,
    totalSepatu: shoes.length,
    totalTreatment:
      treatments.length ||
      shoes.reduce(
        (sum, s) => sum + Number(s.treatment_count || 0),
        0
      )
  };
}

/* =========================
   OWNER DASHBOARD DATA
========================= */

function handleGetOwnerDashboard_(params) {
  let owner;

  try {
    owner = requireRole_(params, ["owner"]);
  } catch (err) {
    return {
      success: false,
      message: safeError_(err)
    };
  }

  // Hanya akun pemilik utama yang boleh membuka data Owner.
  const ownerEmail = String(owner.user.email || "").toLowerCase();

  if (ownerEmail !== "djulfirafif@gmail.com") {
    return {
      success: false,
      message: "Akses khusus Owner Remove Laboratory."
    };
  }

  const userSheet = getSheet_("Users", RL_HEADERS.Users);
  const userMap = headerMap_(userSheet);
  const userRows = userSheet.getDataRange().getValues();

  const users = [];

  for (let i = 1; i < userRows.length; i++) {
    const userId = String(cell_(userRows[i], userMap, "user_id") || "");
    if (!userId) continue;

    users.push({
      user_id: userId,
      name: String(cell_(userRows[i], userMap, "name") || ""),
      email: String(cell_(userRows[i], userMap, "email") || ""),
      role: String(cell_(userRows[i], userMap, "role") || "customer").toLowerCase(),
      account_status: String(cell_(userRows[i], userMap, "account_status") || "active").toLowerCase()
    });
  }

  const orderData = readOrders_();
  const orders = orderData.orders;

  const countStatus = status =>
    orders.filter(o => o.status === status).length;

  return {
    success: true,
    owner: {
      name: owner.user.name,
      email: ownerEmail,
      role: "owner"
    },
    summary: {
      totalUsers: users.length,
      totalCustomers: users.filter(u => u.role === "customer").length,
      totalBootblacks: users.filter(u => u.role === "bootblack").length,
      totalManagers: users.filter(u => u.role === "manager").length,
      totalOrders: orders.length,
      pending: countStatus("PENDING"),
      waitingCustomer: countStatus("WAITING_CUSTOMER"),
      approved: countStatus("APPROVED"),
      inProgress: countStatus("IN_PROGRESS"),
      ready: countStatus("READY"),
      completed: countStatus("COMPLETED"),
      rejected: countStatus("REJECTED")
    },
    team: users.filter(u =>
      ["owner", "manager", "bootblack"].includes(u.role)
    ),
    recentOrders: orders.slice(-10).reverse().map(o => ({
      order_id: o.order_id,
      customer_name: o.customer_name,
      shoe_model: o.shoe_model,
      service: o.service,
      price: o.price,
      status: o.status,
      created_at: o.created_at
    }))
  };
}

/* =========================
   ROLE / ORDER MANAGEMENT
========================= */

function findUserById_(userId) {
  const sheet = getSheet_("Users", RL_HEADERS.Users);
  const map = headerMap_(sheet);
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(cell_(rows[i], map, "user_id")) === String(userId)) {
      return { sheet: sheet, map: map, row: rows[i], rowNumber: i + 1, user: publicUser_(rows[i], map) };
    }
  }
  return null;
}

function requireRole_(payload, allowedRoles) {
  const userId = requireSession_(payload);
  const found = findUserById_(userId);
  if (!found) throw new Error("Akun tidak ditemukan.");

  // Normalisasi untuk menjaga kompatibilitas akun lama yang nilai role/status
  // di Google Sheets mungkin memiliki spasi di awal/akhir.
  const role = String(found.user.role || "customer").trim().toLowerCase();
  const accountStatus = String(found.user.account_status || "active").trim().toLowerCase();
  const normalizedAllowedRoles = (allowedRoles || [])
    .map(roleName => String(roleName || "").trim().toLowerCase());

  if (accountStatus !== "active") {
    throw new Error("Akun sedang dinonaktifkan. Hubungi Remove Laboratory.");
  }

  if (normalizedAllowedRoles.indexOf(role) === -1) {
    throw new Error("Akses ditolak. Role akun (" + (role || "kosong") + ") tidak memiliki izin.");
  }

  found.user.role = role;
  found.user.account_status = accountStatus;
  return found;
}

function buildOrderLogRow_(sheet, orderId, actor, action, oldStatus, newStatus, notes) {
  const map = headerMap_(sheet);
  const row = new Array(sheet.getLastColumn()).fill("");
  setCell_(row, map, "log_id", "LOG-" + Utilities.getUuid().slice(0, 10).toUpperCase());
  setCell_(row, map, "order_id", orderId);
  setCell_(row, map, "actor_id", actor.user_id || "system");
  setCell_(row, map, "actor_name", actor.name || "System");
  setCell_(row, map, "action", action);
  setCell_(row, map, "old_status", oldStatus || "");
  setCell_(row, map, "new_status", newStatus || "");
  setCell_(row, map, "notes", notes || "");
  setCell_(row, map, "created_at", new Date());
  return row;
}

function appendOrderLogsBatch_(rows) {
  if (!rows || !rows.length) return;
  const sheet = getSheet_("OrderLogs", RL_HEADERS.OrderLogs);
  sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, rows[0].length).setValues(rows);
}

function appendOrderLog_(orderId, actor, action, oldStatus, newStatus, notes) {
  const sheet = getSheet_("OrderLogs", RL_HEADERS.OrderLogs);
  appendOrderLogsBatch_([buildOrderLogRow_(sheet, orderId, actor, action, oldStatus, newStatus, notes)]);
}

function readOrders_() {
  const sheet = getSheet_("Orders", RL_HEADERS.Orders);
  const map = headerMap_(sheet);
  const rows = sheet.getDataRange().getValues();
  const out = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    if (!cell_(r, map, "order_id")) continue;
    out.push({
      order_id: String(cell_(r, map, "order_id")), order_group_id: String(cell_(r, map, "order_group_id")),
      user_id: String(cell_(r, map, "user_id")), shoe_id: String(cell_(r, map, "shoe_id")), username: String(cell_(r, map, "username")),
      customer_name: String(cell_(r, map, "customer_name")), phone: String(cell_(r, map, "phone")),
      city: String(cell_(r, map, "city")), delivery_method: String(cell_(r, map, "delivery_method") || ""),
      delivery_option: String(cell_(r, map, "delivery_option") || cell_(r, map, "delivery_method") || ""),
      delivery_fee: Number(cell_(r, map, "delivery_fee") || 0),
      estimated_treatment_total: Number(cell_(r, map, "estimated_treatment_total") || 0),
      estimated_total: Number(cell_(r, map, "estimated_total") || 0), shoe_model: String(cell_(r, map, "shoe_model")),
      shoe_jenis: String(cell_(r, map, "shoe_jenis")), shoe_material: String(cell_(r, map, "shoe_material")),
      shoe_warna: String(cell_(r, map, "shoe_warna")), shoe_photo_url: displayDriveUrl_(cell_(r, map, "shoe_photo_url"), "w800"),
      customer_notes: String(cell_(r, map, "customer_notes")), service: String(cell_(r, map, "service")),
      addons: String(cell_(r, map, "addons")), price: Number(cell_(r, map, "price") || 0),
      cashier_id: String(cell_(r, map, "cashier_id")), cashier_name: String(cell_(r, map, "cashier_name")),
      cashier_notes: String(cell_(r, map, "cashier_notes")), status: String(cell_(r, map, "status")),
      payment_method: String(cell_(r, map, "payment_method")), payment_status: String(cell_(r, map, "payment_status")),
      created_at: formatDateValue_(cell_(r, map, "created_at")), offered_at: formatDateValue_(cell_(r, map, "offered_at")),
      responded_at: formatDateValue_(cell_(r, map, "responded_at")), approved_at: formatDateValue_(cell_(r, map, "approved_at")),
      updated_at: formatDateValue_(cell_(r, map, "updated_at")),
      washing_by: String(cell_(r, map, "washing_by") || ""),
      washing_name: String(cell_(r, map, "washing_name") || ""),
      started_at: formatDateTimeValue_(cell_(r, map, "started_at")),
      started_today: isTodayValue_(cell_(r, map, "started_at")),
      handed_over_by: String(cell_(r, map, "handed_over_by") || ""),
      handed_over_name: String(cell_(r, map, "handed_over_name") || ""),
      handed_over_at: formatDateTimeValue_(cell_(r, map, "handed_over_at")),
      payment_received_by: String(cell_(r, map, "payment_received_by") || ""),
      payment_received_name: String(cell_(r, map, "payment_received_name") || ""),
      payment_received_at: formatDateTimeValue_(cell_(r, map, "payment_received_at")),
      _row: i + 1
    });
  }
  return { sheet: sheet, map: map, orders: out };
}

function handleCreateOrder_(payload) {
  let customer;
  try {
    customer = requireRole_(payload, ["customer", "owner"]);
  } catch (e) {
    return { success: false, message: safeError_(e) };
  }

  // delivery_option adalah pilihan baru; delivery_method tetap kompatibel dengan frontend lama.
  const requestedOption = String(payload.delivery_option || payload.delivery_method || "").trim().toUpperCase();
  const deliveryOption = ["ANTAR", "PICKUP", "PICKUP_DELIVERY"].includes(requestedOption) ? requestedOption : "";
  if (!deliveryOption) return { success: false, message: "Pilih Antar Sendiri, Pickup, atau Pickup & Delivery." };
  const expectedDeliveryFee = deliveryOption === "PICKUP" ? 10000 : (deliveryOption === "PICKUP_DELIVERY" ? 20000 : 0);
  const deliveryFee = Number(payload.delivery_fee == null ? expectedDeliveryFee : payload.delivery_fee);
  if (!Number.isFinite(deliveryFee) || deliveryFee !== expectedDeliveryFee) return { success: false, message: "Biaya pengiriman tidak valid. Muat ulang halaman dan coba lagi." };
  const estimatedTreatmentTotal = Number(payload.estimated_treatment_total || 0);
  if (!Number.isFinite(estimatedTreatmentTotal) || estimatedTreatmentTotal < 0) return { success: false, message: "Estimasi perawatan tidak valid." };

  // Kompatibel dengan format lama shoe_id, sekaligus menerima shoe_ids untuk banyak sepatu.
  let shoeIds = [];
  if (Array.isArray(payload.shoe_ids)) {
    shoeIds = payload.shoe_ids.map(v => String(v || "").trim()).filter(Boolean);
  } else if (payload.shoe_id) {
    shoeIds = [String(payload.shoe_id).trim()];
  }

  shoeIds = shoeIds.filter((id, index) => shoeIds.indexOf(id) === index);

  if (!shoeIds.length) {
    return { success: false, message: "Pilih minimal satu sepatu dari katalog." };
  }
  if (shoeIds.length > 20) {
    return { success: false, message: "Maksimal 20 sepatu dalam satu pengajuan." };
  }

  const shoes = getSheet_("Shoes", RL_HEADERS.Shoes);
  const sm = headerMap_(shoes);
  const shoeRows = shoes.getDataRange().getValues();
  const shoeById = {};

  for (let i = 1; i < shoeRows.length; i++) {
    const id = String(cell_(shoeRows[i], sm, "shoe_id") || "").trim();
    const ownerId = String(cell_(shoeRows[i], sm, "user_id") || "").trim();
    if (id && ownerId === customer.user.user_id) shoeById[id] = shoeRows[i];
  }

  // Validasi seluruh sepatu dahulu agar tidak tercipta transaksi parsial.
  const selectedShoes = [];
  for (let i = 0; i < shoeIds.length; i++) {
    const shoe = shoeById[shoeIds[i]];
    if (!shoe) {
      return {
        success: false,
        message: "Salah satu sepatu tidak ditemukan di katalog akun kamu. Muat ulang katalog dan coba lagi."
      };
    }
    selectedShoes.push(shoe);
  }

  const sheet = getSheet_("Orders", RL_HEADERS.Orders);
  const map = headerMap_(sheet);
  const groupId = "TRX-" + Utilities.getUuid().slice(0, 8).toUpperCase();
  const now = new Date();
  const createdOrderIds = [];
  const rows = [];

  selectedShoes.forEach((shoe, index) => {
    const row = new Array(sheet.getLastColumn()).fill("");
    const shoeId = shoeIds[index];
    const orderId = "ORD-" + Utilities.getUuid().slice(0, 8).toUpperCase();

    const fields = {
      order_id: orderId,
      order_group_id: groupId,
      user_id: customer.user.user_id,
      shoe_id: shoeId,
      username: customer.user.username,
      customer_name: customer.user.name,
      phone: customer.user.phone,
      city: customer.user.city,
      delivery_method: deliveryOption === "PICKUP_DELIVERY" ? "PICKUP" : deliveryOption,
      delivery_option: deliveryOption,
      delivery_fee: index === 0 ? deliveryFee : 0,
      estimated_treatment_total: index === 0 ? estimatedTreatmentTotal : 0,
      estimated_total: index === 0 ? estimatedTreatmentTotal + deliveryFee : 0,
      shoe_model: cell_(shoe, sm, "model"),
      shoe_jenis: cell_(shoe, sm, "jenis"),
      shoe_material: cell_(shoe, sm, "material"),
      shoe_warna: cell_(shoe, sm, "warna"),
      shoe_photo_url: cell_(shoe, sm, "photo_url"),
      customer_notes: String(payload.notes || cell_(shoe, sm, "notes") || ""),
      service: "",
      addons: "",
      price: 0,
      cashier_id: "",
      cashier_name: "",
      cashier_notes: "",
      status: "PENDING",
      payment_method: "",
      payment_status: "UNPAID",
      created_at: now,
      updated_at: now
    };

    Object.keys(fields).forEach(k => setCell_(row, map, k, fields[k]));
    rows.push(row);
    createdOrderIds.push(orderId);
  });

  const firstRow = sheet.getLastRow() + 1;
  sheet.getRange(firstRow, 1, rows.length, sheet.getLastColumn()).setValues(rows);
  SpreadsheetApp.flush();

  const orderLogSheet = getSheet_("OrderLogs", RL_HEADERS.OrderLogs);
  const orderLogRows = createdOrderIds.map(orderId =>
    buildOrderLogRow_(orderLogSheet, orderId, customer.user, "ORDER_CREATED", "", "PENDING",
      "Pengajuan multi-sepatu " + groupId));
  appendOrderLogsBatch_(orderLogRows);

  return {
    success: true,
    order_group_id: groupId,
    order_ids: createdOrderIds,
    total_shoes: createdOrderIds.length,
    status: "PENDING",
    message: createdOrderIds.length + " sepatu berhasil dikirim dalam satu pengajuan."
  };
}

function handleGetMyOrders_(params) {
  let customer;
  try { customer = requireRole_(params, ["customer", "owner"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }
  const data = readOrders_();
  return { success: true, orders: data.orders.filter(o => o.user_id === customer.user.user_id).reverse() };
}

function handleGetCashierDashboard_(params) {
  let staff;
  try { staff = requireRole_(params, ["bootblack"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }

  const data = readOrders_();
  const orders = data.orders.slice().reverse();
  const todayKey = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
  const mine = orders.filter(o => o.washing_by === staff.user.user_id);
  const myStartedToday = mine.filter(o => o.started_today).length;

  return {
    success: true,
    user: staff.user,
    orders: orders,
    summary: {
      pending: orders.filter(o => ["PENDING", "WAITING_CUSTOMER"].includes(o.status)).length,
      approved: orders.filter(o => o.status === "APPROVED").length,
      inProgress: orders.filter(o => o.status === "IN_PROGRESS").length,
      ready: orders.filter(o => o.status === "READY").length,
      today: orders.filter(o => String(o.created_at).slice(0, 10) === todayKey).length,
      myInProgressShoes: mine.filter(o => o.status === "IN_PROGRESS").length,
      myStartedToday: myStartedToday,
      myCompletedToday: mine.filter(o => o.status === "COMPLETED" && String(o.updated_at).slice(0, 10) === todayKey).length,
      myTotalHandled: mine.length
    }
  };
}

function handleGetManagerDashboard_(params) {
  let manager;
  try { manager = requireRole_(params, ["manager", "owner"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }

  const orders = readOrders_().orders.slice().reverse();
  const todayKey = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
  const groups = {};
  orders.forEach(o => {
    const id = o.order_group_id || o.order_id;
    if (!groups[id]) groups[id] = { id: id, items: [], total: 0, customer_name: o.customer_name || "", phone: o.phone || "" };
    groups[id].items.push(o);
    groups[id].total += Number(o.price || 0);
  });

  return {
    success: true,
    user: manager.user,
    orders: orders,
    summary: {
      pending: orders.filter(o => ["PENDING", "WAITING_CUSTOMER"].includes(o.status)).length,
      unassigned: orders.filter(o => o.status === "APPROVED" && !o.washing_by).length,
      inProgress: orders.filter(o => o.status === "IN_PROGRESS").length,
      ready: orders.filter(o => o.status === "READY").length,
      completedToday: orders.filter(o => o.status === "COMPLETED" && String(o.updated_at).slice(0, 10) === todayKey).length,
      unpaid: orders.filter(o => o.payment_status !== "PAID" && o.status !== "REJECTED").length,
      transactionCount: Object.keys(groups).length
    }
  };
}

function findOrderRow_(orderId) {
  const data = readOrders_();
  const order = data.orders.find(o => o.order_id === String(orderId));
  if (!order) return null;
  return { sheet: data.sheet, map: data.map, order: order, row: data.sheet.getRange(order._row, 1, 1, data.sheet.getLastColumn()).getValues()[0], rowNumber: order._row };
}

function handleOfferOrder_(payload) {
  let cashier;
  try { cashier = requireRole_(payload, ["manager", "owner"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }
  const found = findOrderRow_(payload.order_id);
  if (!found) return { success: false, message: "Order tidak ditemukan." };
  const previousStatus = found.order.status;
  // Pesanan baru (PENDING) dan pesanan lama (WAITING_CUSTOMER) sama-sama
  // dikonfirmasi langsung oleh kasir setelah layanan dan harga ditentukan.
  if (!["PENDING", "WAITING_CUSTOMER"].includes(previousStatus)) {
    return { success: false, message: "Order ini sudah diproses atau bukan antrean konfirmasi kasir." };
  }
  const service = String(payload.service || "").trim();
  const price = Number(payload.price);
  if (!service || !Number.isFinite(price) || price < 0) return { success: false, message: "Pilih layanan dan masukkan harga yang valid." };
  const addons = String(payload.addons || "").trim();
  const notes = String(payload.cashier_notes || "").trim();
  setCell_(found.row, found.map, "service", service);
  setCell_(found.row, found.map, "addons", addons);
  setCell_(found.row, found.map, "price", price);
  setCell_(found.row, found.map, "cashier_id", cashier.user.user_id);
  setCell_(found.row, found.map, "cashier_name", cashier.user.name);
  setCell_(found.row, found.map, "cashier_notes", notes);
  // Konfirmasi langsung oleh kasir: tidak ada tahap menunggu persetujuan pelanggan.
  setCell_(found.row, found.map, "status", "APPROVED");
  setCell_(found.row, found.map, "offered_at", new Date());
  setCell_(found.row, found.map, "approved_at", new Date());
  setCell_(found.row, found.map, "updated_at", new Date());
  found.sheet.getRange(found.rowNumber, 1, 1, found.row.length).setValues([found.row]);
  appendOrderLog_(found.order.order_id, cashier.user, "CASHIER_CONFIRMED", previousStatus, "APPROVED", service + " / Rp" + price);
  return { success: true, status: "APPROVED", message: "Pesanan dikonfirmasi kasir dan masuk antrean pengerjaan." };
}


function ownerPinHash_(pin, salt) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(salt) + ":" + String(pin),
    Utilities.Charset.UTF_8
  );
  return bytes.map(b => (b < 0 ? b + 256 : b).toString(16).padStart(2, "0")).join("");
}

function verifyOwnerPin_(pin) {
  const cache = CacheService.getScriptCache();
  const lockKey = "rl_owner_pin_lock";
  if (cache.get(lockKey)) return { ok: false, message: "PIN Owner terkunci sementara. Coba lagi 15 menit." };
  const props = PropertiesService.getScriptProperties();
  const salt = props.getProperty("RL_OWNER_PIN_SALT");
  const stored = props.getProperty("RL_OWNER_PIN_HASH");
  if (!salt || !stored) return { ok: false, message: "PIN Owner belum dibuat. Owner harus mengatur PIN terlebih dahulu." };
  const attemptKey = "rl_owner_pin_attempts";
  const attempts = Number(cache.get(attemptKey) || 0);
  if (ownerPinHash_(pin, salt) !== stored) {
    const next = attempts + 1;
    if (next >= 5) {
      cache.put(lockKey, "1", 900);
      cache.remove(attemptKey);
      return { ok: false, message: "PIN salah 5 kali. Akses koreksi harga dikunci 15 menit." };
    }
    cache.put(attemptKey, String(next), 900);
    return { ok: false, message: "PIN Owner salah. Sisa percobaan: " + (5 - next) + "." };
  }
  cache.remove(attemptKey);
  return { ok: true };
}

function handleSetOwnerPin_(payload) {
  let owner;
  try { owner = requireRole_(payload, ["owner"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }
  if (String(owner.user.email || "").toLowerCase() !== "djulfirafif@gmail.com") {
    return { success: false, message: "Hanya Owner utama yang dapat mengatur PIN." };
  }
  const nextPin = String(payload.new_pin || "").trim();
  if (!/^\d{6}$/.test(nextPin)) return { success: false, message: "PIN harus terdiri dari 6 angka." };
  const props = PropertiesService.getScriptProperties();
  const oldHash = props.getProperty("RL_OWNER_PIN_HASH");
  if (oldHash) {
    const check = verifyOwnerPin_(payload.old_pin || "");
    if (!check.ok) return { success: false, message: check.message };
  }
  const salt = Utilities.getUuid() + Utilities.getUuid();
  props.setProperty("RL_OWNER_PIN_SALT", salt);
  props.setProperty("RL_OWNER_PIN_HASH", ownerPinHash_(nextPin, salt));
  CacheService.getScriptCache().remove("rl_owner_pin_lock");
  CacheService.getScriptCache().remove("rl_owner_pin_attempts");
  return { success: true, message: oldHash ? "PIN Owner berhasil diperbarui." : "PIN Owner berhasil dibuat." };
}

/**
 * Reset PIN Owner ketika PIN lama terlupa.
 * Keamanan ditentukan di server: token sesi aktif, role owner,
 * status akun aktif, dan email Owner utama yang tersimpan di database.
 * Tidak menerima klaim role/email sebagai bukti dari browser.
 */
function handleResetOwnerPin_(payload) {
  let owner;
  try {
    owner = requireRole_(payload, ["owner"]);
  } catch (e) {
    return { success: false, message: safeError_(e) };
  }

  const verifiedEmail = String(owner.user.email || "").trim().toLowerCase();
  if (verifiedEmail !== "djulfirafif@gmail.com") {
    return { success: false, message: "Reset PIN hanya tersedia untuk Owner utama." };
  }

  const nextPin = String(payload.new_pin || "").trim();
  const confirmPin = String(payload.confirm_pin || "").trim();
  if (!/^\d{6}$/.test(nextPin)) {
    return { success: false, message: "PIN baru harus terdiri dari tepat 6 angka." };
  }
  if (nextPin !== confirmPin) {
    return { success: false, message: "Konfirmasi PIN tidak sama." };
  }

  const props = PropertiesService.getScriptProperties();
  const salt = Utilities.getUuid() + Utilities.getUuid();
  props.setProperty("RL_OWNER_PIN_SALT", salt);
  props.setProperty("RL_OWNER_PIN_HASH", ownerPinHash_(nextPin, salt));

  const cache = CacheService.getScriptCache();
  cache.remove("rl_owner_pin_lock");
  cache.remove("rl_owner_pin_attempts");

  return {
    success: true,
    message: "PIN Owner berhasil direset. Gunakan PIN baru untuk koreksi harga."
  };
}

function defaultServicePrice_(service) {
  const prices = {
    "Deep Clean": 45000,
    "Fast Clean": 45000,
    "Deep Clean Express": 60000,
    "Reglue": 20000,
    "Recolor": 65000
  };
  return prices[String(service || "").trim()] || null;
}

function handleConfirmOrderGroup_(payload) {
  let cashier;
  try { cashier = requireRole_(payload, ["bootblack", "manager", "owner"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }

  const groupId = String(payload.order_group_id || "").trim();
  const items = Array.isArray(payload.items) ? payload.items : [];
  const paymentMethod = String(payload.payment_method || "").trim().toUpperCase();
  if (!["CASH", "QRIS", "UNPAID"].includes(paymentMethod)) return { success: false, message: "Pilih Tunai, QRIS, atau Belum Bayar saat mengonfirmasi transaksi." };
  if (!groupId || !items.length) return { success: false, message: "Transaksi atau daftar sepatu tidak valid." };
  if (items.length > 20) return { success: false, message: "Maksimal 20 sepatu dalam satu transaksi." };

  // Harga pada tahap konfirmasi awal boleh ditentukan petugas tanpa PIN Owner.
  // PIN Owner hanya dipakai untuk koreksi setelah transaksi berstatus READY.

  const data = readOrders_();
  const groupOrders = data.orders.filter(o => o.order_group_id === groupId);
  if (!groupOrders.length) return { success: false, message: "Transaksi tidak ditemukan." };
  const deliveryFee = groupOrders.reduce((sum, o) => sum + Number(o.delivery_fee || 0), 0);
  const updates = [];
  const seen = {};
  for (const item of items) {
    const id = String(item.order_id || "").trim();
    if (!id || seen[id]) return { success: false, message: "Data sepatu duplikat atau tidak valid." };
    seen[id] = true;
    const order = data.orders.find(o => o.order_id === id && o.order_group_id === groupId);
    if (!order || !["PENDING", "WAITING_CUSTOMER"].includes(order.status)) {
      return { success: false, message: "Ada sepatu yang bukan lagi menunggu konfirmasi kasir. Muat ulang transaksi." };
    }
    const service = String(item.service || "").trim();
    const price = Number(item.price);
    if (!service || defaultServicePrice_(service) === null || !Number.isFinite(price) || price < 0) {
      return { success: false, message: "Pilih layanan yang tersedia dan masukkan harga setiap sepatu dengan benar." };
    }
    const row = data.sheet.getRange(order._row, 1, 1, data.sheet.getLastColumn()).getValues()[0];
    setCell_(row, data.map, "service", service);
    setCell_(row, data.map, "addons", String(item.addons || "").trim());
    const allocatedDeliveryFee = updates.length === 0 ? deliveryFee : 0;
    setCell_(row, data.map, "price", price + allocatedDeliveryFee);
    const cashierNote = String(item.cashier_notes || "").trim();
    setCell_(row, data.map, "cashier_notes", allocatedDeliveryFee
      ? (cashierNote ? cashierNote + " | " : "") + "Biaya pengiriman Rp" + allocatedDeliveryFee + " (sekali per transaksi)."
      : cashierNote);
    setCell_(row, data.map, "cashier_id", cashier.user.user_id);
    setCell_(row, data.map, "cashier_name", cashier.user.name || "");
    setCell_(row, data.map, "status", "APPROVED");
    setCell_(row, data.map, "payment_method", paymentMethod === "UNPAID" ? "" : paymentMethod);
    setCell_(row, data.map, "payment_status", paymentMethod === "UNPAID" ? "UNPAID" : "PAID");
    setCell_(row, data.map, "payment_received_by", paymentMethod === "UNPAID" ? "" : cashier.user.user_id);
    setCell_(row, data.map, "payment_received_name", paymentMethod === "UNPAID" ? "" : (cashier.user.name || ""));
    setCell_(row, data.map, "payment_received_at", paymentMethod === "UNPAID" ? "" : new Date());
    setCell_(row, data.map, "offered_at", new Date());
    setCell_(row, data.map, "approved_at", new Date());
    setCell_(row, data.map, "updated_at", new Date());
    updates.push({ rowNumber: order._row, row: row, order: order, service: service, price: price + (updates.length === 0 ? deliveryFee : 0) });
  }

  // Semua item diperiksa dan divalidasi sebelum ada perubahan di spreadsheet.
  const firstRow = Math.min.apply(null, updates.map(u => u.rowNumber));
  const lastRow = Math.max.apply(null, updates.map(u => u.rowNumber));
  const block = data.sheet.getRange(firstRow, 1, lastRow - firstRow + 1, data.sheet.getLastColumn()).getValues();
  updates.forEach(u => { block[u.rowNumber - firstRow] = u.row; });
  data.sheet.getRange(firstRow, 1, block.length, data.sheet.getLastColumn()).setValues(block);
  SpreadsheetApp.flush();

  const paymentLabel = paymentMethod === "UNPAID" ? "BELUM BAYAR" : paymentMethod;
  const logSheet = getSheet_("OrderLogs", RL_HEADERS.OrderLogs);
  const logRows = updates.map(u => buildOrderLogRow_(logSheet, u.order.order_id, cashier.user,
    paymentMethod === "UNPAID" ? "BOOTBLACK_CONFIRMED_UNPAID" : "BOOTBLACK_CONFIRMED_AND_PAID",
    u.order.status, "APPROVED", u.service + " / Rp" + u.price + " / " + paymentLabel));
  appendOrderLogsBatch_(logRows);
  const total = updates.reduce((sum, u) => sum + u.price, 0);
  return { success: true, status: "APPROVED", confirmed_count: updates.length, payment_method: paymentMethod,
    payment_status: paymentMethod === "UNPAID" ? "UNPAID" : "PAID", delivery_fee: deliveryFee, total: total,
    message: updates.length + " sepatu berhasil dikonfirmasi. " +
      (deliveryFee ? "Termasuk biaya pengiriman Rp" + deliveryFee + ". " : "") +
      (paymentMethod === "UNPAID" ? "Status pembayaran: BELUM BAYAR." : "Pembayaran " + paymentMethod + " tercatat lunas.") };
}

function handleCreateWalkInOrder_(payload) {
  let cashier;
  try { cashier = requireRole_(payload, ["bootblack", "manager", "owner"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }

  const customerName = String(payload.customer_name || "").trim();
  const phone = String(payload.phone || "").trim();
  const city = String(payload.city || "Mataram").trim();
  const paymentMethod = String(payload.payment_method || "").trim().toUpperCase();
  const items = Array.isArray(payload.items) ? payload.items : [];
  if (!["CASH", "QRIS", "UNPAID"].includes(paymentMethod)) return { success: false, message: "Pilih Tunai, QRIS, atau Belum Bayar sebelum menyimpan transaksi Walk-in." };
  if (!customerName || !phone) return { success: false, message: "Nama pelanggan dan nomor WhatsApp wajib diisi." };
  if (!items.length || items.length > 20) return { success: false, message: "Masukkan minimal satu dan maksimal 20 sepatu." };

  const sheet = getSheet_("Orders", RL_HEADERS.Orders);
  const map = headerMap_(sheet);
  const groupId = "TRX-" + Utilities.getUuid().slice(0, 8).toUpperCase();
  const now = new Date();
  const rows = [];
  const createdIds = [];

  for (const item of items) {
    const model = String(item.shoe_model || "").trim();
    const service = String(item.service || "").trim();
    const price = Number(item.price);
    if (!model || !service || !Number.isFinite(price) || price < 0) {
      return { success: false, message: "Nama/model sepatu, layanan, dan harga wajib valid untuk setiap item." };
    }
    const orderId = "ORD-" + Utilities.getUuid().slice(0, 8).toUpperCase();
    const row = new Array(sheet.getLastColumn()).fill("");
    const fields = {
      order_id: orderId, order_group_id: groupId,
      user_id: "", shoe_id: "", username: "WALK_IN",
      customer_name: customerName, phone: phone, city: city,
      shoe_model: model, shoe_jenis: String(item.shoe_jenis || "Sneakers"),
      shoe_material: String(item.shoe_material || "Tidak diketahui"),
      shoe_warna: String(item.shoe_warna || ""),
      shoe_photo_url: saveImageToDrive_(item.shoe_photo_data || "", RL_CONFIG.SHOES_FOLDER_ID, "WALKIN_SHOE"),
      customer_notes: String(item.customer_notes || ""), service: service,
      addons: String(item.addons || ""), price: price,
      cashier_id: cashier.user.user_id,
      cashier_name: cashier.user.name || "",
      cashier_notes: String(item.cashier_notes || ""),
      status: "APPROVED",
      payment_method: paymentMethod === "UNPAID" ? "" : paymentMethod, payment_status: paymentMethod === "UNPAID" ? "UNPAID" : "PAID", payment_received_by: paymentMethod === "UNPAID" ? "" : cashier.user.user_id, payment_received_name: paymentMethod === "UNPAID" ? "" : (cashier.user.name || ""), payment_received_at: paymentMethod === "UNPAID" ? "" : now, created_at: now,
      offered_at: "", responded_at: "", approved_at: "", updated_at: now
    };
    Object.keys(fields).forEach(k => setCell_(row, map, k, fields[k]));
    rows.push(row);
    createdIds.push(orderId);
  }

  const firstRow = sheet.getLastRow() + 1;
  sheet.getRange(firstRow, 1, rows.length, sheet.getLastColumn()).setValues(rows);
  SpreadsheetApp.flush();
  const walkInStatus = "APPROVED";
  createdIds.forEach(id => appendOrderLog_(
    id, cashier.user,
    paymentMethod === "UNPAID" ? "WALK_IN_CREATED_CONFIRMED_UNPAID" : "WALK_IN_CREATED_CONFIRMED_AND_PAID",
    "", walkInStatus, "Pelanggan non-member / " + groupId + " / " + (paymentMethod === "UNPAID" ? "BELUM BAYAR" : paymentMethod)
  ));
  return {
    success: true, order_group_id: groupId, order_ids: createdIds,
    total_shoes: createdIds.length, status: walkInStatus,
    message: "Transaksi Walk-in berhasil dibuat dan dikonfirmasi. " + (paymentMethod === "UNPAID" ? "Status pembayaran: BELUM BAYAR." : "Pembayaran " + paymentMethod + " tercatat lunas.")
  };
}

function handleRejectOrder_(payload) {
  let staff;
  try { staff = requireRole_(payload, ["manager", "owner"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }
  const found = findOrderRow_(payload.order_id);
  if (!found) return { success: false, message: "Order tidak ditemukan." };
  if (!["PENDING", "WAITING_CUSTOMER"].includes(found.order.status)) {
    return { success: false, message: "Hanya pesanan yang menunggu konfirmasi yang bisa ditolak." };
  }
  const note = String(payload.cashier_notes || "").trim();
  setCell_(found.row, found.map, "status", "REJECTED");
  setCell_(found.row, found.map, "cashier_id", staff.user.user_id);
  setCell_(found.row, found.map, "cashier_name", staff.user.name);
  setCell_(found.row, found.map, "cashier_notes", note);
  setCell_(found.row, found.map, "updated_at", new Date());
  found.sheet.getRange(found.rowNumber, 1, 1, found.row.length).setValues([found.row]);
  appendOrderLog_(found.order.order_id, staff.user, "ORDER_REJECTED", "PENDING", "REJECTED", note);
  return { success: true, message: "Order ditolak." };
}

function handleRespondOrderOffer_(payload) {
  let customer;
  try { customer = requireRole_(payload, ["customer", "owner"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }
  const found = findOrderRow_(payload.order_id);
  if (!found || found.order.user_id !== customer.user.user_id) return { success: false, message: "Order tidak ditemukan." };
  if (found.order.status !== "WAITING_CUSTOMER") return { success: false, message: "Order tidak sedang menunggu konfirmasi." };
  const accepted = payload.accept === true || String(payload.accept) === "true";
  const status = accepted ? "APPROVED" : "REJECTED";
  setCell_(found.row, found.map, "status", status);
  setCell_(found.row, found.map, "responded_at", new Date());
  setCell_(found.row, found.map, "approved_at", accepted ? new Date() : "");
  setCell_(found.row, found.map, "updated_at", new Date());
  found.sheet.getRange(found.rowNumber, 1, 1, found.row.length).setValues([found.row]);
  appendOrderLog_(found.order.order_id, customer.user, accepted ? "OFFER_ACCEPTED" : "OFFER_REJECTED", "WAITING_CUSTOMER", status, "Respons pelanggan");
  return { success: true, status: status, message: accepted ? "Penawaran diterima. Order masuk antrean." : "Penawaran ditolak." };
}

function recordTreatmentForCompletedOrder_(order, staff, treatmentDate) {
  // Walk-in tanpa akun tidak memperoleh treatment/reward member.
  if (!order.user_id || !order.shoe_id) return { recorded: false, reason: "WALK_IN" };

  const headers = [
    "treatment_id", "user_id", "username", "shoe_id", "shoe_name",
    "service", "delivery", "date", "recorded_at",
    "order_id", "order_group_id", "cashier_id", "cashier_name"
  ];
  const sheet = getSheet_("Treatments", headers);
  const map = headerMap_(sheet);
  const rows = sheet.getDataRange().getValues();

  // Idempotensi: satu order hanya menghasilkan satu stempel treatment.
  for (let i = 1; i < rows.length; i++) {
    if (String(cell_(rows[i], map, "order_id") || "") === String(order.order_id)) {
      return { recorded: false, reason: "ALREADY_RECORDED" };
    }
  }

  const row = new Array(sheet.getLastColumn()).fill("");
  const now = treatmentDate instanceof Date && !isNaN(treatmentDate.getTime()) ? treatmentDate : new Date();
  setCell_(row, map, "treatment_id", "TRT-" + Utilities.getUuid().slice(0, 10).toUpperCase());
  setCell_(row, map, "user_id", order.user_id);
  setCell_(row, map, "username", order.username || "");
  setCell_(row, map, "shoe_id", order.shoe_id);
  setCell_(row, map, "shoe_name", order.shoe_model || "");
  setCell_(row, map, "service", order.service || "");
  setCell_(row, map, "delivery", "COMPLETED");
  setCell_(row, map, "date", now);
  setCell_(row, map, "recorded_at", now);
  setCell_(row, map, "order_id", order.order_id);
  setCell_(row, map, "order_group_id", order.order_group_id || "");
  setCell_(row, map, "cashier_id", staff.user.user_id);
  setCell_(row, map, "cashier_name", staff.user.name || "");
  sheet.appendRow(row);

  // Dashboard menghitung total treatment dari tabel Treatments.
  // Tidak perlu mengubah Shoes.treatment_count sehingga tidak ada risiko hitung ganda.
  return { recorded: true };
}

function backfillTreatmentsFromCompletedOrders() {
  const data = readOrders_();
  const headers = [
    "treatment_id", "user_id", "username", "shoe_id", "shoe_name",
    "service", "delivery", "date", "recorded_at",
    "order_id", "order_group_id", "cashier_id", "cashier_name"
  ];
  const sheet = getSheet_("Treatments", headers);
  const map = headerMap_(sheet);
  const existingRows = sheet.getDataRange().getValues();
  const existingIds = new Set();
  for (let i = 1; i < existingRows.length; i++) {
    const id = String(cell_(existingRows[i], map, "order_id") || "").trim();
    if (id) existingIds.add(id);
  }

  const rowsToAppend = [];
  let skippedWalkIn = 0, skippedExisting = 0;
  data.orders.forEach(order => {
    if (String(order.status || "").toUpperCase() !== "COMPLETED") return;
    if (!order.user_id || !order.shoe_id) { skippedWalkIn++; return; }
    if (existingIds.has(order.order_id)) { skippedExisting++; return; }

    const row = new Array(sheet.getLastColumn()).fill("");
    const parsedDate = order.updated_at ? new Date(order.updated_at) : new Date();
    const completedAt = !isNaN(parsedDate.getTime()) ? parsedDate : new Date();
    setCell_(row, map, "treatment_id", "TRT-" + Utilities.getUuid().slice(0, 10).toUpperCase());
    setCell_(row, map, "user_id", order.user_id);
    setCell_(row, map, "username", order.username || "");
    setCell_(row, map, "shoe_id", order.shoe_id);
    setCell_(row, map, "shoe_name", order.shoe_model || "");
    setCell_(row, map, "service", order.service || "");
    setCell_(row, map, "delivery", "COMPLETED");
    setCell_(row, map, "date", completedAt);
    setCell_(row, map, "recorded_at", new Date());
    setCell_(row, map, "order_id", order.order_id);
    setCell_(row, map, "order_group_id", order.order_group_id || "");
    // Riwayat lama tidak selalu menyimpan identitas petugas serah-terima.
    // Tandai sebagai migrasi sistem, bukan mengarang nama Bootblack.
    setCell_(row, map, "cashier_id", order.handed_over_by || order.cashier_id || "SYSTEM_BACKFILL");
    setCell_(row, map, "cashier_name", order.handed_over_name || order.cashier_name || "Migrasi Treatment Historis");
    rowsToAppend.push(row);
    existingIds.add(order.order_id);
  });

  if (rowsToAppend.length) {
    sheet.getRange(sheet.getLastRow() + 1, 1, rowsToAppend.length, rowsToAppend[0].length).setValues(rowsToAppend);
    SpreadsheetApp.flush();
  }
  return {
    success: true,
    added: rowsToAppend.length,
    alreadyRecorded: skippedExisting,
    walkInSkipped: skippedWalkIn,
    message: rowsToAppend.length + " treatment historis berhasil dibuat. " + skippedExisting + " sudah tercatat; " + skippedWalkIn + " walk-in dilewati."
  };
}

function handleAdjustConfirmedOrderPrice_(payload) {
  let staff;
  try { staff = requireRole_(payload, ["bootblack", "manager", "owner"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }

  const orderId = String(payload.order_id || "").trim();
  const nextPrice = Number(payload.price);
  const pin = String(payload.owner_pin || "").trim();
  if (!orderId) return { success: false, message: "ID sepatu tidak ditemukan." };
  if (!Number.isFinite(nextPrice) || nextPrice < 0) return { success: false, message: "Harga baru tidak valid." };

  const found = findOrderRow_(orderId);
  if (!found) return { success: false, message: "Sepatu tidak ditemukan." };
  if (String(found.order.status || "").toUpperCase() !== "READY") {
    return { success: false, message: "Koreksi harga hanya tersedia saat sepatu sudah siap diambil." };
  }

  const pinCheck = verifyOwnerPin_(pin);
  if (!pinCheck.ok) return { success: false, message: pinCheck.message };

  const oldPrice = Number(found.order.price || 0);
  if (oldPrice === nextPrice) {
    return { success: true, price: nextPrice, message: "Harga tidak berubah." };
  }

  setCell_(found.row, found.map, "price", nextPrice);
  setCell_(found.row, found.map, "updated_at", new Date());
  found.sheet.getRange(found.rowNumber, 1, 1, found.row.length).setValues([found.row]);
  SpreadsheetApp.flush();

  appendOrderLog_(orderId, staff.user, "PRICE_ADJUSTED_OWNER_PIN", "READY", "READY",
    "Koreksi harga dengan PIN Owner: Rp" + oldPrice + " → Rp" + nextPrice);

  return {
    success: true,
    order_id: orderId,
    old_price: oldPrice,
    price: nextPrice,
    message: "Koreksi harga berhasil disimpan dan tercatat di riwayat transaksi."
  };
}

function handleUpdateOrderStatus_(payload) {
  let staff;
  try { staff = requireRole_(payload, ["bootblack", "manager", "owner"]); }
  catch (err) { return { success: false, message: safeError_(err) }; }

  const found = findOrderRow_(payload.order_id);
  if (!found) return { success: false, message: "Order tidak ditemukan." };

  const next = String(payload.status || "").trim().toUpperCase();
  const current = found.order.status;
  const actorId = staff.user.user_id;
  const isManager = ["manager", "owner"].includes(staff.user.role);
  const assignedTo = String(found.order.washing_by || "");
  const allowed = { APPROVED: ["IN_PROGRESS"], IN_PROGRESS: ["READY"], READY: ["COMPLETED"] };
  if (!allowed[current] || allowed[current].indexOf(next) < 0) {
    return { success: false, message: "Perubahan status sepatu tidak diizinkan." };
  }

  // Pencucian tetap menjadi tanggung jawab Bootblack yang memulai pekerjaan.
  if (next === "IN_PROGRESS") {
    if (assignedTo && assignedTo !== actorId) {
      return { success: false, message: "Sepatu ini sudah ditugaskan kepada " + (found.order.washing_name || "Bootblack lain") + "." };
    }
    if (!assignedTo) {
      setCell_(found.row, found.map, "washing_by", actorId);
      setCell_(found.row, found.map, "washing_name", staff.user.name || "");
      setCell_(found.row, found.map, "started_at", new Date());
    }
  }

  if (next === "READY" && staff.user.role === "bootblack" && assignedTo !== actorId) {
    return { success: false, message: "Bootblack hanya dapat menandai siap sepatu yang menjadi tanggung jawabnya." };
  }

  // Serah terima boleh dilakukan Bootblack mana pun yang sedang bertugas.
  // Pembayaran hanya dicatat jika transaksi memang belum PAID.
  let paymentReceived = false;
  if (next === "COMPLETED") {
    const alreadyPaid = String(found.order.payment_status || "").toUpperCase() === "PAID";
    if (!alreadyPaid) {
      const method = String(payload.payment_method || "").trim().toUpperCase();
      if (!["CASH", "QRIS"].includes(method)) {
        return { success: false, message: "Transaksi belum lunas. Pilih metode pembayaran CASH atau QRIS." };
      }
      setCell_(found.row, found.map, "payment_method", method);
      setCell_(found.row, found.map, "payment_status", "PAID");
      setCell_(found.row, found.map, "payment_received_by", actorId);
      setCell_(found.row, found.map, "payment_received_name", staff.user.name || "");
      setCell_(found.row, found.map, "payment_received_at", new Date());
      paymentReceived = true;
    }
    setCell_(found.row, found.map, "handed_over_by", actorId);
    setCell_(found.row, found.map, "handed_over_name", staff.user.name || "");
    setCell_(found.row, found.map, "handed_over_at", new Date());
  }

  setCell_(found.row, found.map, "status", next);
  setCell_(found.row, found.map, "updated_at", new Date());
  found.sheet.getRange(found.rowNumber, 1, 1, found.row.length).setValues([found.row]);
  SpreadsheetApp.flush();

  if (next === "COMPLETED") recordTreatmentForCompletedOrder_(found.order, staff);
  appendOrderLog_(found.order.order_id, staff.user,
    next === "COMPLETED" ? "SHOE_HANDED_OVER" : "SHOE_STATUS_UPDATED",
    current, next,
    next === "IN_PROGRESS" ? "Mulai dicuci oleh " + (staff.user.name || actorId) :
      next === "COMPLETED" ? (paymentReceived ? "Diserahkan dan pembayaran diterima: " + String(payload.payment_method).toUpperCase() : "Diserahkan; pembayaran sudah tercatat lunas") : String(payload.notes || ""));

  return {
    success: true,
    status: next,
    washing_by: found.order.washing_by || (next === "IN_PROGRESS" ? actorId : ""),
    handed_over_by: next === "COMPLETED" ? actorId : "",
    payment_received_by: paymentReceived ? actorId : found.order.payment_received_by || "",
    message: next === "IN_PROGRESS" ? "Sepatu berhasil ditandai mulai dicuci." :
      next === "READY" ? "Sepatu berhasil ditandai siap diambil." :
      paymentReceived ? "Pembayaran berhasil dicatat dan sepatu diserahkan." :
      "Sepatu berhasil diserahkan. Pembayaran sebelumnya tetap tercatat lunas."
  };
}

/**
 * Update satu transaksi (beberapa sepatu) menjadi siap/terserahkan.
 * Petugas serah terima tidak harus Bootblack yang mencuci.
 * Pembayaran hanya dicatat untuk baris yang belum PAID.
 */
function handleUpdateOrderGroupStatus_(payload) {
  let staff;
  try { staff = requireRole_(payload, ["bootblack", "manager", "owner"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }

  const groupId = String(payload.order_group_id || "").trim();
  const next = String(payload.status || "").trim().toUpperCase();
  if (!groupId) return { success: false, message: "ID transaksi tidak ditemukan." };

  const data = readOrders_();
  const group = data.orders.filter(o => o.order_group_id === groupId || (!o.order_group_id && o.order_id === groupId));
  if (!group.length) return { success: false, message: "Transaksi tidak ditemukan." };

  // Setiap Bootblack menandai READY hanya untuk sepatu yang ia kerjakan
  // melalui updateOrderStatus. Tombol grup hanya mengirim satu notifikasi
  // setelah SEMUA sepatu dalam transaksi sudah READY.
  if (next === "READY") {
    const notReady = group.filter(o => String(o.status || "").toUpperCase() !== "READY");
    if (notReady.length) {
      const names = notReady.map(o => (o.shoe_model || "Sepatu") + " (" + (o.washing_name || "belum selesai") + ")").join(", ");
      return {
        success: false,
        message: "Belum bisa mengirim pemberitahuan. " + notReady.length + " sepatu masih belum siap: " + names + ". Masing-masing Bootblack harus menandai sepatu yang dikerjakannya selesai terlebih dahulu."
      };
    }

    const logSheet = getSheet_("OrderLogs", RL_HEADERS.OrderLogs);
    const logMap = headerMap_(logSheet);
    const logRows = logSheet.getLastRow() > 1
      ? logSheet.getRange(2, 1, logSheet.getLastRow() - 1, logSheet.getLastColumn()).getValues()
      : [];
    const alreadySent = logRows.some(row =>
      String(cell_(row, logMap, "action") || "") === "GROUP_READY_NOTIFICATION_SENT" &&
      String(cell_(row, logMap, "notes") || "").indexOf("Transaksi " + groupId) !== -1
    );

    if (alreadySent) {
      return {
        success: false,
        already_notified: true,
        message: "Pemberitahuan transaksi ini sudah pernah dikirim. Tidak perlu mengirim WhatsApp dua kali."
      };
    }

    appendOrderLog_(
      group[0].order_id,
      staff.user,
      "GROUP_READY_NOTIFICATION_SENT",
      "READY",
      "READY",
      "Transaksi " + groupId + " — seluruh " + group.length + " sepatu siap diambil; notifikasi dikonfirmasi oleh " + (staff.user.name || staff.user.user_id)
    );

    return {
      success: true,
      order_group_id: groupId,
      status: "READY",
      updated_count: group.length,
      notification_confirmed_by: staff.user.user_id,
      total: group.reduce((sum, o) => sum + Number(o.price || 0), 0),
      message: "Seluruh " + group.length + " sepatu sudah siap. Notifikasi transaksi berhasil disetujui untuk dikirim ke pelanggan."
    };
  }

  if (next !== "COMPLETED") {
    return { success: false, message: "Perubahan status transaksi tidak diizinkan." };
  }

  const expected = "READY";
  const invalid = group.filter(o => String(o.status || "").toUpperCase() !== expected);
  if (invalid.length) {
    return { success: false, message: "Belum semua sepatu berstatus siap diambil. Selesaikan seluruh sepatu terlebih dahulu." };
  }

  const unpaid = group.filter(o => String(o.payment_status || "").toUpperCase() !== "PAID");
  const method = String(payload.payment_method || "").trim().toUpperCase();
  if (next === "COMPLETED" && unpaid.length && !["CASH", "QRIS"].includes(method)) {
    return { success: false, message: "Transaksi belum lunas. Pilih metode pembayaran CASH atau QRIS." };
  }

  const now = new Date();
  const updates = [];
  group.forEach(order => {
    const row = data.sheet.getRange(order._row, 1, 1, data.sheet.getLastColumn()).getValues()[0];
    setCell_(row, data.map, "status", next);
    setCell_(row, data.map, "updated_at", now);

    if (next === "COMPLETED") {
      // Identitas petugas serah terima selalu dicatat, terpisah dari pencuci.
      setCell_(row, data.map, "handed_over_by", staff.user.user_id);
      setCell_(row, data.map, "handed_over_name", staff.user.name || "");
      setCell_(row, data.map, "handed_over_at", now);

      if (String(order.payment_status || "").toUpperCase() !== "PAID") {
        setCell_(row, data.map, "payment_method", method);
        setCell_(row, data.map, "payment_status", "PAID");
        setCell_(row, data.map, "payment_received_by", staff.user.user_id);
        setCell_(row, data.map, "payment_received_name", staff.user.name || "");
        setCell_(row, data.map, "payment_received_at", now);
      }
    }
    updates.push({ order: order, row: row });
  });

  updates.forEach(u => data.sheet.getRange(u.order._row, 1, 1, u.row.length).setValues([u.row]));
  SpreadsheetApp.flush();

  updates.forEach(u => {
    if (next === "COMPLETED") recordTreatmentForCompletedOrder_(u.order, staff);
    appendOrderLog_(u.order.order_id, staff.user,
      next === "COMPLETED" ? "SHOE_HANDED_OVER" : "GROUP_STATUS_UPDATED",
      expected, next,
      next === "COMPLETED"
        ? (String(u.order.payment_status || "").toUpperCase() === "PAID" ? "Diserahkan; pembayaran sudah lunas sebelumnya" : "Diserahkan; pembayaran diterima " + method)
        : "Transaksi " + groupId);
  });

  return {
    success: true,
    order_group_id: groupId,
    status: next,
    updated_count: updates.length,
    payment_collected_count: unpaid.length,
    handed_over_by: staff.user.user_id,
    total: group.reduce((sum, o) => sum + Number(o.price || 0), 0),
    message: next === "COMPLETED"
      ? (unpaid.length ? "Pembayaran dicatat dan " : "") + group.length + " sepatu berhasil diserahkan."
      : group.length + " sepatu dalam satu transaksi berhasil diperbarui."
  };
}

function handleSetUserRole_(payload) {
  let owner;
  try { owner = requireRole_(payload, ["owner"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }

  const targetId = String(payload.target_user_id || "").trim();
  const role = String(payload.role || "").toLowerCase();
  if (["customer", "bootblack", "manager", "owner"].indexOf(role) < 0) {
    return { success: false, message: "Role tidak valid." };
  }

  const target = findUserById_(targetId);
  if (!target) return { success: false, message: "Akun target tidak ditemukan." };
  const targetEmail = String(target.user.email || "").trim().toLowerCase();
  const lockedRole = RL_ROLE_ACCOUNTS[targetEmail];
  if (lockedRole && role !== lockedRole) {
    return { success: false, message: "Role akun inti Remove Laboratory tidak dapat diubah dari menu ini." };
  }
  if (role === "owner" && targetEmail !== "djulfirafif@gmail.com") {
    return { success: false, message: "Role Owner hanya dapat diberikan kepada akun Owner utama." };
  }

  setCell_(target.row, target.map, "role", role);
  if (payload.account_status) {
    setCell_(target.row, target.map, "account_status", String(payload.account_status).toLowerCase() === "inactive" ? "inactive" : "active");
  }
  target.sheet.getRange(target.rowNumber, 1, 1, target.row.length).setValues([target.row]);
  appendOrderLog_("USER-" + targetId, owner.user, "ROLE_CHANGED", target.user.role, role, targetEmail);
  return { success: true, message: "Role akun berhasil diperbarui." };
}

// Jalankan manual satu kali dari Apps Script setelah memastikan ketiga akun
// inti sudah terdaftar di sheet Users. Pre-check dilakukan sebelum menulis
// agar tidak terjadi migrasi sebagian.
function bootstrapRemoveLabRoles() {
  const sheet = getSheet_("Users", RL_HEADERS.Users);
  const map = headerMap_(sheet);
  const rows = sheet.getDataRange().getValues();
  const rowByEmail = {};

  Object.keys(RL_ROLE_ACCOUNTS).forEach(email => {
    for (let i = 1; i < rows.length; i++) {
      const candidate = String(cell_(rows[i], map, "email") || "").trim().toLowerCase();
      if (candidate === email) {
        rowByEmail[email] = i;
        break;
      }
    }
  });

  const missing = Object.keys(RL_ROLE_ACCOUNTS).filter(email => rowByEmail[email] === undefined);
  if (missing.length) {
    throw new Error("Migrasi dibatalkan. Akun berikut belum ditemukan di Users: " + missing.join(", "));
  }

  const changed = [];
  Object.keys(RL_ROLE_ACCOUNTS).forEach(email => {
    const i = rowByEmail[email];
    const role = RL_ROLE_ACCOUNTS[email];
    const oldRole = String(cell_(rows[i], map, "role") || "customer").toLowerCase();
    setCell_(rows[i], map, "role", role);
    setCell_(rows[i], map, "account_status", "active");
    sheet.getRange(i + 1, 1, 1, rows[i].length).setValues([rows[i]]);
    changed.push({ email: email, old_role: oldRole, role: role, user_id: String(cell_(rows[i], map, "user_id")) });
  });
  SpreadsheetApp.flush();
  return { success: true, message: "Role inti Remove Laboratory berhasil diselaraskan.", accounts: changed };
}

// Alias kompatibilitas untuk pemanggilan lama. Fungsi ini sekarang
// menjalankan migrasi tiga role baru, bukan bootstrap admin lama.
function bootstrapRemoveAdmin() {
  return bootstrapRemoveLabRoles();
}

function formatDateValue_(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(
      value,
      Session.getScriptTimeZone(),
      "yyyy-MM-dd"
    );
  }

  return String(value || "");
}

function formatDateTimeValue_(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), "yyyy-MM-dd HH:mm");
  }
  return String(value || "");
}

function isTodayValue_(value) {
  if (!value) return false;
  let date = value instanceof Date ? value : new Date(value);
  if (isNaN(date.getTime())) return false;
  const today = Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd");
  return Utilities.formatDate(date, Session.getScriptTimeZone(), "yyyy-MM-dd") === today;
}

/* =========================
   GOOGLE DRIVE IMAGE UPLOAD
========================= */

function saveImageToDrive_(dataUrl, folderId, prefix) {
  const raw = String(dataUrl || "").trim();

  if (!raw) return "";

  // Jika sudah berupa URL, gunakan URL yang dikirim.
  if (/^https?:\/\//i.test(raw)) {
    return raw;
  }

  const match = raw.match(
    /^data:(image\/(?:jpeg|jpg|png|webp));base64,([a-zA-Z0-9+/=\s]+)$/i
  );

  if (!match) {
    throw new Error(
      "Format foto tidak valid. Gunakan JPG, PNG, atau WEBP."
    );
  }

  const mimeType =
    match[1].toLowerCase() === "image/jpg"
      ? "image/jpeg"
      : match[1].toLowerCase();

  const base64 = match[2].replace(/\s/g, "");
  const bytes = Utilities.base64Decode(base64);

  if (bytes.length > RL_CONFIG.MAX_IMAGE_BYTES) {
    throw new Error(
      "Ukuran foto terlalu besar. Maksimal 2 MB setelah kompresi."
    );
  }

  let folder;

  try {
    folder = DriveApp.getFolderById(folderId);
  } catch (err) {
    throw new Error(
      "Folder Google Drive tidak dapat diakses: " +
      safeError_(err)
    );
  }

  // Pastikan folder memiliki akses publik.
  let folderAccess;

  try {
    folderAccess = folder.getSharingAccess();
  } catch (err) {
    throw new Error(
      "Tidak dapat memeriksa akses folder: " +
      safeError_(err)
    );
  }

  if (
    folderAccess !== DriveApp.Access.ANYONE_WITH_LINK
  ) {
    throw new Error(
      "Folder foto belum memiliki akses " +
      "Anyone with the link. Atur akses umum folder terlebih dahulu."
    );
  }

  const extension =
    mimeType === "image/png"
      ? "png"
      : mimeType === "image/webp"
        ? "webp"
        : "jpg";

  const filename =
    prefix + "_" +
    Utilities.formatDate(
      new Date(),
      Session.getScriptTimeZone(),
      "yyyyMMdd_HHmmss"
    ) +
    "_" +
    Utilities.getUuid().slice(0, 6) +
    "." +
    extension;

  const blob = Utilities.newBlob(
    bytes,
    mimeType,
    filename
  );

  let file;

  try {
    file = folder.createFile(blob);
  } catch (err) {
    throw new Error(
      "Gagal mengunggah foto ke Google Drive: " +
      safeError_(err)
    );
  }

  const fileId = file.getId();

  if (!fileId) {
    throw new Error(
      "Foto dibuat tetapi ID file tidak ditemukan."
    );
  }

  // Tidak memanggil setSharing() pada file.
  // Akses publik diharapkan diwariskan dari folder.
  return (
    "https://drive.google.com/thumbnail?id=" +
    fileId +
    "&sz=w800"
  );
}

function displayDriveUrl_(url, size) {
  const raw = String(url || "").trim();

  if (!raw) return "";

  const match = raw.match(
    /(?:drive\.google\.com\/(?:thumbnail\?id=|file\/d\/|open\?id=|uc\?id=)|lh3\.googleusercontent\.com\/d\/)([a-zA-Z0-9_-]+)/i
  );

  if (match && match[1]) {
    return (
      "https://drive.google.com/thumbnail?id=" +
      match[1] +
      "&sz=" +
      (size || "w800")
    );
  }

  return raw;
}

/* =========================
   OPTIONAL PUBLIC RECENT SHOES
========================= */

function handleGetRecentShoes_(params) {
  const limit = Math.min(
    12,
    Math.max(1, parseInt(params.limit || "8", 10))
  );

  const cache = CacheService.getScriptCache();
  const key = "rl_recent_shoes_v2_" + limit;

  const cached = cache.get(key);

  if (cached) {
    try {
      return JSON.parse(cached);
    } catch (_) {}
  }

  const ss = getSpreadsheet_();

  const sheet =
    ss.getSheetByName("SEPATU MASUK") ||
    ss.getSheetByName("Sepatu Masuk");

  if (!sheet || sheet.getLastRow() < 2) {
    return {
      success: true,
      items: []
    };
  }

  let folder;

  try {
    folder = DriveApp.getFolderById(
      "1VclZ75P_VUPgKr_SliSgc6M4ZgqvGukN"
    );
  } catch (err) {
    return {
      success: true,
      items: [],
      warning: "Folder galeri lama tidak dapat diakses."
    };
  }

  const fileMap = {};
  const files = folder.getFiles();

  while (files.hasNext()) {
    const file = files.next();

    if (!file.isTrashed()) {
      fileMap[file.getName()] = file;
    }
  }

  const values = sheet.getDataRange().getValues();
  const items = [];

  for (
    let i = values.length - 1;
    i >= 1 && items.length < limit;
    i--
  ) {
    const path = String(values[i][17] || "").trim();

    if (!path) continue;

    const file = fileMap[path.split("/").pop()];

    if (!file) continue;

    items.push({
      title: String(
        values[i][2] ||
        values[i][3] ||
        "Sepatu Remove"
      ).trim(),

      treatment: String(
        values[i][4] ||
        values[i][5] ||
        "Shoe Care"
      ).trim(),

      photo:
        "https://drive.google.com/thumbnail?id=" +
        file.getId() +
        "&sz=w800"
    });
  }

  const result = {
    success: true,
    items: items
  };

  cache.put(
    key,
    JSON.stringify(result),
    300
  );

  return result;
}

/* =========================
   WHATSAPP ADMIN
========================= */

function getWAAdmin() {
  return RL_CONFIG.WA_ADMIN;
}

/* =========================
   DRIVE ACCESS DIAGNOSTIC
========================= */

function testDriveAccessDetailed() {
  const result = {
    spreadsheet: null,
    profileFolder: null,
    shoesFolder: null,
    profileFolderAccess: null,
    shoesFolderAccess: null,
    createFile: null,
    fileAccess: null,
    cleanup: null
  };

  try {
    result.spreadsheet =
      "BERHASIL: " + getSpreadsheet_().getName();
  } catch (err) {
    result.spreadsheet =
      "GAGAL: " + safeError_(err);
  }

  let profileFolder = null;

  try {
    profileFolder = DriveApp.getFolderById(
      RL_CONFIG.PROFILE_FOLDER_ID
    );

    result.profileFolder =
      "BERHASIL: " + profileFolder.getName();

    const access = profileFolder.getSharingAccess();

    result.profileFolderAccess =
      access === DriveApp.Access.ANYONE_WITH_LINK
        ? "ANYONE_WITH_LINK"
        : String(access);

  } catch (err) {
    result.profileFolder =
      "GAGAL: " + safeError_(err);
  }

  try {
    const shoesFolder = DriveApp.getFolderById(
      RL_CONFIG.SHOES_FOLDER_ID
    );

    result.shoesFolder =
      "BERHASIL: " + shoesFolder.getName();

    const access = shoesFolder.getSharingAccess();

    result.shoesFolderAccess =
      access === DriveApp.Access.ANYONE_WITH_LINK
        ? "ANYONE_WITH_LINK"
        : String(access);

  } catch (err) {
    result.shoesFolder =
      "GAGAL: " + safeError_(err);
  }

  if (profileFolder) {
    let testFile = null;

    try {
      testFile = profileFolder.createFile(
        "remove-lab-drive-test.txt",
        "Tes akses Google Drive Remove Laboratory",
        MimeType.PLAIN_TEXT
      );

      result.createFile = "BERHASIL";

    } catch (err) {
      result.createFile =
        "GAGAL: " + safeError_(err);
    }

    if (testFile) {
      try {
        const access = testFile.getSharingAccess();

        result.fileAccess =
          access === DriveApp.Access.ANYONE_WITH_LINK
            ? "ANYONE_WITH_LINK"
            : String(access);

      } catch (err) {
        result.fileAccess =
          "GAGAL MEMERIKSA: " + safeError_(err);
      }

      try {
        testFile.setTrashed(true);
        result.cleanup = "File tes berhasil dihapus";

      } catch (err) {
        result.cleanup =
          "GAGAL menghapus file tes: " +
          safeError_(err);
      }

    } else {
      result.fileAccess =
        "TIDAK DIUJI karena createFile gagal";

      result.cleanup =
        "TIDAK DIUJI";
    }

  } else {
    result.createFile =
      "TIDAK DIUJI karena folder profil tidak dapat diakses";

    result.fileAccess = "TIDAK DIUJI";
    result.cleanup = "TIDAK DIUJI";
  }

  console.log(JSON.stringify(result, null, 2));

  return result;
}

/* =========================
   INITIAL SETUP
========================= */

function setupRemoveLab() {
  const users = getSheet_(
    "Users",
    RL_HEADERS.Users
  );

  const shoes = getSheet_(
    "Shoes",
    RL_HEADERS.Shoes
  );

  const orders = getSheet_("Orders", RL_HEADERS.Orders);
  const orderLogs = getSheet_("OrderLogs", RL_HEADERS.OrderLogs);

  const profileFolder = DriveApp.getFolderById(
    RL_CONFIG.PROFILE_FOLDER_ID
  );

  const shoesFolder = DriveApp.getFolderById(
    RL_CONFIG.SHOES_FOLDER_ID
  );

  return {
    success: true,
    version: "2.3.0",
    spreadsheet: getSpreadsheet_().getName(),
    usersSheet: users.getName(),
    shoesSheet: shoes.getName(),
    ordersSheet: orders.getName(),
    orderLogsSheet: orderLogs.getName(),
    profileFolder: profileFolder.getName(),
    shoesFolder: shoesFolder.getName(),
    profileFolderAccess:
      String(profileFolder.getSharingAccess()),
    shoesFolderAccess:
      String(shoesFolder.getSharingAccess())
  };
}

/********************************************************
 * REMOVE LABORATORY
 * MIGRATION AUDIT V2
 *
 * READ ONLY — TIDAK MENGUBAH DATA
 * Mendeteksi header pada baris 1–10.
 ********************************************************/

function auditRemoveMigrationV2() {
  const ss = getSpreadsheet_();

  const result = {
    success: true,
    mode: "READ_ONLY",
    spreadsheet: ss.getName(),
    audited_at: new Date().toISOString(),
    sources: {},
    warnings: [],
    next_step: "Periksa hasil audit sebelum migrasi."
  };

  const shoesSheet =
    ss.getSheetByName("SEPATU MASUK") ||
    ss.getSheetByName("Sepatu Masuk");

  const expensesSheet =
    ss.getSheetByName("PENGELUARAN") ||
    ss.getSheetByName("Pengeluaran");

  if (shoesSheet) {
    result.sources["SEPATU MASUK"] =
      auditLegacyShoesV2_(shoesSheet);
  } else {
    result.warnings.push("Sheet SEPATU MASUK tidak ditemukan.");
  }

  if (expensesSheet) {
    result.sources["PENGELUARAN"] =
      auditLegacyExpensesV2_(expensesSheet);
  } else {
    result.warnings.push("Sheet PENGELUARAN tidak ditemukan.");
  }

  console.log(JSON.stringify(result, null, 2));
  return result;
}


/**
 * Normalisasi nama header.
 */
function auditNormalizeHeaderV2_(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}


/**
 * Mencari baris header otomatis.
 */
function auditFindHeaderV2_(sheet, keywords) {
  const maxRow = Math.min(sheet.getLastRow(), 10);
  const maxCol = sheet.getLastColumn();

  if (!maxRow || !maxCol) {
    throw new Error(
      "Sheet " + sheet.getName() + " kosong."
    );
  }

  const values = sheet.getRange(
    1, 1, maxRow, maxCol
  ).getDisplayValues();

  let best = {
    row: 0,
    score: 0,
    map: {}
  };

  for (let r = 0; r < values.length; r++) {
    const map = {};

    values[r].forEach((value, index) => {
      const key = auditNormalizeHeaderV2_(value);
      if (key) map[key] = index;
    });

    let score = 0;

    keywords.forEach(keyword => {
      if (map[keyword] !== undefined) score++;
    });

    if (score > best.score) {
      best = {
        row: r + 1,
        score: score,
        map: map
      };
    }
  }

  if (!best.row || best.score < 2) {
    throw new Error(
      "Header tidak berhasil dikenali pada sheet " +
      sheet.getName()
    );
  }

  return best;
}


/**
 * Membaca nilai berdasarkan beberapa nama header.
 */
function auditGetV2_(row, map, aliases) {
  for (let i = 0; i < aliases.length; i++) {
    const key = auditNormalizeHeaderV2_(aliases[i]);

    if (map[key] !== undefined) {
      return row[map[key]];
    }
  }

  return "";
}


/**
 * Konversi nominal menjadi angka.
 */
function auditAmountV2_(value) {
  if (typeof value === "number") {
    return isFinite(value) ? value : 0;
  }

  const text = String(value || "").trim();

  if (!text) return 0;

  const digits = text.replace(/[^0-9-]/g, "");

  return digits ? Number(digits) : 0;
}


/**
 * Membaca checkbox Tunai / QRIS.
 */
function auditCheckedV2_(value) {
  if (value === true) return true;

  const text = String(value || "")
    .trim()
    .toLowerCase();

  return [
    "true",
    "yes",
    "ya",
    "1",
    "checked",
    "✓"
  ].indexOf(text) !== -1;
}


/********************************************************
 * REMOVE LABORATORY
 * MIGRATION AUDIT V2
 *
 * READ ONLY — TIDAK MENGUBAH DATA
 * Mendeteksi header pada baris 1–10.
 ********************************************************/

function auditRemoveMigrationV2() {
  const ss = getSpreadsheet_();

  const result = {
    success: true,
    mode: "READ_ONLY",
    spreadsheet: ss.getName(),
    audited_at: new Date().toISOString(),
    sources: {},
    warnings: [],
    next_step: "Periksa hasil audit sebelum migrasi."
  };

  const shoesSheet =
    ss.getSheetByName("SEPATU MASUK") ||
    ss.getSheetByName("Sepatu Masuk");

  const expensesSheet =
    ss.getSheetByName("PENGELUARAN") ||
    ss.getSheetByName("Pengeluaran");

  if (shoesSheet) {
    result.sources["SEPATU MASUK"] =
      auditLegacyShoesV2_(shoesSheet);
  } else {
    result.warnings.push("Sheet SEPATU MASUK tidak ditemukan.");
  }

  if (expensesSheet) {
    result.sources["PENGELUARAN"] =
      auditLegacyExpensesV2_(expensesSheet);
  } else {
    result.warnings.push("Sheet PENGELUARAN tidak ditemukan.");
  }

  console.log(JSON.stringify(result, null, 2));
  return result;
}


/**
 * Normalisasi nama header.
 */
function auditNormalizeHeaderV2_(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}


/**
 * Mencari baris header otomatis.
 */
function auditFindHeaderV2_(sheet, keywords) {
  const maxRow = Math.min(sheet.getLastRow(), 10);
  const maxCol = sheet.getLastColumn();

  if (!maxRow || !maxCol) {
    throw new Error(
      "Sheet " + sheet.getName() + " kosong."
    );
  }

  const values = sheet.getRange(
    1, 1, maxRow, maxCol
  ).getDisplayValues();

  let best = {
    row: 0,
    score: 0,
    map: {}
  };

  for (let r = 0; r < values.length; r++) {
    const map = {};

    values[r].forEach((value, index) => {
      const key = auditNormalizeHeaderV2_(value);
      if (key) map[key] = index;
    });

    let score = 0;

    keywords.forEach(keyword => {
      if (map[keyword] !== undefined) score++;
    });

    if (score > best.score) {
      best = {
        row: r + 1,
        score: score,
        map: map
      };
    }
  }

  if (!best.row || best.score < 2) {
    throw new Error(
      "Header tidak berhasil dikenali pada sheet " +
      sheet.getName()
    );
  }

  return best;
}


/**
 * Membaca nilai berdasarkan beberapa nama header.
 */
function auditGetV2_(row, map, aliases) {
  for (let i = 0; i < aliases.length; i++) {
    const key = auditNormalizeHeaderV2_(aliases[i]);

    if (map[key] !== undefined) {
      return row[map[key]];
    }
  }

  return "";
}


/**
 * Konversi nominal menjadi angka.
 */
function auditAmountV2_(value) {
  if (typeof value === "number") {
    return isFinite(value) ? value : 0;
  }

  const text = String(value || "").trim();

  if (!text) return 0;

  const digits = text.replace(/[^0-9-]/g, "");

  return digits ? Number(digits) : 0;
}


/**
 * Membaca checkbox Tunai / QRIS.
 */
function auditCheckedV2_(value) {
  if (value === true) return true;

  const text = String(value || "")
    .trim()
    .toLowerCase();

  return [
    "true",
    "yes",
    "ya",
    "1",
    "checked",
    "✓"
  ].indexOf(text) !== -1;
}


/**
 * Audit SEPATU MASUK.
 */
function auditLegacyShoesV2_(sheet) {
  const header = auditFindHeaderV2_(
    sheet,
    [
      "idorder",
      "tanggalmasuk",
      "tanggalkeluar",
      "kasir",
      "nama",
      "ket",
      "nohp",
      "treatment",
      "totalpembayaran",
      "tunai",
      "qris",
      "tanggalpembayaran"
    ]
  );

  const values = sheet.getDataRange().getValues();
  const display = sheet.getDataRange().getDisplayValues();

  const map = header.map;
  const start = header.row;

  const report = {
    exists: true,
    header_row: start,
    first_data_row: start + 1,
    total_nonempty_rows: 0,
    rows_with_order_id: 0,
    unique_order_ids: 0,
    duplicate_order_ids: [],
    missing_order_id: [],
    paid_rows: 0,
    unpaid_or_unconfirmed_rows: 0,
    tunai_rows: 0,
    qris_rows: 0,
    paid_rows_with_payment_date: 0,
    paid_rows_with_valid_amount: 0,
    total_paid_amount_detected: 0,
    detected_columns: {},
    note:
      "Pembayaran dianggap terkonfirmasi jika checkbox Tunai atau QRIS aktif."
  };

  const ids = {};

  const aliases = {
    id: ["ID ORDER"],
    masuk: ["TANGGAL MASUK"],
    keluar: ["TANGGAL KELUAR"],
    nama: ["NAMA"],
    total: ["TOTAL PEMBAYARAN"],
    tunai: ["TUNAI"],
    qris: ["QRIS"],
    paymentDate: ["TANGGAL PEMBAYARAN"]
  };

  Object.keys(aliases).forEach(key => {
    const normalized = aliases[key].map(
      auditNormalizeHeaderV2_
    );

    report.detected_columns[key] =
      normalized.find(k => map[k] !== undefined) || null;
  });

  for (let i = start; i < values.length; i++) {
    const row = values[i];
    const shown = display[i];

    const id = String(
      auditGetV2_(shown, map, aliases.id) || ""
    ).trim();

    const name = String(
      auditGetV2_(shown, map, aliases.nama) || ""
    ).trim();

    const masuk = auditGetV2_(
      shown, map, aliases.masuk
    );

    const keluar = auditGetV2_(
      shown, map, aliases.keluar
    );

    const total = auditAmountV2_(
      auditGetV2_(row, map, aliases.total)
    );

    const tunai = auditCheckedV2_(
      auditGetV2_(row, map, aliases.tunai)
    );

    const qris = auditCheckedV2_(
      auditGetV2_(row, map, aliases.qris)
    );

    const paymentDate = auditGetV2_(
      shown, map, aliases.paymentDate
    );

    const hasContent =
      id || name || masuk || keluar || total > 0;

    if (!hasContent) continue;

    report.total_nonempty_rows++;

    if (!id) {
      if (report.missing_order_id.length < 50) {
        report.missing_order_id.push(i + 1);
      }
      continue;
    }

    report.rows_with_order_id++;

    if (ids[id]) {
      if (report.duplicate_order_ids.length < 50) {
        report.duplicate_order_ids.push({
          order_id: id,
          row: i + 1
        });
      }
    } else {
      ids[id] = true;
    }

    if (tunai) report.tunai_rows++;
    if (qris) report.qris_rows++;

    if (tunai || qris) {
      report.paid_rows++;

      if (paymentDate) {
        report.paid_rows_with_payment_date++;
      }

      if (total > 0) {
        report.paid_rows_with_valid_amount++;
        report.total_paid_amount_detected += total;
      }
    } else {
      report.unpaid_or_unconfirmed_rows++;
    }
  }

  report.unique_order_ids = Object.keys(ids).length;

  return report;
}


/**
 * Audit PENGELUARAN.
 */
function auditLegacyExpensesV2_(sheet) {
  const header = auditFindHeaderV2_(
    sheet,
    [
      "tanggal",
      "idorder",
      "barangygdibeli",
      "jml",
      "kas",
      "tunai",
      "buktipembayaran"
    ]
  );

  const values = sheet.getDataRange().getValues();
  const display = sheet.getDataRange().getDisplayValues();

  const map = header.map;
  const start = header.row;

  const report = {
    exists: true,
    header_row: start,
    first_data_row: start + 1,
    total_nonempty_rows: 0,
    rows_with_cash_amount: 0,
    total_cash_expense_detected: 0,
    rows_with_kas_value_informational_only: 0,
    total_kas_value_informational_only: 0,
    missing_date: [],
    detected_columns: {},
    note:
      "Kolom TUNAI dihitung sebagai pengeluaran. " +
      "Kolom KAS hanya informasi saldo/kumpulan kas, " +
      "bukan nominal pengeluaran."
  };

  const aliases = {
    date: ["TANGGAL"],
    orderId: ["ID ORDER"],
    description: ["BARANG YG DIBELI"],
    quantity: ["JML"],
    kas: ["KAS"],
    tunai: ["TUNAI"],
    receipt: ["BUKTI PEMBAYARAN"]
  };

  Object.keys(aliases).forEach(key => {
    const normalized = aliases[key].map(
      auditNormalizeHeaderV2_
    );

    report.detected_columns[key] =
      normalized.find(k => map[k] !== undefined) || null;
  });

  for (let i = start; i < values.length; i++) {
    const row = values[i];
    const shown = display[i];

    const date = auditGetV2_(
      shown, map, aliases.date
    );

    const orderId = auditGetV2_(
      shown, map, aliases.orderId
    );

    const description = auditGetV2_(
      shown, map, aliases.description
    );

    const quantity = auditGetV2_(
      shown, map, aliases.quantity
    );

    const kas = auditAmountV2_(
      auditGetV2_(row, map, aliases.kas)
    );

    const tunai = auditAmountV2_(
      auditGetV2_(row, map, aliases.tunai)
    );

    const receipt = auditGetV2_(
      shown, map, aliases.receipt
    );

    const hasContent =
      date || orderId || description ||
      quantity || kas > 0 || tunai > 0 || receipt;

    if (!hasContent) continue;

    report.total_nonempty_rows++;

    if (!date && report.missing_date.length < 50) {
      report.missing_date.push(i + 1);
    }

    if (tunai > 0) {
      report.rows_with_cash_amount++;
      report.total_cash_expense_detected += tunai;
    }

    if (kas > 0) {
      report.rows_with_kas_value_informational_only++;
      report.total_kas_value_informational_only += kas;
    }
  }

  return report;
}

/********************************************************
 * REMOVE LABORATORY — MIGRATION AUDIT V3
 * Memperbaiki deteksi header dan checkbox pembayaran.
 * READ ONLY — TIDAK MEMINDAHKAN ATAU MENGUBAH DATA.
 ********************************************************/

function auditNormalizeV3_(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

function auditFindHeaderV3_(sheet) {
  const maxRow = Math.min(sheet.getLastRow(), 10);
  const maxCol = sheet.getLastColumn();

  const required = [
    "idorder",
    "tanggalmasuk",
    "totalpembayaran",
    "tunai",
    "qris",
    "tanggalpembayaran"
  ];

  let best = null;

  for (let r = 1; r <= maxRow; r++) {
    const headers = sheet.getRange(
      r, 1, 1, maxCol
    ).getDisplayValues()[0];

    const map = {};

    headers.forEach((value, index) => {
      const key = auditNormalizeV3_(value);
      if (key) map[key] = index;
    });

    const score = required.filter(
      key => map[key] !== undefined
    ).length;

    if (!best || score > best.score) {
      best = {
        row: r,
        score: score,
        map: map
      };
    }
  }

  if (!best || best.score < 4) {
    throw new Error(
      "Header SEPATU MASUK tidak dikenali. " +
      "Skor deteksi: " + (best ? best.score : 0)
    );
  }

  return best;
}

function auditCheckedV3_(value) {
  if (value === true) return true;

  const text = String(value || "")
    .trim()
    .toLowerCase();

  return [
    "true",
    "yes",
    "ya",
    "1",
    "checked",
    "✓",
    "☑"
  ].indexOf(text) !== -1;
}

function auditAmountV3_(value) {
  if (typeof value === "number") {
    return isFinite(value) ? value : 0;
  }

  const text = String(value || "").trim();
  if (!text) return 0;

  const digits = text.replace(/[^0-9-]/g, "");
  return digits ? Number(digits) : 0;
}

function auditLegacyShoesV3_(sheet) {
  const header = auditFindHeaderV3_(sheet);
  const map = header.map;

  const range = sheet.getDataRange();
  const values = range.getValues();
  const display = range.getDisplayValues();

  const col = key => map[
    auditNormalizeV3_(key)
  ];

  const report = {
    exists: true,
    header_row: header.row,
    first_data_row: header.row + 1,
    detected_columns: {},
    total_nonempty_rows: 0,
    rows_with_order_id: 0,
    unique_order_ids: 0,
    duplicate_order_ids: [],
    missing_order_id: [],
    paid_rows: 0,
    unpaid_or_unconfirmed_rows: 0,
    tunai_rows: 0,
    qris_rows: 0,
    both_methods_rows: 0,
    paid_rows_with_payment_date: 0,
    paid_rows_without_payment_date: 0,
    paid_rows_with_valid_amount: 0,
    paid_rows_without_valid_amount: 0,
    total_paid_amount_detected: 0,
    warnings: []
  };

  [
    "ID ORDER",
    "TANGGAL MASUK",
    "TANGGAL KELUAR",
    "NAMA",
    "TOTAL PEMBAYARAN",
    "TUNAI",
    "QRIS",
    "TANGGAL PEMBAYARAN"
  ].forEach(name => {
    const index = col(name);
    report.detected_columns[
      auditNormalizeV3_(name)
    ] = index === undefined ? null : index + 1;
  });

  const requiredColumns = [
    "idorder",
    "totalpembayaran",
    "tunai",
    "qris"
  ];

  requiredColumns.forEach(key => {
    if (map[key] === undefined) {
      report.warnings.push(
        "Kolom " + key + " tidak ditemukan."
      );
    }
  });

  const ids = {};

  for (let i = header.row; i < values.length; i++) {
    const row = values[i];
    const shown = display[i];

    const get = (key, useDisplay) => {
      const index = col(key);
      if (index === undefined) return "";
      return useDisplay ? shown[index] : row[index];
    };

    const id = String(
      get("ID ORDER", true) || ""
    ).trim();

    const name = String(
      get("NAMA", true) || ""
    ).trim();

    const masuk = get("TANGGAL MASUK", true);
    const keluar = get("TANGGAL KELUAR", true);

    const amount = auditAmountV3_(
      get("TOTAL PEMBAYARAN", false)
    );

    const tunai = auditCheckedV3_(
      get("TUNAI", false)
    );

    const qris = auditCheckedV3_(
      get("QRIS", false)
    );

    const paymentDate = get(
      "TANGGAL PEMBAYARAN", true
    );

    const hasContent =
      id || name || masuk || keluar ||
      amount > 0 || tunai || qris;

    if (!hasContent) continue;

    report.total_nonempty_rows++;

    if (!id) {
      if (report.missing_order_id.length < 50) {
        report.missing_order_id.push(i + 1);
      }
      continue;
    }

    report.rows_with_order_id++;

    if (ids[id]) {
      if (report.duplicate_order_ids.length < 50) {
        report.duplicate_order_ids.push({
          order_id: id,
          row: i + 1
        });
      }
    } else {
      ids[id] = true;
    }

    if (tunai) report.tunai_rows++;
    if (qris) report.qris_rows++;

    if (tunai && qris) {
      report.both_methods_rows++;
    }

    if (tunai || qris) {
      report.paid_rows++;

      if (paymentDate) {
        report.paid_rows_with_payment_date++;
      } else {
        report.paid_rows_without_payment_date++;
      }

      if (amount > 0) {
        report.paid_rows_with_valid_amount++;
        report.total_paid_amount_detected += amount;
      } else {
        report.paid_rows_without_valid_amount++;
      }
    } else {
      report.unpaid_or_unconfirmed_rows++;
    }
  }

  report.unique_order_ids = Object.keys(ids).length;

  if (
    report.paid_rows === 0 &&
    report.detected_columns.tunai !== null &&
    report.detected_columns.qris !== null
  ) {
    report.warnings.push(
      "Kolom ditemukan, tetapi tidak ada checkbox pembayaran aktif. " +
      "Periksa nilai checkbox pada data sumber."
    );
  }

  return report;
}

function auditRemoveMigrationV3() {
  const ss = getSpreadsheet_();

  const result = {
    success: true,
    mode: "READ_ONLY",
    version: "V3",
    spreadsheet: ss.getName(),
    audited_at: new Date().toISOString(),
    sources: {},
    warnings: [],
    next_step: "Periksa hasil audit V3 sebelum migrasi."
  };

  const shoes = ss.getSheetByName("SEPATU MASUK");
  const expenses = ss.getSheetByName("PENGELUARAN");

  if (shoes) {
    result.sources["SEPATU MASUK"] =
      auditLegacyShoesV3_(shoes);
  } else {
    result.warnings.push(
      "Sheet SEPATU MASUK tidak ditemukan."
    );
  }

  if (expenses) {
    result.sources["PENGELUARAN"] =
      auditLegacyExpensesV2_(expenses);
  } else {
    result.warnings.push(
      "Sheet PENGELUARAN tidak ditemukan."
    );
  }

  console.log(JSON.stringify(result, null, 2));
  return result;
}

/********************************************************
 * REMOVE LABORATORY — MIGRATION AUDIT V4
 * Header SEPATU MASUK dikunci pada baris 2.
 * READ ONLY.
 ********************************************************/

function auditRemoveMigrationV4() {
  const ss = getSpreadsheet_();
  const sheet = ss.getSheetByName("SEPATU MASUK");

  if (!sheet) {
    throw new Error("Sheet SEPATU MASUK tidak ditemukan.");
  }

  const HEADER_ROW = 2;
  const FIRST_DATA_ROW = 3;
  const lastRow = sheet.getLastRow();

  const result = {
    success: true,
    version: "V4",
    mode: "READ_ONLY",
    spreadsheet: ss.getName(),
    header_row: HEADER_ROW,
    first_data_row: FIRST_DATA_ROW,
    detected_columns: {
      id_order: "A",
      tanggal_masuk: "B",
      tanggal_keluar: "C",
      nama: "E",
      total_pembayaran: "K",
      tunai: "L",
      qris: "M",
      tanggal_pembayaran: "N"
    },
    total_nonempty_rows: 0,
    rows_with_order_id: 0,
    unique_order_ids: 0,
    duplicate_order_ids: [],
    paid_rows: 0,
    unpaid_or_unconfirmed_rows: 0,
    tunai_rows: 0,
    qris_rows: 0,
    both_methods_rows: 0,
    paid_rows_with_payment_date: 0,
    paid_rows_without_payment_date: 0,
    paid_rows_with_valid_amount: 0,
    paid_rows_without_valid_amount: 0,
    total_paid_amount_detected: 0,
    sample_checkbox_values: [],
    warnings: []
  };

  if (lastRow < FIRST_DATA_ROW) {
    result.warnings.push("Belum ada data transaksi.");
    console.log(JSON.stringify(result, null, 2));
    return result;
  }

  const rowCount = lastRow - FIRST_DATA_ROW + 1;

  const values = sheet.getRange(
    FIRST_DATA_ROW, 1, rowCount, 14
  ).getValues();

  const display = sheet.getRange(
    FIRST_DATA_ROW, 1, rowCount, 14
  ).getDisplayValues();

  const ids = {};

  function checked(value) {
    if (value === true) return true;

    const v = String(value || "")
      .trim()
      .toLowerCase();

    return [
      "true", "yes", "ya", "1",
      "checked", "✓", "☑"
    ].includes(v);
  }

  function amount(value) {
    if (typeof value === "number") {
      return isFinite(value) ? value : 0;
    }

    const digits = String(value || "")
      .replace(/[^0-9-]/g, "");

    return digits ? Number(digits) : 0;
  }

  for (let i = 0; i < rowCount; i++) {
    const row = values[i];
    const shown = display[i];
    const sheetRow = FIRST_DATA_ROW + i;

    const id = String(shown[0] || "").trim();
    const name = String(shown[4] || "").trim();

    const hasContent = row.some(
      value => value !== "" && value !== null
    );

    if (!hasContent) continue;

    result.total_nonempty_rows++;

    if (!id) continue;

    result.rows_with_order_id++;

    if (ids[id]) {
      if (result.duplicate_order_ids.length < 50) {
        result.duplicate_order_ids.push({
          id_order: id,
          row: sheetRow
        });
      }
    } else {
      ids[id] = true;
    }

    const tunai = checked(row[11]);
    const qris = checked(row[12]);
    const nominal = amount(row[10]);
    const tanggalBayar = shown[13];

    if (i < 10) {
      result.sample_checkbox_values.push({
        row: sheetRow,
        nama: name,
        tunai_raw: row[11],
        qris_raw: row[12],
        nominal_raw: shown[10],
        tanggal_bayar: tanggalBayar
      });
    }

    if (tunai) result.tunai_rows++;
    if (qris) result.qris_rows++;

    if (tunai && qris) {
      result.both_methods_rows++;
    }

    if (tunai || qris) {
      result.paid_rows++;

      if (tanggalBayar) {
        result.paid_rows_with_payment_date++;
      } else {
        result.paid_rows_without_payment_date++;
      }

      if (nominal > 0) {
        result.paid_rows_with_valid_amount++;
        result.total_paid_amount_detected += nominal;
      } else {
        result.paid_rows_without_valid_amount++;
      }
    } else {
      result.unpaid_or_unconfirmed_rows++;
    }
  }

  result.unique_order_ids = Object.keys(ids).length;

  if (result.paid_rows === 0) {
    result.warnings.push(
      "Tidak ada checkbox pembayaran aktif. " +
      "Periksa sample_checkbox_values."
    );
  }

  if (result.duplicate_order_ids.length > 0) {
    result.warnings.push(
      "Ditemukan ID order duplikat."
    );
  }

  result.next_step =
    "Periksa jumlah order dan nominal pembayaran sebelum migrasi.";

  console.log(JSON.stringify(result, null, 2));
  return result;
}

function previewRemoveMigrationV1() {
  const SPREADSHEET_ID = "1OGK7gei7-hSYwgFpjdftp_8nvu2pHVxYp6yaiNttUXk";

  const ss = SpreadsheetApp.openById(SPREADSHEET_ID);
  const sepatuSheet = ss.getSheetByName("SEPATU MASUK");
  const pengeluaranSheet = ss.getSheetByName("PENGELUARAN");

  if (!sepatuSheet || !pengeluaranSheet) {
    throw new Error("Sheet SEPATU MASUK atau PENGELUARAN tidak ditemukan.");
  }

  function isChecked(value) {
    if (value === true) return true;
    const v = String(value == null ? "" : value).trim().toUpperCase();
    return ["TRUE", "YES", "YA", "Y", "1", "CHECKED"].includes(v);
  }

  function validDate(value) {
    if (value instanceof Date) {
      return !isNaN(value.getTime());
    }
    if (value === "" || value == null) return false;
    const d = new Date(value);
    return !isNaN(d.getTime());
  }

  function amount(value) {
    if (typeof value === "number") {
      return isFinite(value) ? value : 0;
    }

    if (value == null || value === "") return 0;

    let s = String(value).trim().replace(/[^\d,.-]/g, "");

    if (s.includes(".") && s.includes(",")) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else if (s.includes(",")) {
      s = s.replace(",", ".");
    }

    const n = Number(s);
    return isFinite(n) ? n : 0;
  }

  function isNonEmpty(row) {
    return row.some(v => v !== "" && v !== null);
  }

  const result = {
    success: true,
    version: "PREVIEW_V1",
    mode: "READ_ONLY",
    spreadsheet: ss.getName(),
    payments: {},
    expenses: {},
    target_sheets: {},
    warnings: [],
    sample_review_rows: {
      payments: [],
      expenses: []
    }
  };

  // =====================================================
  // 1. SIMULASI PEMBAYARAN DARI SEPATU MASUK
  // Header baris 2, data mulai baris 3
  // =====================================================

  const lastShoeRow = sepatuSheet.getLastRow();
  const shoeRows = lastShoeRow >= 3
    ? sepatuSheet.getRange(3, 1, lastShoeRow - 2, 14).getValues()
    : [];

  const ids = {};
  const payment = {
    source_rows: 0,
    rows_with_order_id: 0,
    paid_rows: 0,
    unpaid_rows: 0,
    cash_only_rows: 0,
    qris_only_rows: 0,
    both_methods_rows: 0,
    missing_order_id: 0,
    duplicate_order_id: 0,
    missing_payment_date: 0,
    invalid_amount: 0,
    eligible_rows: 0,
    review_rows: 0,
    eligible_amount: 0,
    total_paid_amount_detected: 0
  };

  shoeRows.forEach((row, index) => {
    if (!isNonEmpty(row)) return;

    const sheetRow = index + 3;
    const orderId = String(row[0] || "").trim();
    const paymentDate = row[13];
    const total = amount(row[10]);
    const cash = isChecked(row[11]);
    const qris = isChecked(row[12]);
    const paid = cash || qris;

    payment.source_rows++;

    if (orderId) {
      payment.rows_with_order_id++;
      ids[orderId] = (ids[orderId] || 0) + 1;
    } else {
      payment.missing_order_id++;
    }

    if (!paid) {
      payment.unpaid_rows++;
      return;
    }

    payment.paid_rows++;

    if (cash && qris) {
      payment.both_methods_rows++;
    } else if (cash) {
      payment.cash_only_rows++;
    } else if (qris) {
      payment.qris_only_rows++;
    }

    if (total > 0) {
      payment.total_paid_amount_detected += total;
    }

    const issues = [];

    if (!orderId) issues.push("ID_ORDER_KOSONG");
    if (!validDate(paymentDate)) {
      payment.missing_payment_date++;
      issues.push("TANGGAL_PEMBAYARAN_KOSONG_TIDAK_VALID");
    }
    if (total <= 0) {
      payment.invalid_amount++;
      issues.push("NOMINAL_TIDAK_VALID");
    }
    if (cash && qris) {
      issues.push("TUNAI_DAN_QRIS_SEKALIGUS");
    }

    if (issues.length > 0) {
      payment.review_rows++;

      if (result.sample_review_rows.payments.length < 20) {
        result.sample_review_rows.payments.push({
          row: sheetRow,
          order_id: orderId,
          amount: total,
          cash: cash,
          qris: qris,
          issues: issues
        });
      }
    } else {
      payment.eligible_rows++;
      payment.eligible_amount += total;
    }
  });

  Object.keys(ids).forEach(id => {
    if (ids[id] > 1) {
      payment.duplicate_order_id += ids[id];

      if (result.sample_review_rows.payments.length < 20) {
        result.sample_review_rows.payments.push({
          order_id: id,
          occurrences: ids[id],
          issues: ["ID_ORDER_DUPLIKAT"]
        });
      }
    }
  });

  // Keluarkan ID duplikat dari kandidat migrasi.
  // Semua baris dengan ID duplikat harus diperiksa.
  const duplicateIds = new Set(
    Object.keys(ids).filter(id => ids[id] > 1)
  );

  if (duplicateIds.size > 0) {
    const duplicatePaidRows = shoeRows.filter(row => {
      const id = String(row[0] || "").trim();
      return duplicateIds.has(id) &&
        (isChecked(row[11]) || isChecked(row[12]));
    }).length;

    payment.eligible_rows -= duplicatePaidRows;

    // Hitung ulang nominal kandidat yang benar-benar aman.
    payment.eligible_amount = 0;

    shoeRows.forEach(row => {
      const id = String(row[0] || "").trim();
      const cash = isChecked(row[11]);
      const qris = isChecked(row[12]);
      const total = amount(row[10]);

      if (
        id &&
        !duplicateIds.has(id) &&
        (cash || qris) &&
        !(cash && qris) &&
        validDate(row[13]) &&
        total > 0
      ) {
        payment.eligible_amount += total;
      }
    });

    payment.review_rows += duplicatePaidRows;
  }

  result.payments = payment;

  // =====================================================
  // 2. SIMULASI PENGELUARAN
  // Header baris 3, data mulai baris 4
  // Kolom E = KAS (informasi, bukan pengeluaran)
  // Kolom F = TUNAI (pengeluaran sebenarnya)
  // =====================================================

  const lastExpenseRow = pengeluaranSheet.getLastRow();
  const expenseRows = lastExpenseRow >= 4
    ? pengeluaranSheet.getRange(
        4, 1, lastExpenseRow - 3, 7
      ).getValues()
    : [];

  const expense = {
    source_rows: 0,
    rows_with_cash_expense: 0,
    rows_without_cash_amount: 0,
    missing_date: 0,
    missing_description: 0,
    eligible_rows: 0,
    review_rows: 0,
    total_cash_expense_detected: 0,
    eligible_amount: 0,
    kas_informational_total_ignored: 0
  };

  expenseRows.forEach((row, index) => {
    if (!isNonEmpty(row)) return;

    const sheetRow = index + 4;
    const date = row[0];
    const description = String(row[2] || "").trim();
    const quantity = amount(row[3]);
    const kas = amount(row[4]);
    const cashExpense = amount(row[5]);

    expense.source_rows++;

    // KAS hanya dicatat sebagai informasi.
    expense.kas_informational_total_ignored += kas;

    if (cashExpense <= 0) {
      expense.rows_without_cash_amount++;
      return;
    }

    expense.rows_with_cash_expense++;
    expense.total_cash_expense_detected += cashExpense;

    const issues = [];

    if (!validDate(date)) {
      expense.missing_date++;
      issues.push("TANGGAL_TIDAK_VALID");
    }

    if (!description) {
      expense.missing_description++;
      issues.push("DESKRIPSI_KOSONG");
    }

    if (issues.length > 0) {
      expense.review_rows++;

      if (result.sample_review_rows.expenses.length < 20) {
        result.sample_review_rows.expenses.push({
          row: sheetRow,
          description: description,
          quantity: quantity,
          cash_expense: cashExpense,
          issues: issues
        });
      }
    } else {
      expense.eligible_rows++;
      expense.eligible_amount += cashExpense;
    }
  });

  result.expenses = expense;

  // =====================================================
  // 3. PERIKSA KEBERADAAN SHEET TUJUAN
  // Hanya membaca, tidak membuat sheet.
  // =====================================================

  [
    "Payments",
    "Expenses",
    "CashLedger",
    "MigrationLog"
  ].forEach(name => {
    const sheet = ss.getSheetByName(name);

    result.target_sheets[name] = {
      exists: !!sheet,
      current_data_rows: sheet
        ? Math.max(0, sheet.getLastRow() - 1)
        : null
    };
  });

  // =====================================================
  // 4. RINGKASAN
  // =====================================================

  result.warnings.push(
    "Mode READ_ONLY: tidak ada data yang ditulis atau diubah."
  );

  result.warnings.push(
    "Kolom KAS pada PENGELUARAN tidak dihitung sebagai biaya."
  );

  result.warnings.push(
    "Baris pembayaran dengan Tunai dan QRIS sekaligus harus diperiksa."
  );

  result.next_step =
    "Periksa hasil simulasi sebelum menjalankan migrasi sebenarnya.";

  console.log(JSON.stringify(result, null, 2));
  return result;
}

function previewRemoveMigrationV2() {
  const ss = SpreadsheetApp.openById(
    "1OGK7gei7-hSYwgFpjdftp_8nvu2pHVxYp6yaiNttUXk"
  );

  const shoeSheet = ss.getSheetByName("SEPATU MASUK");
  const expenseSheet = ss.getSheetByName("PENGELUARAN");

  if (!shoeSheet || !expenseSheet) {
    throw new Error("Sheet sumber tidak ditemukan.");
  }

  function checked(v) {
    if (v === true) return true;
    return ["TRUE", "YES", "YA", "Y", "1", "CHECKED"]
      .includes(String(v || "").trim().toUpperCase());
  }

  function toAmount(v) {
    if (typeof v === "number") return isFinite(v) ? v : 0;
    if (v === null || v === "") return 0;

    let s = String(v).trim().replace(/[^\d,.-]/g, "");

    if (s.includes(".") && s.includes(",")) {
      s = s.replace(/\./g, "").replace(",", ".");
    } else if (s.includes(",")) {
      s = s.replace(",", ".");
    }

    const n = Number(s);
    return isFinite(n) ? n : 0;
  }

  function validDate(v) {
    if (v instanceof Date) return !isNaN(v.getTime());
    if (v === "" || v === null || v === undefined) return false;
    return !isNaN(new Date(v).getTime());
  }

  function blank(v) {
    return v === "" || v === null || v === undefined;
  }

  const result = {
    success: true,
    version: "PREVIEW_V2",
    mode: "READ_ONLY",
    payment_policy: "Tanggal kosong boleh dimigrasikan tanpa tanggal.",
    payments: {},
    expenses: {},
    expected_cashledger_rows: 0,
    review_samples: {
      payments: [],
      expenses: []
    }
  };

  // =========================================
  // PEMBAYARAN
  // SEPATU MASUK: header row 2, data row 3
  // A = ID ORDER
  // E = NAMA
  // K = TOTAL PEMBAYARAN
  // L = TUNAI
  // M = QRIS
  // N = TANGGAL PEMBAYARAN
  // =========================================

  const shoeLast = shoeSheet.getLastRow();
  const shoeData = shoeLast >= 3
    ? shoeSheet.getRange(3, 1, shoeLast - 2, 14).getValues()
    : [];

  const idCounts = {};

  shoeData.forEach(row => {
    const id = String(row[0] || "").trim();
    if (id) idCounts[id] = (idCounts[id] || 0) + 1;
  });

  const p = {
    paid_rows: 0,
    eligible_rows: 0,
    eligible_with_date: 0,
    eligible_without_date: 0,
    review_rows: 0,
    unpaid_rows: 0,
    both_methods_rows: 0,
    invalid_amount_rows: 0,
    duplicate_id_rows: 0,
    missing_id_rows: 0,
    invalid_nonblank_date_rows: 0,
    eligible_amount: 0,
    eligible_cash_rows: 0,
    eligible_qris_rows: 0
  };

  shoeData.forEach((row, i) => {
    const sheetRow = i + 3;
    const id = String(row[0] || "").trim();
    const name = String(row[4] || "").trim();
    const total = toAmount(row[10]);
    const cash = checked(row[11]);
    const qris = checked(row[12]);
    const date = row[13];

    if (!cash && !qris) {
      p.unpaid_rows++;
      return;
    }

    p.paid_rows++;

    const issues = [];

    if (!id) {
      p.missing_id_rows++;
      issues.push("ID_ORDER_KOSONG");
    } else if (idCounts[id] > 1) {
      p.duplicate_id_rows++;
      issues.push("ID_ORDER_DUPLIKAT");
    }

    if (cash && qris) {
      p.both_methods_rows++;
      issues.push("DUA_METODE_PEMBAYARAN");
    }

    if (total <= 0) {
      p.invalid_amount_rows++;
      issues.push("NOMINAL_TIDAK_VALID");
    }

    const dateIsBlank = blank(date);

    if (!dateIsBlank && !validDate(date)) {
      p.invalid_nonblank_date_rows++;
      issues.push("FORMAT_TANGGAL_TIDAK_VALID");
    }

    if (issues.length > 0) {
      p.review_rows++;

      if (result.review_samples.payments.length < 30) {
        result.review_samples.payments.push({
          row: sheetRow,
          order_id: id,
          customer_name: name,
          amount: total,
          issues: issues
        });
      }

      return;
    }

    p.eligible_rows++;
    p.eligible_amount += total;

    if (dateIsBlank) {
      p.eligible_without_date++;
    } else {
      p.eligible_with_date++;
    }

    if (cash) p.eligible_cash_rows++;
    if (qris) p.eligible_qris_rows++;
  });

  result.payments = p;

  // =========================================
  // PENGELUARAN
  // Header row 3, data row 4
  // A = TANGGAL
  // B = ID ORDER
  // C = BARANG YG DIBELI
  // D = JML
  // E = KAS (BUKAN PENGELUARAN)
  // F = TUNAI (PENGELUARAN)
  // G = BUKTI PEMBAYARAN
  // =========================================

  const expenseLast = expenseSheet.getLastRow();
  const expenseData = expenseLast >= 4
    ? expenseSheet.getRange(4, 1, expenseLast - 3, 7).getValues()
    : [];

  const e = {
    source_rows: 0,
    eligible_rows: 0,
    review_rows: 0,
    rows_without_cash_amount: 0,
    missing_description_rows: 0,
    invalid_date_rows: 0,
    eligible_amount: 0
  };

  expenseData.forEach((row, i) => {
    const sheetRow = i + 4;

    if (!row.some(v => v !== "" && v !== null)) return;

    e.source_rows++;

    const date = row[0];
    const description = String(row[2] || "").trim();
    const quantity = toAmount(row[3]);
    const cashExpense = toAmount(row[5]);

    if (cashExpense <= 0) {
      e.rows_without_cash_amount++;
      return;
    }

    const issues = [];

    if (!validDate(date)) {
      e.invalid_date_rows++;
      issues.push("TANGGAL_TIDAK_VALID");
    }

    if (!description) {
      e.missing_description_rows++;
      issues.push("DESKRIPSI_KOSONG");
    }

    if (issues.length > 0) {
      e.review_rows++;

      if (result.review_samples.expenses.length < 30) {
        result.review_samples.expenses.push({
          row: sheetRow,
          description: description,
          quantity: quantity,
          amount: cashExpense,
          issues: issues
        });
      }

      return;
    }

    e.eligible_rows++;
    e.eligible_amount += cashExpense;
  });

  result.expenses = e;

  // Satu CashLedger untuk setiap pembayaran dan pengeluaran
  result.expected_cashledger_rows =
    p.eligible_rows + e.eligible_rows;

  result.target_sheets = {};

  ["Payments", "Expenses", "CashLedger", "MigrationLog"]
    .forEach(name => {
      const sh = ss.getSheetByName(name);
      result.target_sheets[name] = {
        exists: !!sh,
        data_rows: sh ? Math.max(0, sh.getLastRow() - 1) : null
      };
    });

  result.warnings = [
    "READ_ONLY: tidak ada data yang ditulis.",
    "Tanggal pembayaran kosong akan tetap kosong.",
    "Pembayaran dua metode dan nominal tidak valid ditahan.",
    "Pengeluaran tanpa deskripsi ditahan.",
    "Kolom KAS tidak dihitung sebagai pengeluaran."
  ];

  result.next_step =
    "Periksa hasil V2 sebelum fungsi migrasi sebenarnya dibuat.";

  console.log(JSON.stringify(result, null, 2));
  return result;
}

function migrateRemoveLegacyV1() {
  const SPREADSHEET_ID = "1OGK7gei7-hSYwgFpjdftp_8nvu2pHVxYp6yaiNttUXk";

  const lock = LockService.getScriptLock();

  if (!lock.tryLock(30000)) {
    throw new Error("Proses lain sedang berjalan. Coba kembali.");
  }

  try {
    const ss = SpreadsheetApp.openById(SPREADSHEET_ID);

    const shoeSheet = ss.getSheetByName("SEPATU MASUK");
    const expenseSheet = ss.getSheetByName("PENGELUARAN");

    const paymentsSheet = ss.getSheetByName("Payments");
    const expensesSheet = ss.getSheetByName("Expenses");
    const ledgerSheet = ss.getSheetByName("CashLedger");
    const logSheet = ss.getSheetByName("MigrationLog");

    const requiredSheets = [
      shoeSheet, expenseSheet, paymentsSheet,
      expensesSheet, ledgerSheet, logSheet
    ];

    if (requiredSheets.some(s => !s)) {
      throw new Error("Ada sheet sumber atau tujuan yang tidak ditemukan.");
    }

    // Pastikan header database tujuan sesuai.
    const expectedHeaders = {
      Payments: [
        "payment_id", "order_id", "user_id", "customer_name",
        "payment_date", "amount", "payment_method",
        "payment_status", "payment_reference", "recorded_by",
        "source", "source_record_id", "notes", "created_at"
      ],
      Expenses: [
        "expense_id", "expense_date", "category", "description",
        "quantity", "unit_price", "total_amount",
        "payment_method", "paid_from", "responsible_id",
        "responsible_name", "receipt_url", "source",
        "source_record_id", "notes", "created_at"
      ],
      CashLedger: [
        "transaction_id", "transaction_date", "transaction_type",
        "account", "direction", "amount", "reference_type",
        "reference_id", "description", "recorded_by",
        "source", "created_at"
      ],
      MigrationLog: [
        "migration_id", "source_sheet", "source_record_id",
        "target_sheet", "target_record_id", "migration_status",
        "validation_notes", "migrated_at"
      ]
    };

    const targetSheets = {
      Payments: paymentsSheet,
      Expenses: expensesSheet,
      CashLedger: ledgerSheet,
      MigrationLog: logSheet
    };

    Object.keys(expectedHeaders).forEach(name => {
      const sh = targetSheets[name];
      const expected = expectedHeaders[name];
      const actual = sh.getRange(1, 1, 1, expected.length)
        .getDisplayValues()[0]
        .map(v => String(v).trim());

      if (JSON.stringify(actual) !== JSON.stringify(expected)) {
        throw new Error(
          "Header sheet " + name + " tidak sesuai. Migrasi dibatalkan."
        );
      }
    });

    function checked(v) {
      if (v === true) return true;
      return ["TRUE", "YES", "YA", "Y", "1", "CHECKED"]
        .includes(String(v || "").trim().toUpperCase());
    }

    function toAmount(v) {
      if (typeof v === "number") return isFinite(v) ? v : 0;
      if (v === "" || v === null || v === undefined) return 0;

      let s = String(v).trim().replace(/[^\d,.-]/g, "");

      if (s.includes(".") && s.includes(",")) {
        s = s.replace(/\./g, "").replace(",", ".");
      } else if (s.includes(",")) {
        s = s.replace(",", ".");
      }

      const n = Number(s);
      return isFinite(n) ? n : 0;
    }

    function validDate(v) {
      if (v instanceof Date) return !isNaN(v.getTime());
      if (v === "" || v === null || v === undefined) return false;
      return !isNaN(new Date(v).getTime());
    }

    function isBlank(v) {
      return v === "" || v === null || v === undefined;
    }

    function readExistingIds(sheet) {
      const last = sheet.getLastRow();
      if (last < 2) return new Set();

      return new Set(
        sheet.getRange(2, 1, last - 1, 1)
          .getDisplayValues()
          .flat()
          .map(v => String(v).trim())
          .filter(Boolean)
      );
    }

    function appendBatch(sheet, rows) {
      if (!rows.length) return;

      const startRow = sheet.getLastRow() + 1;
      sheet.getRange(startRow, 1, rows.length, rows[0].length)
        .setValues(rows);
    }

    const existingPaymentIds = readExistingIds(paymentsSheet);
    const existingExpenseIds = readExistingIds(expensesSheet);
    const existingLedgerIds = readExistingIds(ledgerSheet);
    const existingLogIds = readExistingIds(logSheet);

    const paymentRowsToWrite = [];
    const expenseRowsToWrite = [];
    const ledgerRowsToWrite = [];
    const logRowsToWrite = [];

    const result = {
      success: true,
      version: "MIGRATION_V1",
      mode: "WRITE",
      payments: {
        source_eligible: 0,
        inserted: 0,
        already_existing: 0,
        ledger_inserted: 0
      },
      expenses: {
        source_eligible: 0,
        inserted: 0,
        already_existing: 0,
        ledger_inserted: 0
      },
      skipped: {
        payments: 0,
        expenses: 0
      },
      totals: {
        payment_amount: 0,
        expense_amount: 0
      },
      completed_at: new Date()
    };

    // =================================================
    // 1. MIGRASI PEMBAYARAN
    // =================================================

    const shoeLast = shoeSheet.getLastRow();
    const shoeData = shoeLast >= 3
      ? shoeSheet.getRange(3, 1, shoeLast - 2, 14).getValues()
      : [];

    const idCounts = {};

    shoeData.forEach(row => {
      const id = String(row[0] || "").trim();
      if (id) idCounts[id] = (idCounts[id] || 0) + 1;
    });

    shoeData.forEach((row, index) => {
      const sourceRow = index + 3;

      const orderId = String(row[0] || "").trim();
      const customerName = String(row[4] || "").trim();
      const total = toAmount(row[10]);
      const cash = checked(row[11]);
      const qris = checked(row[12]);
      const paymentDate = row[13];

      if (!cash && !qris) return;

      // Anomali ditahan, tidak diimpor.
      if (
        !orderId ||
        idCounts[orderId] !== 1 ||
        (cash && qris) ||
        total <= 0 ||
        (!isBlank(paymentDate) && !validDate(paymentDate))
      ) {
        result.skipped.payments++;
        return;
      }

      result.payments.source_eligible++;
      result.totals.payment_amount += total;

      const paymentId =
        "LEGACY-PAY-" + String(sourceRow).padStart(5, "0");

      const ledgerId =
        "LEGACY-LEDGER-PAY-" + String(sourceRow).padStart(5, "0");

      const sourceRecordId =
        "SEPATU MASUK:ROW:" + sourceRow + ":" + orderId;

      const method = cash ? "TUNAI" : "QRIS";
      const account = cash ? "CASH" : "QRIS";

      const notes = isBlank(paymentDate)
        ? "Tanggal pembayaran tidak tersedia pada data AppSheet lama."
        : "Migrasi dari AppSheet lama.";

      if (!existingPaymentIds.has(paymentId)) {
        paymentRowsToWrite.push([
          paymentId,
          orderId,
          "",
          customerName,
          isBlank(paymentDate) ? "" : paymentDate,
          total,
          method,
          "PAID",
          "",
          "SYSTEM_MIGRATION",
          "APPSHEET_LEGACY",
          sourceRecordId,
          notes,
          new Date()
        ]);

        existingPaymentIds.add(paymentId);
        result.payments.inserted++;
      } else {
        result.payments.already_existing++;
      }

      if (!existingLedgerIds.has(ledgerId)) {
        ledgerRowsToWrite.push([
          ledgerId,
          isBlank(paymentDate) ? new Date() : paymentDate,
          "PAYMENT",
          account,
          "IN",
          total,
          "PAYMENT",
          paymentId,
          "Pembayaran order " + orderId + " - " + customerName,
          "SYSTEM_MIGRATION",
          "APPSHEET_LEGACY",
          new Date()
        ]);

        existingLedgerIds.add(ledgerId);
        result.payments.ledger_inserted++;
      }

      const migrationId =
        "MIG-PAY-" + String(sourceRow).padStart(5, "0");

      if (!existingLogIds.has(migrationId)) {
        logRowsToWrite.push([
          migrationId,
          "SEPATU MASUK",
          sourceRecordId,
          "Payments",
          paymentId,
          "MIGRATED",
          isBlank(paymentDate)
            ? "Tanggal pembayaran kosong; nilai tetap kosong."
            : "Pembayaran berhasil dimigrasikan.",
          new Date()
        ]);

        existingLogIds.add(migrationId);
      }
    });

    // =================================================
    // 2. MIGRASI PENGELUARAN
    // =================================================

    const expenseLast = expenseSheet.getLastRow();
    const expenseData = expenseLast >= 4
      ? expenseSheet.getRange(4, 1, expenseLast - 3, 7).getValues()
      : [];

    expenseData.forEach((row, index) => {
      const sourceRow = index + 4;

      const expenseDate = row[0];
      const description = String(row[2] || "").trim();
      const quantity = toAmount(row[3]);
      const cashExpense = toAmount(row[5]);
      const receiptUrl = String(row[6] || "").trim();

      if (cashExpense <= 0) return;

      // Pengeluaran tanpa tanggal atau deskripsi ditahan.
      if (!validDate(expenseDate) || !description) {
        result.skipped.expenses++;
        return;
      }

      result.expenses.source_eligible++;
      result.totals.expense_amount += cashExpense;

      const expenseId =
        "LEGACY-EXP-" + String(sourceRow).padStart(5, "0");

      const ledgerId =
        "LEGACY-LEDGER-EXP-" + String(sourceRow).padStart(5, "0");

      const sourceRecordId =
        "PENGELUARAN:ROW:" + sourceRow;

      const unitPrice = quantity > 0
        ? cashExpense / quantity
        : "";

      if (!existingExpenseIds.has(expenseId)) {
        expenseRowsToWrite.push([
          expenseId,
          expenseDate,
          "OPERASIONAL",
          description,
          quantity,
          unitPrice,
          cashExpense,
          "TUNAI",
          "CASH",
          "",
          "",
          receiptUrl,
          "APPSHEET_LEGACY",
          sourceRecordId,
          "Migrasi dari AppSheet lama. Kolom KAS tidak diimpor sebagai pengeluaran.",
          new Date()
        ]);

        existingExpenseIds.add(expenseId);
        result.expenses.inserted++;
      } else {
        result.expenses.already_existing++;
      }

      if (!existingLedgerIds.has(ledgerId)) {
        ledgerRowsToWrite.push([
          ledgerId,
          expenseDate,
          "EXPENSE",
          "CASH",
          "OUT",
          cashExpense,
          "EXPENSE",
          expenseId,
          "Pengeluaran: " + description,
          "SYSTEM_MIGRATION",
          "APPSHEET_LEGACY",
          new Date()
        ]);

        existingLedgerIds.add(ledgerId);
        result.expenses.ledger_inserted++;
      }

      const migrationId =
        "MIG-EXP-" + String(sourceRow).padStart(5, "0");

      if (!existingLogIds.has(migrationId)) {
        logRowsToWrite.push([
          migrationId,
          "PENGELUARAN",
          sourceRecordId,
          "Expenses",
          expenseId,
          "MIGRATED",
          "Pengeluaran tunai berhasil dimigrasikan.",
          new Date()
        ]);

        existingLogIds.add(migrationId);
      }
    });

    // =================================================
    // 3. TULIS DATA KE DATABASE TUJUAN
    // Urutan ini membantu pemulihan jika proses terhenti.
    // =================================================

    appendBatch(paymentsSheet, paymentRowsToWrite);
    appendBatch(expensesSheet, expenseRowsToWrite);
    appendBatch(ledgerSheet, ledgerRowsToWrite);
    appendBatch(logSheet, logRowsToWrite);

    result.write_summary = {
      payment_rows_written: paymentRowsToWrite.length,
      expense_rows_written: expenseRowsToWrite.length,
      ledger_rows_written: ledgerRowsToWrite.length,
      migration_log_rows_written: logRowsToWrite.length
    };

    result.final_database_counts = {
      Payments: Math.max(0, paymentsSheet.getLastRow() - 1),
      Expenses: Math.max(0, expensesSheet.getLastRow() - 1),
      CashLedger: Math.max(0, ledgerSheet.getLastRow() - 1),
      MigrationLog: Math.max(0, logSheet.getLastRow() - 1)
    };

    console.log(JSON.stringify(result, null, 2));
    return result;

  } finally {
    lock.releaseLock();
  }
}

function verifyRemoveMigrationV1() {
  const ss = SpreadsheetApp.openById(
    "1OGK7gei7-hSYwgFpjdftp_8nvu2pHVxYp6yaiNttUXk"
  );

  const payments = ss.getSheetByName("Payments");
  const expenses = ss.getSheetByName("Expenses");
  const ledger = ss.getSheetByName("CashLedger");
  const logs = ss.getSheetByName("MigrationLog");

  if (!payments || !expenses || !ledger || !logs) {
    throw new Error("Database keuangan tidak lengkap.");
  }

  function readRows(sheet) {
    const last = sheet.getLastRow();
    const width = sheet.getLastColumn();

    return last < 2
      ? []
      : sheet.getRange(2, 1, last - 1, width).getValues();
  }

  function sum(rows, index) {
    return rows.reduce((total, row) => {
      const n = Number(row[index]);
      return total + (isFinite(n) ? n : 0);
    }, 0);
  }

  function duplicates(rows, index) {
    const seen = new Set();
    const dup = new Set();

    rows.forEach(row => {
      const id = String(row[index] || "").trim();
      if (!id) return;
      if (seen.has(id)) dup.add(id);
      seen.add(id);
    });

    return Array.from(dup);
  }

  const p = readRows(payments);
  const e = readRows(expenses);
  const l = readRows(ledger);
  const m = readRows(logs);

  const incoming = l.filter(r =>
    String(r[4]).toUpperCase() === "IN"
  );

  const outgoing = l.filter(r =>
    String(r[4]).toUpperCase() === "OUT"
  );

  const paymentLedger = l.filter(r =>
    String(r[2]).toUpperCase() === "PAYMENT"
  );

  const expenseLedger = l.filter(r =>
    String(r[2]).toUpperCase() === "EXPENSE"
  );

  const missingPaymentDates = p.filter(r =>
    r[4] === "" || r[4] === null
  ).length;

  const invalidLedgerDates = l.filter(r =>
    !(r[1] instanceof Date) || isNaN(r[1].getTime())
  ).length;

  const result = {
    success: true,
    version: "VERIFY_V1",
    mode: "READ_ONLY",
    counts: {
      Payments: p.length,
      Expenses: e.length,
      CashLedger: l.length,
      MigrationLog: m.length
    },
    totals: {
      payments: sum(p, 5),
      expenses: sum(e, 6),
      ledger_in: sum(incoming, 5),
      ledger_out: sum(outgoing, 5)
    },
    ledger_types: {
      payment_transactions: paymentLedger.length,
      expense_transactions: expenseLedger.length
    },
    payment_checks: {
      blank_payment_dates: missingPaymentDates,
      paid_status_rows: p.filter(r =>
        String(r[7]).toUpperCase() === "PAID"
      ).length
    },
    ledger_checks: {
      invalid_transaction_dates: invalidLedgerDates,
      cash_in_rows: incoming.filter(r =>
        String(r[3]).toUpperCase() === "CASH"
      ).length,
      qris_in_rows: incoming.filter(r =>
        String(r[3]).toUpperCase() === "QRIS"
      ).length,
      cash_out_rows: outgoing.filter(r =>
        String(r[3]).toUpperCase() === "CASH"
      ).length
    },
    duplicate_ids: {
      Payments: duplicates(p, 0),
      Expenses: duplicates(e, 0),
      CashLedger: duplicates(l, 0),
      MigrationLog: duplicates(m, 0)
    },
    migration_status: {
      migrated: m.filter(r =>
        String(r[5]).toUpperCase() === "MIGRATED"
      ).length,
      other: m.filter(r =>
        String(r[5]).toUpperCase() !== "MIGRATED"
      ).length
    }
  };

  result.expected = {
    Payments: 805,
    Expenses: 235,
    CashLedger: 1040,
    MigrationLog: 1040,
    payment_amount: 56816000,
    expense_amount: 14292500
  };

  result.checks = {
    payment_count_ok: p.length === 805,
    expense_count_ok: e.length === 235,
    ledger_count_ok: l.length === 1040,
    log_count_ok: m.length === 1040,
    payment_total_ok: sum(p, 5) === 56816000,
    expense_total_ok: sum(e, 6) === 14292500,
    ledger_in_matches_payments: sum(incoming, 5) === sum(p, 5),
    ledger_out_matches_expenses: sum(outgoing, 5) === sum(e, 6),
    no_duplicate_ids:
      duplicates(p, 0).length === 0 &&
      duplicates(e, 0).length === 0 &&
      duplicates(l, 0).length === 0 &&
      duplicates(m, 0).length === 0,
    all_logs_migrated: m.every(r =>
      String(r[5]).toUpperCase() === "MIGRATED"
    )
  };

  result.all_checks_passed =
    Object.values(result.checks).every(v => v === true);

  console.log(JSON.stringify(result, null, 2));
  return result;
}



/* =========================================================
   OWNER FINANCE DASHBOARD — READ ONLY
   Sumber: Payments, Expenses, CashLedger, MigrationLog
   Tidak membuat sheet dan tidak mengubah data.
========================================================= */

function handleGetOwnerFinanceDashboard_(params) {
  let owner;
  try {
    owner = requireRole_(params, ["owner"]);
  } catch (err) {
    return { success: false, message: safeError_(err) };
  }

  const ownerEmail = String(owner.user.email || "").trim().toLowerCase();
  if (ownerEmail !== "djulfirafif@gmail.com") {
    return { success: false, message: "Akses khusus Owner Remove Laboratory." };
  }

  const ss = getSpreadsheet_();
  const paymentsSheet = ss.getSheetByName("Payments");
  const expensesSheet = ss.getSheetByName("Expenses");
  const ledgerSheet = ss.getSheetByName("CashLedger");
  const logsSheet = ss.getSheetByName("MigrationLog");

  if (!paymentsSheet || !expensesSheet || !ledgerSheet || !logsSheet) {
    return {
      success: false,
      message: "Database keuangan belum lengkap. Pastikan Payments, Expenses, CashLedger, dan MigrationLog tersedia."
    };
  }

  function readFinanceRows_(sheet) {
    if (sheet.getLastRow() < 2) return { map: headerMap_(sheet), rows: [] };
    return {
      map: headerMap_(sheet),
      rows: sheet.getRange(2, 1, sheet.getLastRow() - 1, sheet.getLastColumn()).getValues()
    };
  }

  function dateObject_(value) {
    if (value instanceof Date && !isNaN(value.getTime())) return value;
    if (value === "" || value === null || value === undefined) return null;
    const d = new Date(value);
    return isNaN(d.getTime()) ? null : d;
  }

  function dateKey_(value) {
    const d = dateObject_(value);
    return d ? Utilities.formatDate(d, Session.getScriptTimeZone(), "yyyy-MM-dd") : "";
  }

  function dateLabel_(value) {
    const d = dateObject_(value);
    return d ? Utilities.formatDate(d, Session.getScriptTimeZone(), "dd MMM yyyy") : "-";
  }

  function amount_(value) {
    const n = Number(value);
    return Number.isFinite(n) ? n : 0;
  }

  const period = String(params.period || "").trim();
  if (period && !/^\d{4}-\d{2}$/.test(period)) {
    return { success: false, message: "Format periode tidak valid. Gunakan YYYY-MM." };
  }

  const pData = readFinanceRows_(paymentsSheet);
  const eData = readFinanceRows_(expensesSheet);
  const lData = readFinanceRows_(ledgerSheet);
  const logData = readFinanceRows_(logsSheet);

  // Pisahkan pembayaran historis yang memang tidak memiliki tanggal asli.
  // Tanggal migrasi tidak boleh dianggap sebagai tanggal transaksi sebenarnya.
  const undatedPaymentIds = {};
  let blankPaymentDates = 0;
  pData.rows.forEach(row => {
    const paymentId = String(cell_(row, pData.map, "payment_id") || "");
    const paymentDate = cell_(row, pData.map, "payment_date");
    if (paymentId && !dateObject_(paymentDate)) {
      undatedPaymentIds[paymentId] = {
        amount: amount_(cell_(row, pData.map, "amount")),
        method: String(cell_(row, pData.map, "payment_method") || "").toUpperCase()
      };
      blankPaymentDates++;
    }
  });

  // Index biaya untuk melengkapi deskripsi/kategori ledger.
  const expenseById = {};
  eData.rows.forEach(row => {
    const id = String(cell_(row, eData.map, "expense_id") || "");
    if (!id) return;
    expenseById[id] = {
      category: String(cell_(row, eData.map, "category") || "Lainnya"),
      description: String(cell_(row, eData.map, "description") || "")
    };
  });

  const summary = {
    income: 0,
    cashIncome: 0,
    qrisIncome: 0,
    expense: 0,
    net: 0,
    transactionCount: 0,
    blankPaymentDates: blankPaymentDates,
    undatedHistoricalIncome: Object.keys(undatedPaymentIds).reduce((sum, id) => sum + undatedPaymentIds[id].amount, 0),
    undatedHistoricalCount: blankPaymentDates
  };

  const dailyMap = {};
  const categoryMap = {};
  const recent = [];

  lData.rows.forEach(row => {
    const rawDate = cell_(row, lData.map, "transaction_date");
    const d = dateObject_(rawDate);
    if (!d) return;

    const key = dateKey_(d);
    if (period && key.slice(0, 7) !== period) return;

    const direction = String(cell_(row, lData.map, "direction") || "").toUpperCase();
    const account = String(cell_(row, lData.map, "account") || "").toUpperCase();
    const type = String(cell_(row, lData.map, "transaction_type") || "").toUpperCase();
    const amount = amount_(cell_(row, lData.map, "amount"));
    if (!amount || (direction !== "IN" && direction !== "OUT")) return;

    summary.transactionCount++;

    if (!dailyMap[key]) {
      dailyMap[key] = { date: key, dateLabel: dateLabel_(d), income: 0, expense: 0, net: 0, count: 0 };
    }
    dailyMap[key].count++;

    let description = String(cell_(row, lData.map, "description") || "");
    let method = account === "QRIS" ? "QRIS" : (account === "CASH" ? "Tunai" : account);
    let typeLabel = type === "PAYMENT" ? "Pemasukan" : (type === "EXPENSE" ? "Pengeluaran" : type);
    const referenceId = String(cell_(row, lData.map, "reference_id") || "");
    const referenceType = String(cell_(row, lData.map, "reference_type") || "").toUpperCase();

    // Jangan menumpuk transaksi lama tanpa tanggal ke tanggal migrasi.
    if (direction === "IN" && referenceType === "PAYMENT" && undatedPaymentIds[referenceId]) {
      if (!period) {
        summary.income += amount;
        summary.transactionCount++;
        if (account === "CASH") summary.cashIncome += amount;
        if (account === "QRIS") summary.qrisIncome += amount;
      }
      return;
    }

    if (direction === "IN") {
      summary.income += amount;
      dailyMap[key].income += amount;
      if (account === "CASH") summary.cashIncome += amount;
      if (account === "QRIS") summary.qrisIncome += amount;
    } else {
      summary.expense += amount;
      dailyMap[key].expense += amount;

      const expenseInfo = expenseById[referenceId] || {};
      if (expenseInfo.description) description = expenseInfo.description;
      const category = expenseInfo.category || "Lainnya";
      if (!categoryMap[category]) categoryMap[category] = { category: category, amount: 0, count: 0 };
      categoryMap[category].amount += amount;
      categoryMap[category].count++;
    }

    dailyMap[key].net = dailyMap[key].income - dailyMap[key].expense;

    recent.push({
      date: key,
      dateLabel: dateLabel_(d),
      type: type,
      typeLabel: typeLabel,
      description: description,
      account: account,
      method: method,
      direction: direction,
      amount: amount,
      referenceId: referenceId
    });
  });

  summary.net = summary.income - summary.expense;

  const daily = Object.keys(dailyMap).sort().reverse().map(key => dailyMap[key]);
  const expenseCategories = Object.keys(categoryMap)
    .map(key => categoryMap[key])
    .sort((a, b) => b.amount - a.amount);

  recent.sort((a, b) => b.date.localeCompare(a.date));
  const recentLimited = recent.slice(0, 50);

  const logStatuses = {};
  logData.rows.forEach(row => {
    const status = String(cell_(row, logData.map, "migration_status") || "").toUpperCase();
    if (status) logStatuses[status] = (logStatuses[status] || 0) + 1;
  });

  return {
    success: true,
    version: "OWNER_FINANCE_V1",
    mode: "READ_ONLY",
    period: period || "ALL",
    periodLabel: period || "Semua periode (termasuk transaksi historis tanpa tanggal)",
    owner: { name: owner.user.name, role: "owner" },
    summary: summary,
    daily: daily,
    expenseCategories: expenseCategories,
    recent: recentLimited,
    database: {
      payments: pData.rows.length,
      expenses: eData.rows.length,
      cashLedger: lData.rows.length,
      migrationLogs: logData.rows.length,
      migrationStatuses: logStatuses
    },
    notes: [
      "Data dihitung dari CashLedger.",
      "Pembayaran lama tanpa tanggal asli dipisahkan dan tidak dimasukkan ke periode bulanan maupun grafik harian.",
      "Pada semua periode, nilai historis tanpa tanggal tetap masuk total pemasukan tetapi dipisahkan dari tren harian.",
      "Nilai net adalah pergerakan kas tercatat, bukan saldo rekening aktual atau laba bersih."
    ]
  };
}



/**
 * Jalankan sekali dari Apps Script Editor untuk meminta izin pengiriman email.
 * Tidak mengirim email; hanya memicu otorisasi MailApp.
 */
function authorizePasswordResetMail() {
  const remaining = MailApp.getRemainingDailyQuota();
  Logger.log("Kuota email tersisa hari ini: " + remaining);
  return "Izin MailApp siap digunakan.";
}
