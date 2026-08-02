/* ============================================================
 * 题目数据存储
 * 数据源：data/problems.js（文件） + 未同步的本地改动（localStorage）
 * - 未配置 GitHub 同步时，后台改动保存在浏览器本地覆盖层
 * - 配置同步后，改动自动提交到 data/problems.js 并清空覆盖层
 * ============================================================ */
"use strict";

window.OJ_STORE = (() => {
  const OVERLAY_KEY = "hyoj-custom-problems";
  const MIG_FLAG = "hyoj-problems-migrated-v2";

  function readOverlay() {
    try {
      const arr = JSON.parse(localStorage.getItem(OVERLAY_KEY));
      return Array.isArray(arr) ? arr : [];
    } catch (e) {
      return [];
    }
  }

  function writeOverlay(list) {
    localStorage.setItem(OVERLAY_KEY, JSON.stringify(list));
  }

  function clearOverlay() {
    localStorage.removeItem(OVERLAY_KEY);
  }

  function fileProblems() {
    return (window.OJ_DATA && window.OJ_DATA.problems) || [];
  }

  // 升级兼容：老版本存在浏览器里的题目，合并进数据文件版本，避免丢数据
  function ensureMigrated() {
    if (localStorage.getItem(MIG_FLAG)) return;
    const legacy = readOverlay();
    if (legacy.length) {
      const ids = new Set(legacy.map(p => p.id));
      writeOverlay(fileProblems().filter(p => !ids.has(p.id)).concat(legacy));
    }
    localStorage.setItem(MIG_FLAG, "1");
  }
  ensureMigrated();

  // 全部题目 = 覆盖层（若有）否则数据文件
  function getAllProblems() {
    const overlay = readOverlay();
    return overlay.length ? overlay : fileProblems();
  }

  // 同步成功后：把当前数据写入文件对应内存并清空覆盖层
  function markSynced() {
    const merged = getAllProblems();
    window.OJ_DATA = window.OJ_DATA || {};
    window.OJ_DATA.problems = merged;
    clearOverlay();
  }

  // 用合并后的最新列表更新运行时数据并清空覆盖层
  function markSyncedFrom(list) {
    window.OJ_DATA = window.OJ_DATA || {};
    window.OJ_DATA.problems = list;
    clearOverlay();
  }

  async function syncIfConfigured(message, delta) {
    const sync = window.OJ_SYNC;
    if (!sync) return { ok: true, synced: false };

    // 本地服务器模式：直接写入仓库数据文件
    if (sync.isLocalMode()) {
      try {
        await sync.saveLocalFile("data/problems.js", sync.problemsFileContent(getAllProblems()));
        markSynced();
        return { ok: true, synced: true, mode: "local" };
      } catch (e) {
        return { ok: true, synced: false, warning: e.message };
      }
    }

    // GitHub 同步：合并到仓库最新内容后提交
    if (sync.isConfigured()) {
      try {
        const merged = await sync.commitProblems(delta, message);
        markSyncedFrom(merged);
        return { ok: true, synced: true, mode: "github" };
      } catch (e) {
        return { ok: true, synced: false, warning: e.message };
      }
    }
    return { ok: true, synced: false };
  }

  async function addProblem(p) {
    writeOverlay(getAllProblems().concat([p]));
    return syncIfConfigured("HYOJ: add problem " + p.id, { add: p });
  }

  async function removeProblem(id) {
    writeOverlay(getAllProblems().filter(p => p.id !== id));
    return syncIfConfigured("HYOJ: remove problem " + id, { remove: id });
  }

  // 导入数据文件内容（替换当前运行时数据）
  function importProblems(list) {
    if (!Array.isArray(list)) throw new Error("导入内容不是题目数组");
    window.OJ_DATA = window.OJ_DATA || {};
    window.OJ_DATA.problems = list;
    clearOverlay();
    localStorage.setItem(MIG_FLAG, "1");
  }

  return {
    getAllProblems: getAllProblems,
    addProblem: addProblem,
    removeProblem: removeProblem,
    importProblems: importProblems,
    markSynced: markSynced
  };
})();
