/* ============================================================
 * 数据存储：题目 / 公告 / 系统设置
 * 数据源：data/ 目录的数据文件 + 未同步的本地改动（localStorage）
 * - 本地服务器模式：改动直接写入仓库数据文件
 * - GitHub 模式：改动合并到仓库最新内容后提交
 * - 未配置任何同步：改动保存在浏览器本地覆盖层
 * ============================================================ */
"use strict";

window.OJ_STORE = (() => {
  const P_KEY = "hyoj-custom-problems";
  const P_MIG = "hyoj-problems-migrated-v2";
  const A_KEY = "hyoj-local-announcements";
  const S_KEY = "hyoj-local-settings";
  const A_CACHE = "hyoj-announcements-latest";

  /* ---------------- 通用工具 ---------------- */
  function readJson(key, fallback) {
    try {
      const v = JSON.parse(localStorage.getItem(key));
      return v === null || v === undefined ? fallback : v;
    } catch (e) {
      return fallback;
    }
  }

  function writeJson(key, v) {
    localStorage.setItem(key, JSON.stringify(v));
  }

  // 本地模式：直接写文件；GitHub 模式：全量提交（带 409 重试）
  async function persistFile(path, content, message) {
    const sync = window.OJ_SYNC;
    if (!sync) return { ok: true, synced: false };
    if (sync.isLocalMode()) {
      try {
        await sync.saveLocalFile(path, content);
        return { ok: true, synced: true, mode: "local" };
      } catch (e) {
        return { ok: true, synced: false, warning: e.message };
      }
    }
    if (sync.isConfigured()) {
      try {
        await sync.commitFile(path, content, message);
        return { ok: true, synced: true, mode: "github" };
      } catch (e) {
        return { ok: true, synced: false, warning: e.message };
      }
    }
    return { ok: true, synced: false };
  }

  /* ---------------- 题目 ---------------- */
  function fileProblems() {
    return (window.OJ_DATA && window.OJ_DATA.problems) || [];
  }

  function readProblemsOverlay() {
    const arr = readJson(P_KEY, []);
    return Array.isArray(arr) ? arr : [];
  }

  // 升级兼容：老版本浏览器里的题目合并进数据文件版本
  function ensureMigrated() {
    if (localStorage.getItem(P_MIG)) return;
    const legacy = readProblemsOverlay();
    if (legacy.length) {
      const ids = new Set(legacy.map(p => p.id));
      writeJson(P_KEY, fileProblems().filter(p => !ids.has(p.id)).concat(legacy));
    }
    localStorage.setItem(P_MIG, "1");
  }
  ensureMigrated();

  function getAllProblems() {
    const overlay = readProblemsOverlay();
    return overlay.length ? overlay : fileProblems();
  }

  function markProblemsSynced(list) {
    window.OJ_DATA = window.OJ_DATA || {};
    window.OJ_DATA.problems = list || getAllProblems();
    localStorage.removeItem(P_KEY);
  }

  async function syncProblemsIfConfigured(message, delta) {
    const sync = window.OJ_SYNC;
    if (!sync) return { ok: true, synced: false };
    if (sync.isLocalMode()) {
      try {
        await sync.saveLocalFile("data/problems.js", sync.problemsFileContent(getAllProblems()));
        markProblemsSynced();
        return { ok: true, synced: true, mode: "local" };
      } catch (e) {
        return { ok: true, synced: false, warning: e.message };
      }
    }
    if (sync.isConfigured()) {
      try {
        const merged = await sync.commitProblems(delta, message);
        markProblemsSynced(merged);
        return { ok: true, synced: true, mode: "github" };
      } catch (e) {
        return { ok: true, synced: false, warning: e.message };
      }
    }
    return { ok: true, synced: false };
  }

  async function addProblem(p) {
    writeJson(P_KEY, getAllProblems().concat([p]));
    return syncProblemsIfConfigured("HYOJ: add problem " + p.id, { add: p });
  }

  async function updateProblem(p) {
    const list = getAllProblems().map(x => (x.id === p.id ? p : x));
    writeJson(P_KEY, list);
    const sync = window.OJ_SYNC;
    if (sync && (sync.isLocalMode() || sync.isConfigured())) {
      // 更新 = 以最新仓库内容为基础替换该题
      return syncProblemsIfConfigured("HYOJ: update problem " + p.id, { add: p });
    }
    return { ok: true, synced: false };
  }

  async function removeProblem(id) {
    writeJson(P_KEY, getAllProblems().filter(p => p.id !== id));
    return syncProblemsIfConfigured("HYOJ: remove problem " + id, { remove: id });
  }

  function importProblems(list) {
    if (!Array.isArray(list)) throw new Error("导入内容不是题目数组");
    window.OJ_DATA = window.OJ_DATA || {};
    window.OJ_DATA.problems = list;
    localStorage.removeItem(P_KEY);
    localStorage.setItem(P_MIG, "1");
  }

  /* ---------------- 公告 ---------------- */
  function fileAnnouncements() {
    return (window.OJ_DATA && window.OJ_DATA.announcements) || [];
  }

  function getAllAnnouncements() {
    const overlay = readJson(A_KEY, []);
    return Array.isArray(overlay) && overlay.length ? overlay : fileAnnouncements();
  }

  function sortedAnnouncements() {
    return getAllAnnouncements()
      .slice()
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }

  function markAnnouncementsSynced(list) {
    window.OJ_DATA = window.OJ_DATA || {};
    window.OJ_DATA.announcements = list || getAllAnnouncements();
    localStorage.removeItem(A_KEY);
  }

  async function saveAnnouncementsSync(list, message) {
    writeJson(A_KEY, list);
    const sync = window.OJ_SYNC;
    const res = await persistFile("data/announcements.js", sync.announcementsFileContent(list), message);
    if (res.synced) markAnnouncementsSynced(list);
    return res;
  }

  async function addAnnouncement(a) {
    return saveAnnouncementsSync(getAllAnnouncements().concat([a]), "HYOJ: add announcement " + (a.title || ""));
  }

  async function updateAnnouncement(a) {
    const list = getAllAnnouncements().map(x => (x.id === a.id ? a : x));
    return saveAnnouncementsSync(list, "HYOJ: update announcement " + (a.title || ""));
  }

  async function removeAnnouncement(id) {
    const list = getAllAnnouncements().filter(x => x.id !== id);
    return saveAnnouncementsSync(list, "HYOJ: remove announcement");
  }

  function importAnnouncements(list) {
    if (!Array.isArray(list)) throw new Error("导入内容不是公告数组");
    window.OJ_DATA = window.OJ_DATA || {};
    window.OJ_DATA.announcements = list;
    localStorage.removeItem(A_KEY);
  }

  // 拉取仓库最新公告并刷新缓存（首页用）
  async function refreshLatestAnnouncements() {
    const sync = window.OJ_SYNC;
    if (!sync || !sync.fetchLatestAnnouncements) return null;
    try {
      const latest = await sync.fetchLatestAnnouncements();
      if (latest) {
        writeJson(A_CACHE, latest);
        window.OJ_DATA = window.OJ_DATA || {};
        window.OJ_DATA.announcements = latest;
        return latest;
      }
    } catch (e) { /* 忽略 */ }
    return null;
  }

  /* ---------------- 系统设置 ---------------- */
  function fileSettings() {
    return (window.OJ_DATA && window.OJ_DATA.settings) || {};
  }

  function getSettings() {
    const overlay = readJson(S_KEY, {});
    return Object.assign({}, fileSettings(), overlay && typeof overlay === "object" ? overlay : {});
  }

  async function saveSettings(partial) {
    const merged = Object.assign({}, getSettings(), partial);
    writeJson(S_KEY, merged);
    const sync = window.OJ_SYNC;
    const res = await persistFile("data/settings.js", sync.settingsFileContent(merged), "HYOJ: update settings");
    if (res.synced) {
      window.OJ_DATA = window.OJ_DATA || {};
      window.OJ_DATA.settings = merged;
      localStorage.removeItem(S_KEY);
    }
    return res;
  }

  function importSettings(s) {
    if (!s || typeof s !== "object" || Array.isArray(s)) {
      throw new Error("导入内容不是设置对象");
    }
    window.OJ_DATA = window.OJ_DATA || {};
    window.OJ_DATA.settings = s;
    localStorage.removeItem(S_KEY);
  }

  async function refreshLatestSettings() {
    const sync = window.OJ_SYNC;
    if (!sync || !sync.fetchLatestSettings) return null;
    try {
      const latest = await sync.fetchLatestSettings();
      if (latest) {
        window.OJ_DATA = window.OJ_DATA || {};
        window.OJ_DATA.settings = Object.assign({}, latest, readJson(S_KEY, {}));
        return latest;
      }
    } catch (e) { /* 忽略 */ }
    return null;
  }

  function markAllSynced() {
    markProblemsSynced();
    markAnnouncementsSynced();
    localStorage.removeItem(S_KEY);
  }

  return {
    getAllProblems: getAllProblems,
    addProblem: addProblem,
    updateProblem: updateProblem,
    removeProblem: removeProblem,
    importProblems: importProblems,
    markProblemsSynced: markProblemsSynced,
    getAllAnnouncements: getAllAnnouncements,
    sortedAnnouncements: sortedAnnouncements,
    addAnnouncement: addAnnouncement,
    updateAnnouncement: updateAnnouncement,
    removeAnnouncement: removeAnnouncement,
    importAnnouncements: importAnnouncements,
    refreshLatestAnnouncements: refreshLatestAnnouncements,
    getSettings: getSettings,
    saveSettings: saveSettings,
    importSettings: importSettings,
    refreshLatestSettings: refreshLatestSettings,
    markAllSynced: markAllSynced
  };
})();
