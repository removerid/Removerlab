
/*******************************************************
 * REMOVE LABORATORY — FRONTEND API CLIENT
 * VERSION: ROLE SEPARATION 2.4.0
 * FILE: assets/app.js
 *******************************************************/

const API_URL = "https://script.google.com/macros/s/AKfycbyNInM54mJa7V9pwC7jDwFl_i7VFzg3zYAD7T9aUve2CVAGjZkS4u6RL3_Qgnyt78fClw/exec";

const WA_ADMIN = "6288219502862";
const USER_STORAGE_KEY = "removerUser";
const LOGO_LOCAL_PATH = "assets/logo-putih-no-background.webp";

/* =====================================================
   SESSION
===================================================== */

function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem(USER_STORAGE_KEY) || "null");
  } catch (e) {
    return null;
  }
}

function setCurrentUser(userObj) {
  try {
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(userObj));
  } catch (e) {
    console.error("Gagal menyimpan sesi:", e);
  }
}

function clearCurrentUser() {
  localStorage.removeItem(USER_STORAGE_KEY);
}

function goHome() {
  window.location.href = "index.html";
}

function goLogin() {
  window.location.href = "login.html";
}

function goDashboard() {
  window.location.href = "dashboard.html";
}

/* =====================================================
   ROLE-BASED DASHBOARD ROUTING
===================================================== */

function goRoleDashboard() {
  const user = getCurrentUser() || {};
  const role = String(user.role || "customer")
    .trim()
    .toLowerCase();

  if (role === "owner") {
    window.location.href = "owner.html";
    return;
  }

  if (role === "manager") {
    window.location.href = "manager.html";
    return;
  }

  if (role === "bootblack") {
    window.location.href = "cashier.html";
    return;
  }

  goDashboard();
}

function doLogout(redirectToHome = true) {
  clearCurrentUser();

  if (redirectToHome) {
    goHome();
  } else {
    window.location.reload();
  }
}

/* =====================================================
   UTILITIES
===================================================== */

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizePhone62(value) {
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

// Kompatibilitas untuk login.html yang memanggil phone62().
function phone62(value) {
  return normalizePhone62(value);
}

function isSafeImageUrl(url) {
  const raw = String(url || "").trim();

  if (!raw) return false;

  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(raw)) {
    return true;
  }

  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch (e) {
    return false;
  }
}

function normalizeDriveImageUrl(url, size = "w800") {
  const raw = String(url || "").trim();

  if (!isSafeImageUrl(raw)) return "";
  if (raw.startsWith("data:image/")) return raw;

  const patterns = [
    /drive\.usercontent\.googleapis\.com\/download\?[^#]*[?&]id=([a-zA-Z0-9_-]+)/i,
    /lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/open\?[^#]*[?&]id=([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/uc\?[^#]*[?&]id=([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/thumbnail\?[^#]*[?&]id=([a-zA-Z0-9_-]+)/i
  ];

  for (const pattern of patterns) {
    const match = raw.match(pattern);

    if (match && match[1]) {
      return "https://drive.google.com/thumbnail?id=" +
        match[1] + "&sz=" + size;
    }
  }

  return raw;
}

function withCacheBust(url) {
  if (!isSafeImageUrl(url)) return "";

  if (String(url).startsWith("data:image/")) {
    return url;
  }

  const normalized = normalizeDriveImageUrl(url, "w800");

  const clean = normalized
    .replace(/[?&]v=\d+(&|$)/, "$1")
    .replace(/[?&]$/, "");

  return clean + (clean.includes("?") ? "&" : "?") +
    "v=" + Date.now();
}

/* =====================================================
   LOGO
===================================================== */

function initLogo(imgId = "mainLogo", fallbackId = "logoText") {
  const img = document.getElementById(imgId);
  const fallback = document.getElementById(fallbackId);

  if (!img) return;

  img.src = LOGO_LOCAL_PATH;

  img.onerror = function() {
    img.style.display = "none";

    if (fallback) {
      fallback.style.display = "block";
    }
  };
}

/* =====================================================
   IMAGE COMPRESSION
===================================================== */

function compressImageFile(file, maxSize, quality, callback) {
  const reader = new FileReader();

  reader.onerror = function() {
    callback("");
  };

  reader.onload = function(event) {
    const img = new Image();

    img.onerror = function() {
      callback("");
    };

    img.onload = function() {
      const canvas = document.createElement("canvas");

      const scale = Math.min(
        1,
        maxSize / Math.max(img.width, img.height)
      );

      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));

      const ctx = canvas.getContext("2d");

      if (!ctx) {
        callback("");
        return;
      }

      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      callback(canvas.toDataURL("image/jpeg", quality));
    };

    img.src = event.target.result;
  };

  reader.readAsDataURL(file);
}

/* =====================================================
   API VALIDATION
===================================================== */

function validateApiUrl() {
  try {
    const url = new URL(API_URL);

    return (
      url.protocol === "https:" &&
      url.hostname === "script.google.com" &&
      url.pathname.includes("/macros/s/") &&
      url.pathname.endsWith("/exec")
    );
  } catch (e) {
    return false;
  }
}

/* =====================================================
   REQUEST ID
===================================================== */

function makeRequestId() {
  if (window.crypto && crypto.randomUUID) {
    return crypto.randomUUID().replace(/-/g, "");
  }

  return "rl" + Date.now().toString(36) +
    Math.random().toString(36).slice(2);
}

/* =====================================================
   API GET — JSONP
===================================================== */

function callApiGet(params = {}) {
  return new Promise((resolve, reject) => {

    if (!validateApiUrl()) {
      reject(new Error(
        "URL deployment Apps Script tidak valid."
      ));
      return;
    }

    const callbackName = "rl_cb_" +
      Date.now() + "_" +
      Math.floor(Math.random() * 100000);

    const url = new URL(API_URL);

    Object.keys(params).forEach(key => {
      const value = params[key];

      if (value !== undefined && value !== null && value !== "") {
        url.searchParams.set(key, String(value));
      }
    });

    url.searchParams.set("callback", callbackName);

    const script = document.createElement("script");

    const timer = setTimeout(() => {
      cleanup();
      reject(new Error(
        "Server tidak merespons. Periksa deployment Apps Script."
      ));
    }, 20000);

    function cleanup() {
      clearTimeout(timer);
      delete window[callbackName];

      if (script.parentNode) {
        script.parentNode.removeChild(script);
      }
    }

    window[callbackName] = function(data) {
      cleanup();
      resolve(data);
    };

    script.onerror = function() {
      cleanup();
      reject(new Error(
        "Gagal menghubungi API Remove Laboratory."
      ));
    };

    script.src = url.toString();
    document.body.appendChild(script);
  });
}

/* =====================================================
   API POST — REQUEST + POLLING
===================================================== */

async function callApiPost(action, payload = {}) {

  if (!validateApiUrl()) {
    throw new Error(
      "URL deployment Apps Script tidak valid."
    );
  }

  const requestId = makeRequestId();

  const body = JSON.stringify({
    action: action,
    payload: payload,
    request_id: requestId
  });

  try {
    await fetch(API_URL, {
      method: "POST",
      mode: "no-cors",
      redirect: "follow",
      headers: {
        "Content-Type": "text/plain;charset=utf-8"
      },
      body: body
    });

  } catch (error) {
    throw new Error(
      "Pengiriman data gagal: " +
      (error.message || "koneksi terputus")
    );
  }

  for (let attempt = 0; attempt < 25; attempt++) {

    await new Promise(resolve => {
      setTimeout(resolve, attempt < 3 ? 700 : 1000);
    });

    const result = await callApiGet({
      action: "poll",
      request_id: requestId
    });

    if (result && result.pending) {
      continue;
    }

    if (result && typeof result.success === "boolean") {
      return result;
    }
  }

  throw new Error(
    "Server belum memberikan konfirmasi. " +
    "Periksa Apps Script sebelum mengirim ulang data."
  );
}

/* =====================================================
   MAIN API ROUTER
===================================================== */

async function callApi(action, payload = {}) {

  /* REGISTER & LOGIN */

  if (action === "register" || action === "login") {

    const result = await callApiPost(action, payload);

    if (
      result &&
      result.success &&
      result.user_id &&
      result.token
    ) {
      setCurrentUser(result);
    }

    return result;
  }

  /* CUSTOMER DASHBOARD */

  if (action === "getDashboard") {

    const current = getCurrentUser() || {};

    const token = payload.token || current.token || "";
    const userId = payload.user_id || current.user_id || "";

    const result = await callApiGet({
      action: "getDashboard",
      user_id: userId,
      token: token
    });

    if (result && result.success && result.user) {

      const merged = Object.assign(
        {},
        current,
        result.user,
        { token: token }
      );

      setCurrentUser(merged);
    }

    return result;
  }

  /* UPDATE PROFILE & ADD SHOE */

  if (
    action === "updateProfile" ||
    action === "addShoe"
  ) {

    const current = getCurrentUser() || {};

    const token = payload.token || current.token || "";
    const userId = payload.user_id || current.user_id || "";

    if (!userId || !token) {
      return {
        success: false,
        message:
          "Sesi login tidak tersedia. Silakan login kembali."
      };
    }

    const result = await callApiPost(
      action,
      Object.assign({}, payload, {
        user_id: userId,
        token: token
      })
    );

    if (
      result &&
      result.success &&
      action === "updateProfile" &&
      result.user
    ) {

      const merged = Object.assign(
        {},
        current,
        result.user,
        { token: token }
      );

      setCurrentUser(merged);
      result.photo = result.user.photo || "";
    }

    if (
      result &&
      result.success &&
      action === "addShoe"
    ) {
      result.photo_url = result.photo_url || "";
    }

    return result;
  }

  /* ROLE-BASED DASHBOARDS / ORDERS */

  if (
    action === "getCashierDashboard" ||
    action === "getManagerDashboard" ||
    action === "getMyOrders"
  ) {
    const current = getCurrentUser() || {};

    return callApiGet({
      action: action,
      user_id: current.user_id || "",
      token: current.token || ""
    });
  }

  /* ORDER ACTIONS */

  const orderActions = [
    "createOrder",
    "offerOrder",
    "confirmOrderGroup",
    "createWalkInOrder",
    "rejectOrder",
    "respondOrderOffer",
    "updateOrderStatus",
    "updateOrderGroupStatus",
    "setUserRole"
  ];

  if (orderActions.includes(action)) {
    const current = getCurrentUser() || {};

    if (!current.user_id || !current.token) {
      return {
        success: false,
        message: "Sesi login tidak tersedia. Silakan login kembali."
      };
    }

    return callApiPost(action, Object.assign({}, payload, {
      user_id: current.user_id,
      token: current.token
    }));
  }

  /* RECENT SHOES */

  if (action === "getRecentShoes") {
    return callApiGet({
      action: "getRecentShoes",
      limit: payload.limit || 8
    });
  }

  return {
    success: false,
    message: "Action tidak dikenali: " + action
  };
}

/* =====================================================
   API CONNECTION TEST
===================================================== */

async function testApiConnection() {
  try {
    const result = await callApiGet({
      action: "ping"
    });

    console.log("REMOVE LAB API:", result);
    return result;

  } catch (error) {
    console.error("REMOVE LAB API ERROR:", error);
    throw error;
  }
}
