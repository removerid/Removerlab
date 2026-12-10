<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Masuk / Daftar - Remove Laboratory</title>
<style>
  *{margin:0;padding:0;box-sizing:border-box;font-family:Inter,Arial,sans-serif}
  body{background:#0a0a0a;color:#fff;min-height:100vh}
  a{color:inherit;text-decoration:none}
  .container{max-width:1100px;margin:auto;padding:0 20px}
  header{background:#0a0a0a;border-bottom:1px solid #222;position:sticky;top:0;z-index:10}
  .nav{display:flex;align-items:center;justify-content:space-between;height:84px}
  .logo-img{height:68px;width:auto;display:block;object-fit:contain}
  .logo-fallback{font-size:20px;font-weight:900;letter-spacing:-1px;line-height:1;color:#fff;display:none}
  .btn{background:#fff;color:#000;padding:11px 20px;border-radius:100px;font-weight:800;font-size:14px;border:1px solid #fff;cursor:pointer;display:inline-block;text-align:center}
  .btn-black{background:#000;color:#fff;border:1px solid #000}
  .login-wrap{max-width:480px;margin:40px auto 60px;padding:0 20px}
  .login-card{background:#fff;color:#000;border-radius:24px;padding:28px}
  .login-card h1{font-size:28px;letter-spacing:-1px;margin-bottom:6px}
  .login-card p{font-size:13px;color:#777;line-height:1.5;margin-bottom:20px}
  .tabs{display:flex;background:#f4f4f4;border-radius:100px;padding:4px;margin-bottom:22px}
  .tab{flex:1;padding:11px;border-radius:100px;border:0;background:transparent;font-weight:800;cursor:pointer;font-size:14px}
  .tab.active{background:#000;color:#fff}
  label{font-size:12px;font-weight:700;display:block;margin-bottom:6px}
  input{width:100%;padding:13px 14px;border:1px solid #ddd;border-radius:12px;margin-bottom:12px;font-size:14px;outline:none;background:#fff}
  input:focus{border-color:#000}
  .hint{font-size:11px;color:#888;margin:-8px 0 12px}
  .hint a{color:#000;font-weight:700;text-decoration:underline}
  .success{background:#000;color:#fff;padding:12px;border-radius:12px;font-size:13px;display:none;margin-bottom:12px;line-height:1.5}
  .error{background:#ffe8e8;color:#a00;padding:12px;border-radius:12px;font-size:13px;display:none;margin-bottom:12px;line-height:1.5}
  .divider{text-align:center;font-size:12px;color:#999;margin:16px 0}
  .back{font-size:13px;color:#aaa;text-align:center;display:block;margin-top:18px;text-decoration:underline;cursor:pointer}
  footer{border-top:1px solid #222;padding:24px 0;font-size:13px;color:#aaa}
  .foot{display:flex;justify-content:space-between;flex-wrap:wrap;gap:12px}
  @media(max-width:700px){.logo-img{height:54px}.nav{height:76px}}
</style>
</head>
<body>
<header>
  <div class="container nav">
    <a href="index.html" style="display:flex;align-items:center">
      <img id="mainLogo" src="assets/logo-putih-no-background.webp" class="logo-img" alt="Remove Laboratory">
      <div id="logoText" class="logo-fallback">Remove •<br><span style="font-size:11px;letter-spacing:3px">LABORATORY</span></div>
    </a>
    <a href="index.html" class="btn">← Kembali ke Beranda</a>
  </div>
</header>

<div class="login-wrap">
  <div class="login-card">
    <h1 id="title">Selamat Datang 👋</h1>
    <p id="subtitle">Masuk untuk lihat sepatu kamu dan history treatment di Remove Laboratory.</p>
    <div class="tabs">
      <button type="button" class="tab active" id="tabLogin" onclick="switchTab('login')">Masuk</button>
      <button type="button" class="tab" id="tabRegister" onclick="switchTab('register')">Daftar</button>
    </div>
    <div id="msgSuccess" class="success"></div>
    <div id="msgError" class="error"></div>

    <div id="formLogin">
      <label>Email</label>
      <input id="loginEmail" type="email" placeholder="andi@email.com">
      <label>Password</label>
      <input id="loginPass" type="password" placeholder="Password kamu">
      <button type="button" id="btnLoginSubmit" class="btn btn-black" style="width:100%;padding:14px" onclick="doLogin()">Masuk →</button>
      <div class="divider">Belum punya akun?</div>
      <button type="button" class="btn" style="width:100%;background:#f4f4f4;border:1px solid #ddd" onclick="switchTab('register')">Buat Akun Baru</button>
    </div>

    <div id="formRegister" style="display:none">
      <label>Username IG Kamu</label>
      <input id="regUsername" placeholder="contoh: andi.lombok" oninput="previewIG()">
      <div class="hint">Nanti profil kamu akan terhubung ke: <a href="https://www.instagram.com/" id="igPreviewLink" target="_blank" rel="noopener noreferrer">instagram.com/</a></div>
      <label>Nama Lengkap</label>
      <input id="regName" placeholder="Andi">
      <label>Email</label>
      <input id="regEmail" type="email" placeholder="andi@email.com">
      <label>No WA / Phone</label>
      <input id="regPhone" placeholder="088219502862">
      <label>Kota / City</label>
      <input id="regCity" placeholder="Mataram">
      <label>Password</label>
      <input id="regPass" type="password" placeholder="Minimal 6 karakter">
      <button type="button" id="btnRegSubmit" class="btn btn-black" style="width:100%;padding:14px" onclick="doRegister()">Daftar Akun →</button>
      <div class="divider">Sudah punya akun?</div>
      <button type="button" class="btn" style="width:100%;background:#f4f4f4;border:1px solid #ddd" onclick="switchTab('login')">Masuk Aja</button>
    </div>

    <a class="back" href="index.html">← Kembali ke Beranda tanpa login</a>
  </div>
  <p style="text-align:center;font-size:12px;color:#777;margin-top:16px;line-height:1.5">Username yang kamu isi adalah username Instagram kamu,<br>biar admin bisa langsung cek IG kamu.<br>Butuh bantuan? WA <a href="https://wa.me/6288219502862" target="_blank" rel="noopener noreferrer" style="color:#fff;font-weight:700">088219502862</a> • IG <a href="https://www.instagram.com/removerlab" target="_blank" rel="noopener noreferrer" style="color:#fff;font-weight:700;text-decoration:underline">@removerlab</a></p>
</div>

<footer>
  <div class="container foot">
    <div><b style="color:#fff">Remove • LABORATORY</b><br>Cuci & perawatan sepatu - Mataram, Lombok</div>
    <div>WA: <a href="https://wa.me/6288219502862" target="_blank" rel="noopener noreferrer" style="color:#fff;font-weight:700">088219502862</a> • IG: <a href="https://www.instagram.com/removerlab" target="_blank" rel="noopener noreferrer" style="color:#fff;font-weight:700;text-decoration:underline">@removerlab</a></div>
  </div>
</footer>

<script src="assets/app.js"></script>
<script>
  initLogo();
  let mode = "login";

  function previewIG() {
    const clean = document.getElementById("regUsername").value.trim().replace(/^@+/, "").replace(/\s+/g, "").toLowerCase();
    const link = document.getElementById("igPreviewLink");
    link.textContent = "instagram.com/" + clean;
    link.href = clean ? "https://www.instagram.com/" + encodeURIComponent(clean) : "https://www.instagram.com/";
  }

  function switchTab(m) {
    mode = m;
    document.getElementById("tabLogin").classList.toggle("active", m === "login");
    document.getElementById("tabRegister").classList.toggle("active", m === "register");
    document.getElementById("formLogin").style.display = m === "login" ? "block" : "none";
    document.getElementById("formRegister").style.display = m === "register" ? "block" : "none";
    document.getElementById("title").textContent = m === "login" ? "Selamat Datang 👋" : "Buat Akun Baru";
    document.getElementById("subtitle").textContent = m === "login"
      ? "Masuk untuk lihat sepatu kamu dan history treatment di Remove Laboratory."
      : "Isi Username IG kamu, biar langsung terhubung ke Instagram kamu.";
    hideMsg();
  }

  function showSuccess(txt) {
    const el = document.getElementById("msgSuccess");
    el.style.display = "block";
    el.textContent = txt;
    document.getElementById("msgError").style.display = "none";
  }

  function showError(txt) {
    const el = document.getElementById("msgError");
    el.style.display = "block";
    el.textContent = txt;
    document.getElementById("msgSuccess").style.display = "none";
  }

  function hideMsg() {
    document.getElementById("msgSuccess").style.display = "none";
    document.getElementById("msgError").style.display = "none";
  }

  async function doLogin() {
    const email = document.getElementById("loginEmail").value.trim();
    const pass = document.getElementById("loginPass").value;
    if (!email || !pass) return showError("Isi email dan password dulu ya");

    const btn = document.getElementById("btnLoginSubmit");
    btn.disabled = true;
    showSuccess("Sedang masuk...");

    try {
      const res = await callApi("login", { email, password: pass });
      if (res.success) {
        setCurrentUser(res);
        showSuccess("Login berhasil! Halo " + (res.name || res.username));
        setTimeout(goDashboard, 700);
      } else {
        showError(res.message || "Gagal login");
      }
    } catch (err) {
      showError("Error koneksi: " + err.message);
    } finally {
      btn.disabled = false;
    }
  }

  async function doRegister() {
    const payload = {
      username: document.getElementById("regUsername").value.trim(),
      name: document.getElementById("regName").value.trim(),
      email: document.getElementById("regEmail").value.trim(),
      phone: document.getElementById("regPhone").value.trim(),
      city: document.getElementById("regCity").value.trim(),
      password: document.getElementById("regPass").value
    };

    if (!payload.username || !payload.email || !payload.password) {
      return showError("Isi Username IG, email, password dulu ya");
    }
    if (payload.password.length < 6) {
      return showError("Password minimal 6 karakter");
    }

    const btn = document.getElementById("btnRegSubmit");
    btn.disabled = true;
    showSuccess("Sedang mendaftarkan akun...");

    try {
      const res = await callApi("register", payload);
      if (res.success && res.user_id) {
        setCurrentUser(res);
        showSuccess("Berhasil daftar! Mengarahkan ke Dashboard...");
        setTimeout(goDashboard, 700);
      } else if (res.success) {
        const verified = await callApiGet({
          action: "checkUser",
          email: payload.email,
          username: payload.username
        });
        if (verified && verified.success && verified.user_id) {
          setCurrentUser(verified);
          showSuccess("Berhasil daftar! Mengarahkan ke Dashboard...");
          setTimeout(goDashboard, 700);
        } else {
          showSuccess("Berhasil daftar! Silahkan masuk.");
          switchTab("login");
          document.getElementById("loginEmail").value = payload.email;
        }
      } else {
        showError(res.message || "Gagal mendaftar");
      }
    } catch (err) {
      showError("Error koneksi: " + err.message);
    } finally {
      btn.disabled = false;
    }
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Enter") {
      if (mode === "login") doLogin();
      else doRegister();
    }
  });

  const existingUser = getCurrentUser();
  if (existingUser && existingUser.user_id) {
    showSuccess("Kamu sudah login sebagai @" + existingUser.username + ", mengalihkan...");
    setTimeout(goDashboard, 600);
  }
</script>
</body>
</html>
