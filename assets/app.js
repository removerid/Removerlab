// Ganti nilai API_URL di bawah ini dengan URL Web App hasil deploy Google Apps Script kamu
const API_URL = "GANTI_DENGAN_URL_WEB_APP_APPS_SCRIPT_KAMU";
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
  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(userObj));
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
  reader.onload = function (e) {
    const img = new Image();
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

async function callApi(action, payload = {}) {
  if (!API_URL || API_URL.indexOf("GANTI_DENGAN_URL") === 0) {
    return {
      success: false,
      message: "URL Web App Apps Script belum diisi di assets/app.js."
    };
  }

  const response = await fetch(API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, payload })
  });

  if (!response.ok) {
    throw new Error("HTTP status " + response.status);
  }

  return await response.json();
}
