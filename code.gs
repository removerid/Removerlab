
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
    "order_id", "user_id", "shoe_id", "username", "customer_name",
    "phone", "city", "shoe_model", "shoe_jenis", "shoe_material",
    "shoe_warna", "shoe_photo_url", "customer_notes", "service",
    "addons", "price", "cashier_id", "cashier_name", "cashier_notes",
    "status", "payment_method", "payment_status", "created_at",
    "offered_at", "responded_at", "approved_at", "updated_at"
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
        version: "2.3.0"
      };
    } else if (action === "poll") {
      result = pollRequest_(p.request_id);
    } else if (action === "getDashboard") {
      result = handleGetDashboard_(p);
    } else if (action === "getRecentShoes") {
      result = handleGetRecentShoes_(p);
    } else if (action === "getCashierDashboard") {
      result = handleGetCashierDashboard_(p);
    } else if (action === "getOwnerDashboard") {
      result = handleGetOwnerDashboard_(p);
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

    let result;

    const writeActions = [
      "register",
      "updateProfile",
      "addShoe",
      "createOrder",
      "offerOrder",
      "rejectOrder",
      "respondOrderOffer",
      "updateOrderStatus",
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

    case "rejectOrder":
      return handleRejectOrder_(payload);

    case "respondOrderOffer":
      return handleRespondOrderOffer_(payload);

    case "updateOrderStatus":
      return handleUpdateOrderStatus_(payload);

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

  CacheService.getScriptCache().put(
    "rl_session_" + token,
    String(userId),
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

  const userId = CacheService.getScriptCache()
    .get("rl_session_" + token);

  if (!userId) {
    throw new Error(
      "Sesi login sudah berakhir. Silakan login kembali."
    );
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
    role: String(cell_(row, map, "role") || "customer").toLowerCase(),
    account_status: String(cell_(row, map, "account_status") || "active").toLowerCase()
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
    owner = requireRole_(params, ["admin"]);
  } catch (err) {
    return {
      success: false,
      message: safeError_(err)
    };
  }

  // Hanya akun pemilik utama yang boleh membuka data Owner.
  const ownerEmail = String(owner.user.email || "").toLowerCase();

  if (ownerEmail !== "info.removerid@gmail.com") {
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
      role: "admin"
    },
    summary: {
      totalUsers: users.length,
      totalCustomers: users.filter(u => u.role === "customer").length,
      totalCashiers: users.filter(u => u.role === "cashier").length,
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
      ["admin", "manager", "cashier"].includes(u.role)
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
  if (found.user.account_status !== "active") throw new Error("Akun sedang dinonaktifkan.");
  if (allowedRoles.indexOf(found.user.role) === -1) throw new Error("Akses ditolak. Role akun tidak memiliki izin.");
  return found;
}

function appendOrderLog_(orderId, actor, action, oldStatus, newStatus, notes) {
  const sheet = getSheet_("OrderLogs", RL_HEADERS.OrderLogs);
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
  sheet.appendRow(row);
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
      order_id: String(cell_(r, map, "order_id")), user_id: String(cell_(r, map, "user_id")),
      shoe_id: String(cell_(r, map, "shoe_id")), username: String(cell_(r, map, "username")),
      customer_name: String(cell_(r, map, "customer_name")), phone: String(cell_(r, map, "phone")),
      city: String(cell_(r, map, "city")), shoe_model: String(cell_(r, map, "shoe_model")),
      shoe_jenis: String(cell_(r, map, "shoe_jenis")), shoe_material: String(cell_(r, map, "shoe_material")),
      shoe_warna: String(cell_(r, map, "shoe_warna")), shoe_photo_url: displayDriveUrl_(cell_(r, map, "shoe_photo_url"), "w800"),
      customer_notes: String(cell_(r, map, "customer_notes")), service: String(cell_(r, map, "service")),
      addons: String(cell_(r, map, "addons")), price: Number(cell_(r, map, "price") || 0),
      cashier_id: String(cell_(r, map, "cashier_id")), cashier_name: String(cell_(r, map, "cashier_name")),
      cashier_notes: String(cell_(r, map, "cashier_notes")), status: String(cell_(r, map, "status")),
      payment_method: String(cell_(r, map, "payment_method")), payment_status: String(cell_(r, map, "payment_status")),
      created_at: formatDateValue_(cell_(r, map, "created_at")), offered_at: formatDateValue_(cell_(r, map, "offered_at")),
      responded_at: formatDateValue_(cell_(r, map, "responded_at")), approved_at: formatDateValue_(cell_(r, map, "approved_at")),
      updated_at: formatDateValue_(cell_(r, map, "updated_at")), _row: i + 1
    });
  }
  return { sheet: sheet, map: map, orders: out };
}

function handleCreateOrder_(payload) {
  let customer;
  try { customer = requireRole_(payload, ["customer", "admin"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }
  const shoeId = String(payload.shoe_id || "").trim();
  if (!shoeId) return { success: false, message: "Pilih sepatu yang akan diorder." };
  const shoes = getSheet_("Shoes", RL_HEADERS.Shoes);
  const sm = headerMap_(shoes);
  const data = shoes.getDataRange().getValues();
  let shoe = null;
  for (let i = 1; i < data.length; i++) {
    if (String(cell_(data[i], sm, "shoe_id")) === shoeId && String(cell_(data[i], sm, "user_id")) === customer.user.user_id) { shoe = data[i]; break; }
  }
  if (!shoe) return { success: false, message: "Sepatu tidak ditemukan di akun kamu." };
  const sheet = getSheet_("Orders", RL_HEADERS.Orders);
  const map = headerMap_(sheet);
  const row = new Array(sheet.getLastColumn()).fill("");
  const id = "ORD-" + Utilities.getUuid().slice(0, 8).toUpperCase();
  const fields = {
    order_id: id, user_id: customer.user.user_id, shoe_id: shoeId, username: customer.user.username,
    customer_name: customer.user.name, phone: customer.user.phone, city: customer.user.city,
    shoe_model: cell_(shoe, sm, "model"), shoe_jenis: cell_(shoe, sm, "jenis"),
    shoe_material: cell_(shoe, sm, "material"), shoe_warna: cell_(shoe, sm, "warna"),
    shoe_photo_url: cell_(shoe, sm, "photo_url"), customer_notes: String(payload.notes || cell_(shoe, sm, "notes") || ""),
    service: "", addons: "", price: 0, cashier_id: "", cashier_name: "", cashier_notes: "",
    status: "PENDING", payment_method: "", payment_status: "UNPAID", created_at: new Date(), updated_at: new Date()
  };
  Object.keys(fields).forEach(k => setCell_(row, map, k, fields[k]));
  sheet.appendRow(row);
  appendOrderLog_(id, customer.user, "ORDER_CREATED", "", "PENDING", "Order dibuat pelanggan");
  return { success: true, order_id: id, status: "PENDING", message: "Order berhasil dikirim ke kasir." };
}

function handleGetMyOrders_(params) {
  let customer;
  try { customer = requireRole_(params, ["customer", "admin"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }
  const data = readOrders_();
  return { success: true, orders: data.orders.filter(o => o.user_id === customer.user.user_id).reverse() };
}

function handleGetCashierDashboard_(params) {
  let staff;
  try { staff = requireRole_(params, ["cashier", "manager", "admin"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }
  const data = readOrders_();
  const orders = data.orders.slice().reverse();
  return {
    success: true, user: staff.user, orders: orders,
    summary: {
      pending: orders.filter(o => o.status === "PENDING").length,
      waitingCustomer: orders.filter(o => o.status === "WAITING_CUSTOMER").length,
      inProgress: orders.filter(o => o.status === "IN_PROGRESS").length,
      ready: orders.filter(o => o.status === "READY").length,
      today: orders.filter(o => String(o.created_at).slice(0, 10) === Utilities.formatDate(new Date(), Session.getScriptTimeZone(), "yyyy-MM-dd")).length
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
  try { cashier = requireRole_(payload, ["cashier", "manager", "admin"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }
  const found = findOrderRow_(payload.order_id);
  if (!found) return { success: false, message: "Order tidak ditemukan." };
  if (found.order.status !== "PENDING") return { success: false, message: "Order ini sudah diproses atau bukan berstatus PENDING." };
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
  setCell_(found.row, found.map, "status", "WAITING_CUSTOMER");
  setCell_(found.row, found.map, "offered_at", new Date());
  setCell_(found.row, found.map, "updated_at", new Date());
  found.sheet.getRange(found.rowNumber, 1, 1, found.row.length).setValues([found.row]);
  appendOrderLog_(found.order.order_id, cashier.user, "PRICE_OFFERED", "PENDING", "WAITING_CUSTOMER", service + " / Rp" + price);
  return { success: true, message: "Penawaran layanan dan harga dikirim ke pelanggan." };
}

function handleRejectOrder_(payload) {
  let staff;
  try { staff = requireRole_(payload, ["cashier", "manager", "admin"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }
  const found = findOrderRow_(payload.order_id);
  if (!found) return { success: false, message: "Order tidak ditemukan." };
  if (found.order.status !== "PENDING") return { success: false, message: "Hanya order PENDING yang bisa ditolak." };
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
  try { customer = requireRole_(payload, ["customer", "admin"]); }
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

function handleUpdateOrderStatus_(payload) {
  let staff;
  try { staff = requireRole_(payload, ["cashier", "manager", "admin"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }
  const found = findOrderRow_(payload.order_id);
  if (!found) return { success: false, message: "Order tidak ditemukan." };
  const next = String(payload.status || "").trim().toUpperCase();
  const allowed = { APPROVED: ["IN_PROGRESS"], IN_PROGRESS: ["READY"], READY: ["COMPLETED"] };
  if (!allowed[found.order.status] || allowed[found.order.status].indexOf(next) < 0) return { success: false, message: "Perubahan status tidak diizinkan." };
  setCell_(found.row, found.map, "status", next);
  setCell_(found.row, found.map, "updated_at", new Date());
  if (payload.payment_method) setCell_(found.row, found.map, "payment_method", String(payload.payment_method));
  if (payload.payment_status) setCell_(found.row, found.map, "payment_status", String(payload.payment_status));
  found.sheet.getRange(found.rowNumber, 1, 1, found.row.length).setValues([found.row]);
  appendOrderLog_(found.order.order_id, staff.user, "STATUS_UPDATED", found.order.status, next, String(payload.notes || ""));
  return { success: true, status: next, message: "Status order diperbarui." };
}

function handleSetUserRole_(payload) {
  let admin;
  try { admin = requireRole_(payload, ["admin"]); }
  catch (e) { return { success: false, message: safeError_(e) }; }
  const targetId = String(payload.target_user_id || "").trim();
  const role = String(payload.role || "").toLowerCase();
  if (["customer", "cashier", "manager", "admin"].indexOf(role) < 0) return { success: false, message: "Role tidak valid." };
  const target = findUserById_(targetId);
  if (!target) return { success: false, message: "Akun target tidak ditemukan." };
  const targetEmail = String(target.user.email || "").toLowerCase();
  if (targetEmail === "info.removerid@gmail.com" && role !== "admin") return { success: false, message: "Admin utama tidak dapat diturunkan role-nya." };
  setCell_(target.row, target.map, "role", role);
  if (payload.account_status) setCell_(target.row, target.map, "account_status", String(payload.account_status).toLowerCase() === "inactive" ? "inactive" : "active");
  target.sheet.getRange(target.rowNumber, 1, 1, target.row.length).setValues([target.row]);
  appendOrderLog_("USER-" + targetId, admin.user, "ROLE_CHANGED", target.user.role, role, targetEmail);
  return { success: true, message: "Role akun berhasil diperbarui." };
}

// Jalankan manual satu kali dari Apps Script sebagai pemilik project.
// Fungsi hanya mengangkat email pemilik yang sudah terdaftar; tidak membuat akun.
function bootstrapRemoveAdmin() {
  const email = "info.removerid@gmail.com";
  const sheet = getSheet_("Users", RL_HEADERS.Users);
  const map = headerMap_(sheet);
  const rows = sheet.getDataRange().getValues();
  for (let i = 1; i < rows.length; i++) {
    if (String(cell_(rows[i], map, "email") || "").trim().toLowerCase() === email) {
      setCell_(rows[i], map, "role", "admin");
      setCell_(rows[i], map, "account_status", "active");
      sheet.getRange(i + 1, 1, 1, rows[i].length).setValues([rows[i]]);
      SpreadsheetApp.flush();
      return { success: true, email: email, role: "admin", user_id: String(cell_(rows[i], map, "user_id")) };
    }
  }
  throw new Error("Akun admin utama belum ditemukan. Tidak ada akun yang diubah.");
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
