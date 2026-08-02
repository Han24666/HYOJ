/* ============================================================
 * GitHub 同步：把数据文件提交回仓库，实现跨浏览器、跨设备共享
 *
 * - 数据保存在 data/problems.js 和 data/users.js
 * - 提交前先读取仓库最新内容再合并，避免"过期页面覆盖新数据"
 * - 遇到 409（文件被并发更新，版本号不匹配）自动重新读取并重试
 * - 提交后 GitHub Pages 约 1~3 分钟自动重建，所有访问者看到新数据
 * ============================================================ */
"use strict";

window.OJ_SYNC = (() => {
  const SETTINGS_KEY = "hyoj-github-settings";
  const API_BASE = "https://api.github.com";
  const MAX_RETRY = 5;
  const RETRY_DELAY_MS = 500;

  function sleep(ms) {
    return new Promise(r => setTimeout(r, ms));
  }

  function getSettings() {
    try {
      return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || null;
    } catch (e) {
      return null;
    }
  }

  function saveSettings(s) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
  }

  function isConfigured() {
    const s = getSettings();
    return !!(s && s.owner && s.repo && s.branch && s.token);
  }

  // 是否运行在本机服务器（localhost）下：此时数据直接写入仓库中的文件
  function isLocalMode() {
    const h = location.hostname;
    return (location.protocol === "http:" || location.protocol === "https:") &&
      (h === "localhost" || h === "127.0.0.1" || h === "::1");
  }

  // 通过本地服务器把数据文件保存到仓库（仅本地模式可用）
  async function saveLocalFile(pathInRepo, content) {
    if (!isLocalMode()) throw new Error("当前不是本地服务器模式");
    const name = pathInRepo.split("/").pop().replace(/\.js$/, "");
    if (name !== "problems" && name !== "users") throw new Error("不支持的保存路径");
    const res = await fetch("/api/data/" + name, {
      method: "POST",
      headers: { "Content-Type": "text/plain; charset=utf-8" },
      body: content
    });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error("本地保存失败（HTTP " + res.status + "）" + text.slice(0, 200));
    }
    return true;
  }

  // 生成 data/problems.js 文件内容
  function problemsFileContent(problems) {
    return (
      "/* 数据文件：题目（含测试点）\n" +
      " * 可在管理后台添加/删除，或手动编辑本文件后推送到 GitHub。\n" +
      " * 配置 GitHub 同步后，后台的改动会自动提交到本文件。 */\n" +
      "window.OJ_DATA = window.OJ_DATA || {};\n" +
      "window.OJ_DATA.problems = " + JSON.stringify(problems, null, 2) + ";\n"
    );
  }

  // 生成 data/users.js 文件内容
  function usersFileContent(users) {
    return (
      "/* 数据文件：账号\n" +
      " * 格式：{ 用户名: { pass: \"密码哈希\", role: \"admin|user\", createdAt: 时间戳 } }\n" +
      " * 可在注册页面注册，或在管理后台通过 GitHub 同步更新本文件。 */\n" +
      "window.OJ_DATA = window.OJ_DATA || {};\n" +
      "window.OJ_DATA.users = " + JSON.stringify(users, null, 2) + ";\n"
    );
  }

  // 生成 data/announcements.js 文件内容
  function announcementsFileContent(list) {
    return (
      "/* 数据文件：公告\n" +
      " * 可在管理后台添加/编辑/删除，或手动编辑本文件后推送到 GitHub。 */\n" +
      "window.OJ_DATA = window.OJ_DATA || {};\n" +
      "window.OJ_DATA.announcements = " + JSON.stringify(list, null, 2) + ";\n"
    );
  }

  // 生成 data/settings.js 文件内容
  function settingsFileContent(s) {
    return (
      "/* 数据文件：系统设置\n" +
      " * 可在管理后台修改，或手动编辑本文件后推送到 GitHub。 */\n" +
      "window.OJ_DATA = window.OJ_DATA || {};\n" +
      "window.OJ_DATA.settings = " + JSON.stringify(s, null, 2) + ";\n"
    );
  }

  // 解析导出的数据文件内容（用于导入）
  function parseDataFile(text) {
    const m = text.match(/=\s*(\[[\s\S]*\]|\{[\s\S]*\})\s*;?\s*$/);
    if (!m) throw new Error("无法识别数据文件格式");
    return JSON.parse(m[1]);
  }

  function decodeBase64(s) {
    const bin = atob(s);
    const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    return new TextDecoder("utf-8").decode(bytes);
  }

  async function request(method, path, body) {
    const s = getSettings();
    const headers = {
      Accept: "application/vnd.github+json",
      "Content-Type": "application/json",
      "User-Agent": "HYOJ"
    };
    if (s && s.token) headers.Authorization = "Bearer " + s.token;
    const res = await fetch(API_BASE + path, {
      method: method,
      headers: headers,
      body: body ? body : undefined
    });
    let data = null;
    const text = await res.text();
    if (text) {
      try { data = JSON.parse(text); } catch (e) { /* 忽略 */ }
    }
    return { ok: res.ok, status: res.status, data: data };
  }

  // 读取仓库文件的最新内容
  async function getFile(path) {
    const s = getSettings();
    const apiPath = "/repos/" + s.owner + "/" + s.repo + "/contents/" + path;
    const res = await request("GET", apiPath + "?ref=" + encodeURIComponent(s.branch));
    if (res.status === 404) return { exists: false };
    if (!res.ok) {
      throw new Error(
        "读取仓库文件失败 (HTTP " + res.status + "): " +
        ((res.data && res.data.message) || "未知错误")
      );
    }
    return {
      exists: true,
      sha: res.data.sha,
      text: res.data.encoding === "base64" ? decodeBase64(res.data.content) : (res.data.content || "")
    };
  }

  // 写入文件（带 sha 乐观锁；GitHub 用它检测并发更新）
  async function putFile(path, content, sha, message) {
    const s = getSettings();
    const apiPath = "/repos/" + s.owner + "/" + s.repo + "/contents/" + path;
    const payload = {
      message: message,
      branch: s.branch,
      content: btoa(unescape(encodeURIComponent(content)))
    };
    if (sha) payload.sha = sha;
    const res = await request("PUT", apiPath, JSON.stringify(payload));
    if (!res.ok) {
      const err = new Error(
        "GitHub 提交失败 (HTTP " + res.status + "): " +
        ((res.data && res.data.message) || "未知错误")
      );
      err.status = res.status;
      throw err;
    }
    return res.data;
  }

  // 通用提交：409（文件刚被并发更新）时重新读取最新版本后重试
  async function commitFile(path, content, message) {
    const latest = await getFile(path);
    let sha = latest.exists ? latest.sha : null;
    for (let i = 0; ; i++) {
      try {
        return await putFile(path, content, sha, message);
      } catch (e) {
        if (e.status !== 409 || i >= MAX_RETRY) throw e;
        const again = await getFile(path);
        sha = again.exists ? again.sha : null;
        await sleep(RETRY_DELAY_MS);
      }
    }
  }

  // 合并提交题目：以仓库最新内容为基础应用变更（add / remove），防止覆盖并发改动
  async function commitProblems(opts, message) {
    let attempts = 0;
    for (;;) {
      const latest = await getFile("data/problems.js");
      let current = [];
      if (latest.exists) {
        try {
          const parsed = parseDataFile(latest.text);
          if (Array.isArray(parsed)) current = parsed;
        } catch (e) { /* 文件损坏时从空列表开始 */ }
      }
      if (opts.add) {
        const idx = current.findIndex(p => p.id === opts.add.id);
        current = idx === -1
          ? current.concat([opts.add])
          : current.map(p => (p.id === opts.add.id ? opts.add : p));
      }
      if (opts.remove) current = current.filter(p => p.id !== opts.remove);
      try {
        await putFile(
          "data/problems.js",
          problemsFileContent(current),
          latest.exists ? latest.sha : null,
          message
        );
        return current;
      } catch (e) {
        if (e.status !== 409 || attempts >= MAX_RETRY) throw e;
        attempts++;
        await sleep(RETRY_DELAY_MS);
      }
    }
  }

  // 合并提交账号：以仓库最新 users.js 为基础加入新账号
  // 若最新文件里已存在同名账号，返回 { conflict: 用户名 }
  async function commitUsers(newUserMap, message) {
    const names = Object.keys(newUserMap);
    let attempts = 0;
    for (;;) {
      const latest = await getFile("data/users.js");
      let current = {};
      if (latest.exists) {
        try {
          const parsed = parseDataFile(latest.text);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) current = parsed;
        } catch (e) { /* 忽略 */ }
      }
      for (const n of names) {
        if (current[n]) return { conflict: n };
      }
      const merged = Object.assign({}, current, newUserMap);
      try {
        await putFile(
          "data/users.js",
          usersFileContent(merged),
          latest.exists ? latest.sha : null,
          message
        );
        return { merged: merged };
      } catch (e) {
        if (e.status !== 409 || attempts >= MAX_RETRY) throw e;
        attempts++;
        await sleep(RETRY_DELAY_MS);
      }
    }
  }

  // 拉取仓库里最新的数据文件（登录前刷新用，避免页面数据过期）
  // 优先用 raw 免 Token 地址（所有访客都可用），失败时回退到 API
  async function fetchLatestData(fileName, expectArray) {
    const s = getSettings();
    const repoCfg = (window.OJ_CONFIG && window.OJ_CONFIG.repo) || {};
    const owner = (s && s.owner) || repoCfg.owner;
    const repo = (s && s.repo) || repoCfg.repo;
    const branch = (s && s.branch) || repoCfg.branch || "main";
    if (!owner || !repo) return null;
    const path = "data/" + fileName;

    try {
      const url = "https://raw.githubusercontent.com/" + owner + "/" + repo + "/" +
        encodeURIComponent(branch) + "/" + path;
      const res = await fetch(url);
      if (res.ok) {
        const parsed = parseDataFile(await res.text());
        if (expectArray ? Array.isArray(parsed) : (parsed && typeof parsed === "object" && !Array.isArray(parsed))) return parsed;
      }
    } catch (e) { /* 继续尝试 API */ }

    if (s && s.token) {
      try {
        const latest = await getFile(path);
        if (latest.exists) {
          const parsed = parseDataFile(latest.text);
          if (expectArray ? Array.isArray(parsed) : (parsed && typeof parsed === "object" && !Array.isArray(parsed))) return parsed;
        }
      } catch (e) { /* 忽略 */ }
    }
    return null;
  }

  async function fetchLatestUsers() {
    return fetchLatestData("users.js", false);
  }

  async function fetchLatestAnnouncements() {
    return fetchLatestData("announcements.js", true);
  }

  async function fetchLatestSettings() {
    return fetchLatestData("settings.js", false);
  }

  // 通用账号变更：读取仓库最新账号 → 应用变更函数 → 提交（含 409 重试）
  // applyFn(current) 返回新账号对象；返回 null 表示无需改动
  async function commitUsersWith(applyFn, message) {
    let attempts = 0;
    for (;;) {
      const latest = await getFile("data/users.js");
      let current = {};
      if (latest.exists) {
        try {
          const parsed = parseDataFile(latest.text);
          if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) current = parsed;
        } catch (e) { /* 忽略 */ }
      }
      const next = applyFn(current);
      if (!next) return { merged: current, unchanged: true };
      try {
        await putFile(
          "data/users.js",
          usersFileContent(next),
          latest.exists ? latest.sha : null,
          message
        );
        return { merged: next };
      } catch (e) {
        if (e.status !== 409 || attempts >= MAX_RETRY) throw e;
        attempts++;
        await sleep(RETRY_DELAY_MS);
      }
    }
  }

  // 立即同步全部数据文件
  async function syncAll(problems, users, announcements, settings) {
    const r1 = await commitFile("data/problems.js", problemsFileContent(problems), "HYOJ: sync problems");
    const r2 = await commitFile("data/users.js", usersFileContent(users), "HYOJ: sync users");
    const r3 = await commitFile("data/announcements.js", announcementsFileContent(announcements || []), "HYOJ: sync announcements");
    const r4 = await commitFile("data/settings.js", settingsFileContent(settings || {}), "HYOJ: sync settings");
    return [r1, r2, r3, r4];
  }

  return {
    getSettings: getSettings,
    saveSettings: saveSettings,
    isConfigured: isConfigured,
    isLocalMode: isLocalMode,
    saveLocalFile: saveLocalFile,
    problemsFileContent: problemsFileContent,
    usersFileContent: usersFileContent,
    announcementsFileContent: announcementsFileContent,
    settingsFileContent: settingsFileContent,
    parseDataFile: parseDataFile,
    commitFile: commitFile,
    commitProblems: commitProblems,
    commitUsers: commitUsers,
    commitUsersWith: commitUsersWith,
    fetchLatestUsers: fetchLatestUsers,
    fetchLatestAnnouncements: fetchLatestAnnouncements,
    fetchLatestSettings: fetchLatestSettings,
    syncAll: syncAll
  };
})();
