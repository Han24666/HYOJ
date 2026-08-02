/* ============================================================
 * 账号系统
 * 数据源：data/users.js（文件，所有浏览器共享） + 本地未同步账号（localStorage）
 * - 配置 GitHub 同步后，注册会直接提交账号到 data/users.js，跨浏览器生效
 * - 未配置时，注册保存在当前浏览器，页面会明确提示
 * 密码只保存哈希值。演示级方案，请勿用于对安全性要求高的场景。
 * ============================================================ */
"use strict";

window.OJ_AUTH = (() => {
  const LOCAL_KEY = "hyoj-users";
  const CACHE_KEY = "hyoj-users-latest";
  const SESSION_KEY = "hyoj-session";
  // 管理员名单：这些用户名的账号自动拥有管理员权限
  const ADMIN_NAMES = ["Han24666"];

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fileUsers() {
    return (window.OJ_DATA && window.OJ_DATA.users) || {};
  }

  function getLocalUsers() {
    try {
      return JSON.parse(localStorage.getItem(LOCAL_KEY)) || {};
    } catch (e) {
      return {};
    }
  }

  function setLocalUsers(u) {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(u));
  }

  function clearLocalUsers() {
    localStorage.removeItem(LOCAL_KEY);
  }

  function getUsersCache() {
    try {
      const c = JSON.parse(localStorage.getItem(CACHE_KEY));
      return (c && typeof c === "object" && !Array.isArray(c)) ? c : {};
    } catch (e) {
      return {};
    }
  }

  function setUsersCache(u) {
    localStorage.setItem(CACHE_KEY, JSON.stringify(u));
  }

  // 全部账号 = 数据文件账号 + 最近一次从仓库拉取的账号 + 本地未同步账号（后者优先）
  function getAllUsers() {
    return Object.assign({}, fileUsers(), getUsersCache(), getLocalUsers());
  }

  // 登录前刷新：从 GitHub 拉取最新账号并缓存（失败时静默使用已有数据）
  async function refreshLatestUsers() {
    const sync = window.OJ_SYNC;
    if (!sync || !sync.fetchLatestUsers) return null;
    try {
      const latest = await sync.fetchLatestUsers();
      if (latest) {
        setUsersCache(latest);
        if (window.OJ_DATA) {
          window.OJ_DATA.users = Object.assign({}, fileUsers(), latest);
        }
        return latest;
      }
    } catch (e) { /* 忽略，使用已有数据 */ }
    return null;
  }

  // 密码哈希：优先 SHA-256，不可用时降级为简单哈希
  async function hashPassword(pw) {
    const salted = "hyoj::" + pw;
    try {
      if (window.crypto && crypto.subtle && crypto.subtle.digest) {
        const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(salted));
        return "s:" + Array.from(new Uint8Array(buf))
          .map(b => b.toString(16).padStart(2, "0"))
          .join("");
      }
    } catch (e) { /* 降级到下面的简单哈希 */ }

    let h = 5381;
    for (let i = 0; i < salted.length; i++) {
      h = ((h << 5) + h + salted.charCodeAt(i)) >>> 0;
    }
    return "f:" + h.toString(16);
  }

  function currentUser() {
    return localStorage.getItem(SESSION_KEY) || "";
  }

  // 是否为管理员（管理员名单内的账号自动补上管理员角色）
  function isAdmin() {
    const name = currentUser();
    if (!name) return false;
    const users = getAllUsers();
    const u = users[name];
    if (!u) return false;
    if (ADMIN_NAMES.indexOf(name) !== -1 && u.role !== "admin") {
      u.role = "admin";
      setLocalUsers(users);
    }
    return u.role === "admin";
  }

  async function register(username, password) {
    const name = (username || "").trim();
    if (window.OJ_STORE && window.OJ_STORE.getSettings && window.OJ_STORE.getSettings().allowRegister === false) {
      return { ok: false, msg: "当前不允许注册，请联系管理员开通" };
    }
    if (!/^[A-Za-z0-9_\u4e00-\u9fa5]{2,20}$/.test(name)) {
      return { ok: false, msg: "用户名需为 2~20 位的中文、字母、数字或下划线" };
    }
    if (!password || password.length < 4) {
      return { ok: false, msg: "密码至少需要 4 位" };
    }

    const users = getAllUsers();
    if (users[name]) {
      return { ok: false, msg: "该用户名已被注册" };
    }

    const newUser = {
      pass: await hashPassword(password),
      role: ADMIN_NAMES.indexOf(name) !== -1 ? "admin" : "user",
      createdAt: Date.now()
    };
    const updated = Object.assign({}, users, { [name]: newUser });

    const sync = window.OJ_SYNC;
    // 本地服务器模式：直接写入仓库 data/users.js
    if (sync && sync.isLocalMode()) {
      try {
        await sync.saveLocalFile("data/users.js", sync.usersFileContent(updated));
        window.OJ_DATA = window.OJ_DATA || {};
        window.OJ_DATA.users = updated;
        clearLocalUsers();
        localStorage.setItem(SESSION_KEY, name);
        return { ok: true, synced: true, local: true };
      } catch (e) {
        return { ok: false, msg: "本地保存失败，注册未完成：" + e.message };
      }
    }
    // 配置了 GitHub 同步 → 提交账号到 data/users.js
    if (sync && sync.isConfigured()) {
      try {
        const result = await sync.commitUsers(
          { [name]: newUser },
          "HYOJ: register " + name
        );
        if (result.conflict) {
          return { ok: false, msg: "该用户名已被注册（仓库最新数据中已存在）" };
        }
        window.OJ_DATA = window.OJ_DATA || {};
        window.OJ_DATA.users = result.merged;
        setUsersCache(result.merged);
        clearLocalUsers();
        localStorage.setItem(SESSION_KEY, name);
        return { ok: true, synced: true };
      } catch (e) {
        // 并发提交可能已经成功：检查仓库最新数据，避免误报失败
        try {
          const latest = await sync.fetchLatestUsers();
          if (latest && latest[name]) {
            return { ok: false, msg: "该用户名刚刚已注册成功（存在并发提交），请直接尝试登录" };
          }
        } catch (e2) { /* 忽略 */ }
        return { ok: false, msg: "GitHub 同步失败，注册未完成：" + e.message };
      }
    }

    setLocalUsers(updated);
    localStorage.setItem(SESSION_KEY, name);
    return { ok: true, synced: false };
  }

  async function login(username, password) {
    const name = (username || "").trim();
    await refreshLatestUsers();
    const user = getAllUsers()[name];
    if (!user || user.pass !== await hashPassword(password)) {
      return { ok: false, msg: "用户名或密码错误" };
    }
    localStorage.setItem(SESSION_KEY, name);
    return { ok: true };
  }

  function logout() {
    localStorage.removeItem(SESSION_KEY);
  }

  // 合并提交成功后统一刷新内存/缓存/覆盖层
  function applyMergedUsers(merged) {
    window.OJ_DATA = window.OJ_DATA || {};
    window.OJ_DATA.users = merged;
    setUsersCache(merged);
    clearLocalUsers();
  }

  /* ---- 管理后台的账号管理 ---- */
  async function addUser(username, password, role) {
    const name = (username || "").trim();
    if (!/^[A-Za-z0-9_\u4e00-\u9fa5]{2,20}$/.test(name)) {
      return { ok: false, msg: "用户名需为 2~20 位的中文、字母、数字或下划线" };
    }
    if (!password || password.length < 4) {
      return { ok: false, msg: "密码至少需要 4 位" };
    }
    if (getAllUsers()[name]) {
      return { ok: false, msg: "该用户名已存在" };
    }
    const sync = window.OJ_SYNC;
    if (!sync) return { ok: false, msg: "同步模块不可用" };
    const newUser = {
      pass: await hashPassword(password),
      role: role === "admin" ? "admin" : "user",
      createdAt: Date.now()
    };
    try {
      const result = await sync.commitUsersWith(current => Object.assign({}, current, { [name]: newUser }), "HYOJ: add user " + name);
      if (result.unchanged) return { ok: false, msg: "用户未变更" };
      applyMergedUsers(result.merged);
      return { ok: true };
    } catch (e) {
      return { ok: false, msg: "保存失败：" + e.message };
    }
  }

  async function setUserRole(name, role) {
    const sync = window.OJ_SYNC;
    if (!sync) return { ok: false, msg: "同步模块不可用" };
    const nextRole = role === "admin" ? "admin" : "user";
    try {
      const result = await sync.commitUsersWith(current => {
        if (!current[name]) return null;
        return Object.assign({}, current, { [name]: Object.assign({}, current[name], { role: nextRole }) });
      }, "HYOJ: set role " + name + " -> " + nextRole);
      if (result.unchanged) return { ok: false, msg: "用户不存在" };
      applyMergedUsers(result.merged);
      return { ok: true };
    } catch (e) {
      return { ok: false, msg: "保存失败：" + e.message };
    }
  }

  async function setUserPassword(name, password) {
    if (!password || password.length < 4) {
      return { ok: false, msg: "密码至少需要 4 位" };
    }
    const sync = window.OJ_SYNC;
    if (!sync) return { ok: false, msg: "同步模块不可用" };
    try {
      const pass = await hashPassword(password);
      const result = await sync.commitUsersWith(current => {
        if (!current[name]) return null;
        return Object.assign({}, current, { [name]: Object.assign({}, current[name], { pass: pass }) });
      }, "HYOJ: reset password " + name);
      if (result.unchanged) return { ok: false, msg: "用户不存在" };
      applyMergedUsers(result.merged);
      return { ok: true };
    } catch (e) {
      return { ok: false, msg: "保存失败：" + e.message };
    }
  }

  async function removeUser(name) {
    const sync = window.OJ_SYNC;
    if (!sync) return { ok: false, msg: "同步模块不可用" };
    try {
      const result = await sync.commitUsersWith(current => {
        if (!current[name]) return null;
        const next = Object.assign({}, current);
        delete next[name];
        return next;
      }, "HYOJ: remove user " + name);
      if (result.unchanged) return { ok: false, msg: "用户不存在" };
      applyMergedUsers(result.merged);
      return { ok: true };
    } catch (e) {
      return { ok: false, msg: "保存失败：" + e.message };
    }
  }

  // 同步成功后：文件数据更新为当前账号集合
  function markSynced() {
    const merged = getAllUsers();
    window.OJ_DATA = window.OJ_DATA || {};
    window.OJ_DATA.users = merged;
    setUsersCache(merged);
    clearLocalUsers();
  }

  // 导入账号数据文件内容（替换当前运行时数据）
  function importUsers(users) {
    if (!users || typeof users !== "object" || Array.isArray(users)) {
      throw new Error("导入内容不是账号对象");
    }
    window.OJ_DATA = window.OJ_DATA || {};
    window.OJ_DATA.users = users;
    setUsersCache(users);
    clearLocalUsers();
  }

  // 顶部导航栏显示登录状态
  function initHeader() {
    const box = document.getElementById("user-box");
    if (!box) return;
    const sub = document.querySelector(".brand-sub");
    if (sub && window.OJ_SYNC && window.OJ_SYNC.isLocalMode && window.OJ_SYNC.isLocalMode()) {
      sub.textContent += " · 本地模式";
    }
    const name = currentUser();
    if (name) {
      box.innerHTML =
        "<span class='user-name'>你好，" + esc(name) + "</span>" +
        (isAdmin() ? "<a href='admin.html'>管理后台</a>" : "") +
        "<a href='#' data-action='logout'>退出</a>";
    } else {
      const allowRegister = !window.OJ_STORE || !window.OJ_STORE.getSettings || window.OJ_STORE.getSettings().allowRegister !== false;
      box.innerHTML = "<a href='login.html'>登录</a>" +
        (allowRegister ? "<a href='register.html'>注册</a>" : "");
    }
  }

  document.addEventListener("click", e => {
    const el = e.target.closest ? e.target.closest("[data-action='logout']") : null;
    if (!el) return;
    e.preventDefault();
    logout();
    location.reload();
  });

  // 登录 / 注册表单页逻辑
  function getReturnUrl() {
    const r = new URLSearchParams(location.search).get("return");
    return r && r.indexOf("://") === -1 ? r : "index.html";
  }

  function bindForms() {
    const loginForm = document.getElementById("login-form");
    if (loginForm) {
      const btn = loginForm.querySelector("button[type='submit']");
      loginForm.addEventListener("submit", async e => {
        e.preventDefault();
        const errEl = document.getElementById("form-error");
        errEl.hidden = true;
        if (btn) btn.disabled = true; // 防止重复点击
        try {
          const res = await login(
            document.getElementById("username").value,
            document.getElementById("password").value
          );
          if (!res.ok) {
            errEl.textContent = res.msg;
            errEl.hidden = false;
            return;
          }
          location.href = getReturnUrl();
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    const regForm = document.getElementById("register-form");
    if (regForm) {
      const btn = regForm.querySelector("button[type='submit']");
      const closedEl = document.getElementById("register-closed");
      if (closedEl && window.OJ_STORE && window.OJ_STORE.getSettings && window.OJ_STORE.getSettings().allowRegister === false) {
        closedEl.hidden = false;
        regForm.hidden = true;
      }
      regForm.addEventListener("submit", async e => {
        e.preventDefault();
        const errEl = document.getElementById("form-error");
        errEl.hidden = true;
        const username = document.getElementById("username").value;
        const password = document.getElementById("password").value;
        const confirmPw = document.getElementById("confirm-password").value;

        if (password !== confirmPw) {
          errEl.textContent = "两次输入的密码不一致";
          errEl.hidden = false;
          return;
        }
        if (btn) btn.disabled = true; // 防止重复点击
        try {
          const res = await register(username, password);
          if (!res.ok) {
            errEl.textContent = res.msg;
            errEl.hidden = false;
            return;
          }
          if (res.synced === false) {
            alert("注册成功，但未配置 GitHub 同步，账号仅保存在当前浏览器（换浏览器需重新注册）。");
          }
          location.href = getReturnUrl();
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    initHeader();
    bindForms();
    refreshLatestUsers(); // 后台刷新账号，尽量不等 Pages 重建
  });

  return {
    register: register,
    login: login,
    logout: logout,
    currentUser: currentUser,
    isAdmin: isAdmin,
    getAllUsers: getAllUsers,
    addUser: addUser,
    setUserRole: setUserRole,
    setUserPassword: setUserPassword,
    removeUser: removeUser,
    importUsers: importUsers,
    markSynced: markSynced,
    initHeader: initHeader
  };
})();
