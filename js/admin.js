/* ============================================================
 * 管理后台：添加 / 删除题目、ZIP 测试数据、GitHub 同步、数据文件备份迁移
 * ============================================================ */
"use strict";

(function () {
  const AUTH = window.OJ_AUTH;
  const STORE = window.OJ_STORE;
  const SYNC = window.OJ_SYNC;

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // 未登录 → 去登录；已登录但不是管理员 → 无权限提示
  if (!AUTH.currentUser()) {
    location.href = "login.html?return=" + encodeURIComponent("admin.html");
    return;
  }
  if (!AUTH.isAdmin()) {
    document.getElementById("admin-main").innerHTML =
      "<div class='empty'>你没有管理员权限。<a href='index.html'>返回题目列表</a></div>";
    return;
  }

  /* ---------------- 添加题目 ---------------- */
  const caseRows = document.getElementById("case-rows");
  const formError = document.getElementById("form-error");

  function makeCaseRow(input, output) {
    const row = document.createElement("div");
    row.className = "case-row";
    row.innerHTML =
      "<div><label>输入</label><textarea class='form-input case-input' spellcheck='false'></textarea></div>" +
      "<div><label>期望输出</label><textarea class='form-input case-output' spellcheck='false'></textarea></div>" +
      "<button type='button' class='btn-ghost remove-case'>删除</button>";
    row.querySelector(".case-input").value = input || "";
    row.querySelector(".case-output").value = output || "";
    row.querySelector(".remove-case").addEventListener("click", () => row.remove());
    return row;
  }

  function addCaseRow(input, output) {
    caseRows.appendChild(makeCaseRow(input, output));
  }

  // 解析 ZIP：提取 xxx.in / xxx.out 配对
  async function parseZip(file) {
    const u8 = new Uint8Array(await file.arrayBuffer());
    let entries;
    try {
      entries = fflate.unzipSync(u8);
    } catch (e) {
      throw new Error("无法解压 ZIP：" + e.message);
    }
    const names = Object.keys(entries);
    if (!names.length) throw new Error("ZIP 内没有文件");

    const inputs = {};
    const outputs = {};
    names.forEach(n => {
      const base = n.split(/[\\/]/).pop();
      const m = base.match(/^(.*)\.(in|out)$/i);
      if (!m) return;
      const text = fflate.strFromU8(entries[n]);
      if (m[2].toLowerCase() === "in") inputs[m[1]] = { name: n, text: text };
      else outputs[m[1]] = { name: n, text: text };
    });

    const keys = Object.keys(inputs)
      .filter(k => outputs[k] !== undefined)
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" }));
    if (!keys.length) {
      throw new Error("未找到配对的 .in / .out 文件，请确认压缩包内测试点命名为 xxx.in 和 xxx.out");
    }

    const unpaired = [];
    Object.keys(inputs).forEach(k => { if (!outputs[k]) unpaired.push(inputs[k].name); });
    Object.keys(outputs).forEach(k => { if (!inputs[k]) unpaired.push(outputs[k].name); });

    return {
      pairs: keys.map(k => ({ input: inputs[k].text, output: outputs[k].text })),
      unpaired: unpaired
    };
  }

  function setCaseRows(pairs) {
    caseRows.innerHTML = "";
    const frag = document.createDocumentFragment();
    pairs.forEach(p => frag.appendChild(makeCaseRow(p.input, p.output)));
    caseRows.appendChild(frag);
  }

  document.getElementById("zip-file").addEventListener("change", async e => {
    const file = e.target.files && e.target.files[0];
    const statusEl = document.getElementById("zip-status");
    if (!file) return;
    statusEl.style.color = "";
    statusEl.textContent = "正在解析 " + file.name + " …";
    try {
      const result = await parseZip(file);
      setCaseRows(result.pairs);
      statusEl.textContent =
        "成功识别 " + result.pairs.length + " 组测试点" +
        (result.unpaired.length
          ? "；未配对被忽略：" + result.unpaired.join(", ")
          : "");
    } catch (err) {
      statusEl.textContent = err.message;
      statusEl.style.color = "var(--red)";
    }
  });

  document.getElementById("add-case-btn").addEventListener("click", () => addCaseRow("", ""));

  function showError(msg) {
    formError.textContent = msg;
    formError.hidden = false;
  }

  function value(id) {
    return document.getElementById(id).value;
  }

  async function onSubmit(e) {
    e.preventDefault();
    formError.hidden = true;
    document.getElementById("form-success").hidden = true;

    const id = value("p-id").trim();
    const title = value("p-title").trim();
    const difficulty = value("p-difficulty").trim() || "普通";
    const timeLimit = Number(value("p-time"));
    const memoryLimit = Number(value("p-memory"));
    const description = value("p-desc").trim();
    const inputFormat = value("p-input-format").trim();
    const outputFormat = value("p-output-format").trim();
    const hint = value("p-hint").trim();

    if (!/^[A-Za-z0-9_-]{1,20}$/.test(id)) {
      return showError("编号只能包含字母、数字、下划线或连字符（1~20 位）");
    }
    if (STORE.getAllProblems().some(p => p.id === id)) {
      return showError("编号 " + id + " 已存在，请换一个");
    }
    if (!title) return showError("请填写题目标题");
    if (!(timeLimit >= 0.1)) return showError("时间限制需大于 0");
    if (!(memoryLimit >= 8)) return showError("内存限制至少 8 MB");
    if (!description || !inputFormat || !outputFormat) {
      return showError("题目描述、输入格式、输出格式不能为空");
    }

    const sampleIn = value("s-input").trim();
    const sampleOut = value("s-output").trim();
    const samples = sampleIn || sampleOut
      ? [{ input: sampleIn, output: sampleOut }]
      : [];

    const testCases = [];
    caseRows.querySelectorAll(".case-row").forEach(row => {
      const input = row.querySelector(".case-input").value;
      const output = row.querySelector(".case-output").value;
      if (input.trim() !== "" || output.trim() !== "") {
        testCases.push({ input: input, output: output });
      }
    });
    if (!testCases.length) return showError("请至少添加一个测试点");

    const problem = {
      id: id,
      title: title,
      difficulty: difficulty,
      timeLimit: timeLimit,
      memoryLimit: memoryLimit,
      description: description,
      inputFormat: inputFormat,
      outputFormat: outputFormat,
      hint: hint,
      samples: samples,
      testCases: testCases
    };

    const saved = await STORE.addProblem(problem);
    const successEl = document.getElementById("form-success");
    successEl.hidden = false;
    if (saved.synced) {
      successEl.textContent = saved.mode === "local"
        ? "题目 " + id + " 已写入仓库数据文件 data/problems.js（本地模式），推送到 GitHub 后即可发布。"
        : "题目 " + id + " 已保存并同步到 GitHub，约 1~3 分钟后所有访问者可见。";
    } else {
      successEl.textContent =
        "题目 " + id + " 已保存到当前浏览器。" +
        (saved.warning
          ? "GitHub 同步失败：" + saved.warning
          : "未配置 GitHub 同步，换浏览器不可见；可在下方下载数据文件放入仓库 data/ 目录，或配置同步。");
    }

    e.target.reset();
    caseRows.innerHTML = "";
    addCaseRow("", "");
    renderList();
  }

  document.getElementById("problem-form").addEventListener("submit", onSubmit);

  /* ---------------- 已添加题目列表 ---------------- */
  function renderList() {
    const list = STORE.getAllProblems();
    const tbody = document.querySelector("#custom-list tbody");
    tbody.innerHTML = "";
    if (!list.length) {
      tbody.innerHTML = "<tr><td colspan='4' class='empty'>还没有题目</td></tr>";
      return;
    }
    list.forEach(p => {
      const tr = document.createElement("tr");
      tr.innerHTML =
        "<td>" + esc(p.id) + "</td>" +
        "<td>" + esc(p.title) + "</td>" +
        "<td>" + (p.testCases ? p.testCases.length : 0) + "</td>" +
        "<td class='ops'>" +
          "<a href='problem.html?id=" + encodeURIComponent(p.id) + "'>查看</a>" +
          "<details class='details-code'><summary>复制 JS 代码</summary>" +
          "<textarea class='code-copy' readonly spellcheck='false'></textarea></details>" +
          "<button type='button' class='btn-ghost remove-problem'>删除</button>" +
        "</td>";
      tr.querySelector(".code-copy").value = JSON.stringify(p, null, 2);
      tr.querySelector(".remove-problem").addEventListener("click", async () => {
        const res = await STORE.removeProblem(p.id);
        const el = document.getElementById("file-status");
        el.hidden = false;
        el.className = "form-success";
        el.textContent = res.synced
          ? (res.mode === "local"
              ? "题目 " + p.id + " 已从仓库数据文件删除（本地模式）。"
              : "题目 " + p.id + " 已删除并同步到 GitHub。")
          : "题目 " + p.id + " 已从当前浏览器删除。" + (res.warning ? "GitHub 同步失败：" + res.warning : "未配置同步，其他浏览器暂未生效。");
        renderList();
      });
      tbody.appendChild(tr);
    });
  }

  /* ---------------- GitHub 同步设置 ---------------- */
  const syncRepo = document.getElementById("sync-repo");
  const syncBranch = document.getElementById("sync-branch");
  const syncToken = document.getElementById("sync-token");
  const syncStatus = document.getElementById("sync-status");

  function showSyncStatus(msg, isError) {
    syncStatus.hidden = false;
    syncStatus.textContent = msg;
    syncStatus.className = isError ? "form-error" : "form-success";
  }

  (function loadSyncSettings() {
    const s = SYNC.getSettings();
    if (s) {
      syncRepo.value = s.owner ? s.owner + "/" + s.repo : "";
      syncBranch.value = s.branch || "main";
      syncToken.value = s.token || "";
    }
  })();

  if (SYNC.isLocalMode()) {
    showSyncStatus("当前为本地模式：保存/删除题目、注册账号会直接写入仓库 data/ 目录的数据文件，无需 GitHub。");
  }

  document.getElementById("sync-save-btn").addEventListener("click", () => {
    const input = syncRepo.value.trim().replace(/^https?:\/\/github\.com\//, "");
    const parts = input.split("/");
    const owner = parts[0] ? parts[0].trim() : "";
    const repo = parts[1] ? parts[1].replace(/\.git$/, "").trim() : "";
    if (!owner || !repo) return showSyncStatus("请填写仓库，格式：用户名/仓库名", true);
    const branch = syncBranch.value.trim() || "main";
    const token = syncToken.value.trim();
    if (!token) return showSyncStatus("请填写 GitHub Token（需要仓库 Contents 读写权限）", true);
    SYNC.saveSettings({ owner: owner, repo: repo, branch: branch, token: token });
    showSyncStatus("设置已保存。之后保存/删除题目、注册账号都会自动提交到 " + owner + "/" + repo);
  });

  document.getElementById("sync-now-btn").addEventListener("click", async () => {
    if (SYNC.isLocalMode()) {
      try {
        await SYNC.saveLocalFile("data/problems.js", SYNC.problemsFileContent(STORE.getAllProblems()));
        await SYNC.saveLocalFile("data/users.js", SYNC.usersFileContent(AUTH.getAllUsers()));
        STORE.markSynced();
        AUTH.markSynced();
        showSyncStatus("已把题目和账号写入仓库 data/ 目录（本地模式），推送到 GitHub 后即可发布。");
      } catch (e) {
        showSyncStatus("本地保存失败：" + e.message, true);
      }
      return;
    }
    if (!SYNC.isConfigured()) {
      return showSyncStatus("请先在上方填写并保存 GitHub 同步设置", true);
    }
    showSyncStatus("正在同步 data/problems.js 和 data/users.js …");
    try {
      await SYNC.syncAll(STORE.getAllProblems(), AUTH.getAllUsers());
      STORE.markSynced();
      AUTH.markSynced();
      showSyncStatus("同步成功：两个数据文件已提交到仓库，约 1~3 分钟后 GitHub Pages 更新。");
    } catch (e) {
      showSyncStatus("同步失败：" + e.message, true);
    }
  });

  /* ---------------- 数据文件导出 / 导入 ---------------- */
  function downloadFile(name, content) {
    const blob = new Blob([content], { type: "application/javascript" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  const fileStatus = document.getElementById("file-status");
  function showFileStatus(msg, isError) {
    fileStatus.hidden = false;
    fileStatus.textContent = msg;
    fileStatus.className = isError ? "form-error" : "form-success";
  }

  document.getElementById("dl-problems-btn").addEventListener("click", () => {
    downloadFile("problems.js", SYNC.problemsFileContent(STORE.getAllProblems()));
  });

  document.getElementById("dl-users-btn").addEventListener("click", () => {
    downloadFile("users.js", SYNC.usersFileContent(AUTH.getAllUsers()));
  });

  document.getElementById("import-problems").addEventListener("change", async e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const data = SYNC.parseDataFile(await file.text());
      STORE.importProblems(data);
      showFileStatus("problems.js 导入成功：当前共 " + STORE.getAllProblems().length + " 道题。建议点击「立即同步」或下载文件放入仓库 data/ 目录。");
      renderList();
    } catch (err) {
      showFileStatus("导入失败：" + err.message, true);
    }
    e.target.value = "";
  });

  document.getElementById("import-users").addEventListener("change", async e => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    try {
      const data = SYNC.parseDataFile(await file.text());
      AUTH.importUsers(data);
      showFileStatus("users.js 导入成功：当前共 " + Object.keys(AUTH.getAllUsers()).length + " 个账号。");
    } catch (err) {
      showFileStatus("导入失败：" + err.message, true);
    }
    e.target.value = "";
  });

  addCaseRow("", "");
  renderList();
})();
