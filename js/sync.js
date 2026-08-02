/* ============================================================
 * GitHub 同步：把数据文件提交回仓库，实现跨浏览器、跨设备共享
 * - 数据保存在 data/problems.js 和 data/users.js
 * - 配置一次仓库 + Token 后，后台的保存/删除、注册账号都会自动提交
 * - 提交后 GitHub Pages 约 1~3 分钟自动重建，所有访问者看到新数据
 * ============================================================ */
"use strict";

window.OJ_SYNC = (() => {
  const SETTINGS_KEY = "hyoj-github-settings";
  const API_BASE = "https://api.github.com";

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

  // 解析导出的数据文件内容（用于导入）
  function parseDataFile(text) {
    const m = text.match(/=\s*(\[[\s\S]*\]|\{[\s\S]*\})\s*;?\s*$/);
    if (!m) throw new Error("无法识别数据文件格式");
    return JSON.parse(m[1]);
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

  // 提交单个文件到仓库（文件存在则更新，不存在则新建）
  async function commitFile(path, content, message) {
    const s = getSettings();
    const apiPath = "/repos/" + s.owner + "/" + s.repo + "/contents/" + path;
    let sha = null;
    const getRes = await request("GET", apiPath + "?ref=" + encodeURIComponent(s.branch));
    if (getRes.ok && getRes.data && getRes.data.sha) sha = getRes.data.sha;

    const payload = {
      message: message,
      branch: s.branch,
      content: btoa(unescape(encodeURIComponent(content)))
    };
    if (sha) payload.sha = sha;

    const putRes = await request("PUT", apiPath, JSON.stringify(payload));
    if (!putRes.ok) {
      throw new Error(
        "GitHub 提交失败 (HTTP " + putRes.status + "): " +
        ((putRes.data && putRes.data.message) || "未知错误")
      );
    }
    return putRes.data;
  }

  // 同步全部数据文件
  async function syncAll(problems, users) {
    const r1 = await commitFile("data/problems.js", problemsFileContent(problems), "HYOJ: sync problems");
    const r2 = await commitFile("data/users.js", usersFileContent(users), "HYOJ: sync users");
    return [r1, r2];
  }

  return {
    getSettings: getSettings,
    saveSettings: saveSettings,
    isConfigured: isConfigured,
    isLocalMode: isLocalMode,
    saveLocalFile: saveLocalFile,
    problemsFileContent: problemsFileContent,
    usersFileContent: usersFileContent,
    parseDataFile: parseDataFile,
    commitFile: commitFile,
    syncAll: syncAll
  };
})();
