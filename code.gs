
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
    "city", "password", "photo_url", "created_at"
  ],
  Shoes: [
    "shoe_id", "user_id", "username", "model", "jenis",
    "material", "warna", "notes", "photo_url",
    "treatment_count", "created_at"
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
        version: "2.2.0"
      };
    } else if (action === "poll") {
      result = pollRequest_(p.request_id);
    } else if (action === "getDashboard") {
      result = handleGetDashboard_(p);
    } else if (action === "getRecentShoes") {
      result = handleGetRecentShoes_(p);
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
      "addShoe"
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

  if (missing.length) {
    throw new Error(
      "Header sheet " + name +
      " tidak sesuai. Header yang belum ditemukan: " +
      missing.join(", ") +
      ". Periksa baris pertama sheet."
    );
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
    )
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

  const profileFolder = DriveApp.getFolderById(
    RL_CONFIG.PROFILE_FOLDER_ID
  );

  const shoesFolder = DriveApp.getFolderById(
    RL_CONFIG.SHOES_FOLDER_ID
  );

  return {
    success: true,
    version: "2.2.0",
    spreadsheet: getSpreadsheet_().getName(),
    usersSheet: users.getName(),
    shoesSheet: shoes.getName(),
    profileFolder: profileFolder.getName(),
    shoesFolder: shoesFolder.getName(),
    profileFolderAccess:
      String(profileFolder.getSharingAccess()),
    shoesFolderAccess:
      String(shoesFolder.getSharingAccess())
  };
}
