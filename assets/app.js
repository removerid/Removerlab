const API_URL = "https://script.google.com/macros/s/AKfycby-aF75JOuuU_KH5ulUGp8MyO4w6bBh-UCTqUzyJ3q_AGfX29hSkgfLxiRhE-m_wOsOcA/exec";
const WA_ADMIN = "6288219502862";
const USER_STORAGE_KEY = "removerUser";
const LOGO_LOCAL_PATH = "assets/logo-putih-no-background.webp";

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
  } catch (e) {}
}

function clearCurrentUser() {
  try {
    localStorage.removeItem(USER_STORAGE_KEY);
  } catch (e) {}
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

function doLogout(redirectToHome = true) {
  clearCurrentUser();
  if (redirectToHome) {
    goHome();
  } else {
    window.location.reload();
  }
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function normalizePhone62(val) {
  const digits = String(val || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("628")) return digits;
  if (digits.startsWith("62") && digits.length > 9) return "62" + digits.slice(2).replace(/^0+/, "");
  if (digits.startsWith("08")) return "62" + digits.slice(1);
  if (digits.startsWith("8")) return "62" + digits;
  return digits;
}

function isSafeImageUrl(url) {
  const raw = String(url || "").trim();
  if (!raw) return false;
  if (/^data:image\/(png|jpe?g|webp|gif);base64,/i.test(raw)) return true;
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch (_) {
    return false;
  }
}

function normalizeDriveImageUrl(url, size = "w800") {
  const raw = String(url || "").trim();
  if (!isSafeImageUrl(raw)) return "";
  if (raw.startsWith("data:image/")) return raw;

  const patterns = [
    /drive\.usercontent\.google\.com\/download\?[^#]*[?&]id=([a-zA-Z0-9_-]+)/i,
    /lh3\.googleusercontent\.com\/d\/([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/file\/d\/([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/open\?[^#]*[?&]id=([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/uc\?[^#]*[?&]id=([a-zA-Z0-9_-]+)/i,
    /drive\.google\.com\/thumbnail\?[^#]*[?&]id=([a-zA-Z0-9_-]+)/i
  ];

  for (let i = 0; i < patterns.length; i++) {
    const m = raw.match(patterns[i]);
    if (m && m[1]) {
      return "https://drive.google.com/thumbnail?id=" + m[1] + "&sz=" + size;
    }
  }
  return raw;
}

function withCacheBust(url) {
  if (!isSafeImageUrl(url)) return "";
  if (String(url).startsWith("data:image/")) return url;
  const normalized = normalizeDriveImageUrl(url, "w800");
  if (!normalized) return "";
  const cleaned = normalized
    .replace(/([?&])v=\d+(&|$)/, function (_, p1, p2) {
      return p2 ? p1 : "";
    })
    .replace(/[?&]$/, "");
  const sep = cleaned.indexOf("?") === -1 ? "?" : "&";
  return cleaned + sep + "v=" + Date.now();
}

function initLogo(imgId = "mainLogo", fallbackId = "logoText") {
  const img = document.getElementById(imgId);
  const fallback = document.getElementById(fallbackId);
  if (!img) return;

  img.src = LOGO_LOCAL_PATH;
  img.onerror = function () {
    img.style.display = "none";
    if (fallback) fallback.style.display = "block";
  };
}

function compressImageFile(file, maxSize, quality, callback) {
  const reader = new FileReader();
  reader.onerror = function () {
    callback("");
  };
  reader.onload = function (e) {
    const img = new Image();
    img.onerror = function () {
      callback("");
    };
    img.onload = function () {
      const canvas = document.createElement("canvas");
      let w = img.width;
      let h = img.height;
      const scale = Math.min(1, maxSize / Math.max(w, h));
      w = Math.max(1, Math.round(w * scale));
      h = Math.max(1, Math.round(h * scale));

      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(img, 0, 0, w, h);
      callback(canvas.toDataURL("image/jpeg", quality));
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(file);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function callApiGet(params = {}) {
  return new Promise((resolve, reject) => {
    if (!API_URL || !/^https?:\/\//i.test(API_URL)) {
      reject(new Error("API_URL belum dikonfigurasi dengan benar"));
      return;
    }

    const cbName = "rl_cb_" + Date.now() + "_" + Math.floor(Math.random() * 10000);
    const url = new URL(API_URL);

    Object.keys(params).forEach((k) => {
      if (params[k] !== undefined && params[k] !== null && params[k] !== "") {
        url.searchParams.set(k, params[k]);
      }
    });
    url.searchParams.set("callback", cbName);

    const script = document.createElement("script");
    const timer = setTimeout(() => {
      cleanup();
      reject(new Error("Timeout koneksi ke server"));
    }, 18000);

    function cleanup() {
      clearTimeout(timer);
      delete window[cbName];
      if (script.parentNode) script.parentNode.removeChild(script);
    }

    window[cbName] = function (data) {
      cleanup();
      resolve(data);
    };

    script.onerror = function () {
      cleanup();
      reject(new Error("Gagal memuat respons API"));
    };

    script.src = url.toString();
    document.body.appendChild(script);
  });
}

async function callApi(action, payload = {}) {
  if (action === "login") {
    const res = await callApiGet({
      action: "login",
      email: payload.email || "",
      password: payload.password || ""
    });
    if (res && res.success && res.user_id) {
      setCurrentUser(res);
    }
    return res;
  }

  if (action === "getDashboard") {
    const dash = await callApiGet({
      action: "getDashboard",
      user_id: payload.user_id || ""
    });
    if (dash && dash.success && dash.user) {
      setCurrentUser(dash.user);
    }
    return dash;
  }

  if (action === "register") {
    await fetch(API_URL, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, payload })
    });

    for (let attempt = 0; attempt < 3; attempt++) {
      await sleep(attempt === 0 ? 1800 : 1600);
      try {
        const check = await callApiGet({
          action: "checkUser",
          email: payload.email || "",
          username: payload.username || ""
        });
        if (check && check.success && check.user_id) {
          setCurrentUser(check);
          return check;
        }
      } catch (e) {}
    }
    return {
      success: false,
      message: "Pendaftaran belum terkonfirmasi. Cek kembali apakah email/username IG sudah dipakai atau coba lagi."
    };
  }

  if (action === "updateProfile" || action === "addShoe") {
    if (!payload.user_id) {
      return { success: false, message: "user_id tidak ditemukan." };
    }

    const hasPhotoUpload = Boolean(payload.photoBase64 && /^data:image\//i.test(String(payload.photoBase64)));
    const prevUser = getCurrentUser() || {};
    const prevPhoto = String(prevUser.photo || "").startsWith("data:") ? "" : (prevUser.photo || "");
    let prevShoeCount = 0;

    if (action === "addShoe") {
      try {
        const initialDash = await callApiGet({ action: "getDashboard", user_id: payload.user_id });
        if (initialDash && initialDash.success && Array.isArray(initialDash.shoes)) {
          prevShoeCount = initialDash.shoes.length;
        }
      } catch (_) {}
    }

    await fetch(API_URL, {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action, payload })
    });

    const maxAttempts = hasPhotoUpload ? 4 : 2;
    let lastDash = null;
    let lastError = null;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      await sleep(attempt === 0 ? (hasPhotoUpload ? 3500 : 1800) : 2200);
      try {
        const dash = await callApiGet({
          action: "getDashboard",
          user_id: payload.user_id
        });
        if (dash && dash.success) {
          lastDash = dash;
          if (dash.user) {
            setCurrentUser(dash.user);
          }

          if (!hasPhotoUpload && action === "updateProfile") {
            return {
              success: true,
              photo: dash.user && dash.user.photo ? withCacheBust(dash.user.photo) : "",
              dashboard: dash
            };
          }

          if (action === "updateProfile") {
            const newPhoto = (dash.user && dash.user.photo) || "";
            if (newPhoto && newPhoto !== prevPhoto) {
              return {
                success: true,
                photo: withCacheBust(newPhoto),
                dashboard: dash
              };
            }
          }

          if (action === "addShoe") {
            const shoes = Array.isArray(dash.shoes) ? dash.shoes : [];
            const matchedShoe =
              shoes.find(
                (s) =>
                  String(s.model || "").trim() === String(payload.model || "").trim() &&
                  (!hasPhotoUpload || Boolean(s.photo_url))
              ) || (shoes.length > prevShoeCount ? shoes[0] : null);

            if (matchedShoe) {
              return {
                success: true,
                shoe_id: matchedShoe.shoe_id || "",
                photo_url: matchedShoe.photo_url ? withCacheBust(matchedShoe.photo_url) : "",
                dashboard: dash
              };
            }
          }
        }
      } catch (err) {
        lastError = err;
      }
    }

    if (lastDash && lastDash.success) {
      return {
        success: true,
        photo: lastDash.user && lastDash.user.photo ? withCacheBust(lastDash.user.photo) : "",
        dashboard: lastDash
      };
    }

    return {
      success: false,
      message: (lastDash && lastDash.message) || (lastError && lastError.message) || "Gagal memuat ulang data setelah penyimpanan."
    };
  }

  return { success: true };
}
