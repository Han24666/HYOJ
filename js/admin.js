/* ============================================================
 * 管理后台：仪表盘 / 题目管理 / 公告管理 / 用户管理 / 系统设置 / 同步备份
 * 参照 HUSTOJ 后台常用功能实现（静态托管 + 数据文件存储版）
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
      "<div class='empty'>你没有管理员权限。<a href='index.html'>返回主页</a></div>";
    return;
  }

  function status(el, msg, isError) {
    el.hidden = false;
    el.textContent = msg;
    el.className = isError ? "form-error" : "form-success";
  }

  /* ---------------- 标签页 ---------------- */
  const panels = {};
  document.querySelectorAll(".admin-panel").forEach(p => {
    panels[p.id.replace("tab-", "")] = p;
  });
  function showTab(name) {
    document.querySelectorAll(".admin-tab").forEach(b => {
      b.classList.toggle("active", b.dataset.tab === name);
    });
    Object.keys(panels).forEach(k => {
      panels[k].hidden = k !== name;
    });
  }
  document.querySelectorAll(".admin-tab").forEach(b => {
    b.addEventListener("click", () => showTab(b.dataset.tab));
  });

  /* ---------------- 仪表盘 ---------------- */
  function renderDashboard() {
    document.getElementById("stat-problems").textContent = STORE.getAllProblems().length;
    document.getElementById("stat-users").textContent = Object.keys(AUTH.getAllUsers()).length;
    document.getElementById("stat-announcements").textContent = STORE.getAllAnnouncements().length;
    const hint = document.getElementById("dash-sync-hint");
    if (SYNC.isLocalMode()) {
      hint.textContent = "当前为本地模式：所有修改直接写入仓库 data/ 目录。";
    } else if (SYNC.isConfigured()) {
      hint.textContent = "已配置 GitHub 自动同步：修改会自动提交到仓库，约 1~3 分钟后全网生效。";
    } else {
      hint.textContent = "未配置同步：修改仅保存在当前浏览器。可在「同步与备份」配置 GitHub 或下载数据文件。";
    }
  }
  renderDashboard();

  /* ---------------- 题目管理 ---------------- */
  (function problemModule() {
    const caseRows = document.getElementById("case-rows");
    const formError = document.getElementById("form-error");
    const formSuccess = document.getElementById("form-success");
    const editIdInput = document.getElementById("p-edit-id");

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

    document.getElementById("zip-file").addEventListener("change", async e => {
      const file = e.target.files && e.target.files[0];
      const statusEl = document.getElementById("zip-status");
      if (!file) return;
      statusEl.style.color = "";
      statusEl.textContent = "正在解析 " + file.name + " …";
      try {
        const result = await parseZip(file);
        caseRows.innerHTML = "";
        result.pairs.forEach(p => addCaseRow(p.input, p.output));
        statusEl.textContent =
          "成功识别 " + result.pairs.length + " 组测试点" +
          (result.unpaired.length ? "；未配对被忽略：" + result.unpaired.join(", ") : "");
      } catch (err) {
        statusEl.textContent = err.message;
        statusEl.style.color = "var(--red)";
      }
    });

    document.getElementById("add-case-btn").addEventListener("click", () => addCaseRow("", ""));

    function value(id) {
      return document.getElementById(id).value;
    }

    function fillForm(p) {
      editIdInput.value = p.id;
      document.getElementById("p-id").value = p.id;
      document.getElementById("p-id").disabled = true;
      document.getElementById("p-title").value = p.title || "";
      document.getElementById("p-difficulty").value = p.difficulty || "";
      document.getElementById("p-time").value = p.timeLimit;
      document.getElementById("p-memory").value = p.memoryLimit;
      document.getElementById("p-desc").value = p.description || "";
      document.getElementById("p-input-format").value = p.inputFormat || "";
      document.getElementById("p-output-format").value = p.outputFormat || "";
      document.getElementById("p-hint").value = p.hint || "";
      document.getElementById("s-input").value = (p.samples && p.samples[0] && p.samples[0].input) || "";
      document.getElementById("s-output").value = (p.samples && p.samples[0] && p.samples[0].output) || "";
      caseRows.innerHTML = "";
      (p.testCases || []).forEach(tc => addCaseRow(tc.input, tc.output));
      document.getElementById("problem-form-title").textContent = "编辑题目：" + p.id;
      document.getElementById("problem-save-btn").textContent = "保存修改";
      document.getElementById("problem-cancel-edit").hidden = false;
      formError.hidden = true;
      formSuccess.hidden = true;
      showTab("problems");
    }

    function resetForm() {
      document.getElementById("problem-form").reset();
      editIdInput.value = "";
      document.getElementById("p-id").disabled = false;
      document.getElementById("problem-form-title").textContent = "添加题目";
      document.getElementById("problem-save-btn").textContent = "保存题目";
      document.getElementById("problem-cancel-edit").hidden = true;
      caseRows.innerHTML = "";
      addCaseRow("", "");
    }

    document.getElementById("problem-cancel-edit").addEventListener("click", resetForm);

    document.getElementById("problem-form").addEventListener("submit", async e => {
      e.preventDefault();
      formError.hidden = true;
      formSuccess.hidden = true;

      const editId = editIdInput.value;
      const id = editId || value("p-id").trim();
      const title = value("p-title").trim();
      const difficulty = value("p-difficulty").trim() || "普通";
      const timeLimit = Number(value("p-time"));
      const memoryLimit = Number(value("p-memory"));
      const description = value("p-desc").trim();
      const inputFormat = value("p-input-format").trim();
      const outputFormat = value("p-output-format").trim();
      const hint = value("p-hint").trim();

      if (!/^[A-Za-z0-9_-]{1,20}$/.test(id)) {
        return status(formError, "编号只能包含字母、数字、下划线或连字符（1~20 位）", true);
      }
      if (!editId && STORE.getAllProblems().some(p => p.id === id)) {
        return status(formError, "编号 " + id + " 已存在，请换一个", true);
      }
      if (!title) return status(formError, "请填写题目标题", true);
      if (!(timeLimit >= 0.1)) return status(formError, "时间限制需大于 0", true);
      if (!(memoryLimit >= 8)) return status(formError, "内存限制至少 8 MB", true);
      if (!description || !inputFormat || !outputFormat) {
        return status(formError, "题目描述、输入格式、输出格式不能为空", true);
      }

      const sampleIn = value("s-input").trim();
      const sampleOut = value("s-output").trim();
      const samples = sampleIn || sampleOut ? [{ input: sampleIn, output: sampleOut }] : [];

      const testCases = [];
      caseRows.querySelectorAll(".case-row").forEach(row => {
        const input = row.querySelector(".case-input").value;
        const output = row.querySelector(".case-output").value;
        if (input.trim() !== "" || output.trim() !== "") {
          testCases.push({ input: input, output: output });
        }
      });
      if (!testCases.length) return status(formError, "请至少添加一个测试点", true);

      const old = STORE.getAllProblems().find(p => p.id === id);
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

      const saved = editId ? await STORE.updateProblem(problem) : await STORE.addProblem(problem);
      if (saved.synced) {
        status(formSuccess, saved.mode === "local"
          ? "题目 " + id + " 已写入仓库数据文件（本地模式），推送到 GitHub 后即可发布。"
          : "题目 " + id + " 已保存并同步到 GitHub，约 1~3 分钟后所有访问者可见。");
      } else {
        status(formSuccess, "题目 " + id + " 已保存到当前浏览器。" +
          (saved.warning ? "同步失败：" + saved.warning : "未配置同步，可在「同步与备份」配置。"), saved.warning ? true : false);
      }
      resetForm();
      renderList();
      renderDashboard();
    });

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
            "<a href='view.html?id=" + encodeURIComponent(p.id) + "'>查看</a>" +
            "<a href='#' data-op='edit'>编辑</a>" +
            "<a href='#' data-op='delete'>删除</a>" +
            "<details class='details-code'><summary>复制 JS 代码</summary>" +
            "<textarea class='code-copy' readonly spellcheck='false'></textarea></details>" +
          "</td>";
        tr.querySelector(".code-copy").value = JSON.stringify(p, null, 2);
        tr.querySelector("[data-op='edit']").addEventListener("click", e => {
          e.preventDefault();
          fillForm(p);
        });
        tr.querySelector("[data-op='delete']").addEventListener("click", async e => {
          e.preventDefault();
          if (!confirm("确定删除题目 " + p.id + " 吗？")) return;
          const res = await STORE.removeProblem(p.id);
          const el = document.getElementById("file-status");
          status(el, res.synced
            ? (res.mode === "local" ? "题目 " + p.id + " 已从仓库数据文件删除。" : "题目 " + p.id + " 已删除并同步到 GitHub。")
            : "题目 " + p.id + " 已从当前浏览器删除。" + (res.warning ? "同步失败：" + res.warning : "未配置同步。"), false);
          renderList();
          renderDashboard();
        });
        tbody.appendChild(tr);
      });
    }

    resetForm();
    renderList();
  })();

  /* ---------------- 公告管理 ---------------- */
  (function announcementModule() {
    const editIdInput = document.getElementById("a-edit-id");
    const errEl = document.getElementById("a-error");
    const okEl = document.getElementById("a-success");

    function resetForm() {
      document.getElementById("announcement-form").reset();
      editIdInput.value = "";
      document.getElementById("announcement-form-title").textContent = "添加公告";
      document.getElementById("a-save-btn").textContent = "保存公告";
      document.getElementById("a-cancel-btn").hidden = true;
      errEl.hidden = true;
      okEl.hidden = true;
    }

    document.getElementById("a-cancel-btn").addEventListener("click", resetForm);

    document.getElementById("announcement-form").addEventListener("submit", async e => {
      e.preventDefault();
      errEl.hidden = true;
      okEl.hidden = true;
      const title = document.getElementById("a-title").value.trim();
      const content = document.getElementById("a-content").value;
      if (!title) return status(errEl, "请填写公告标题", true);

      const editId = editIdInput.value;
      const now = Date.now();
      if (editId) {
        const old = STORE.getAllAnnouncements().find(x => x.id === editId);
        const res = await STORE.updateAnnouncement({
          id: editId,
          title: title,
          content: content,
          createdAt: (old && old.createdAt) || now,
          updatedAt: now
        });
        status(okEl, syncMsg(res, "公告已更新"));
      } else {
        const res = await STORE.addAnnouncement({
          id: "A" + now.toString(36),
          title: title,
          content: content,
          createdAt: now,
          updatedAt: now
        });
        status(okEl, syncMsg(res, "公告已发布"));
      }
      resetForm();
      renderList();
      renderDashboard();
    });

    function syncMsg(res, okText) {
      if (res.synced) return okText + "（" + (res.mode === "local" ? "已写入本地数据文件" : "已同步到 GitHub") + "）";
      return okText + "（仅保存在当前浏览器" + (res.warning ? "，同步失败：" + res.warning : "，未配置同步") + "）";
    }

    function renderList() {
      const list = STORE.sortedAnnouncements();
      const tbody = document.querySelector("#announcement-list tbody");
      tbody.innerHTML = "";
      if (!list.length) {
        tbody.innerHTML = "<tr><td colspan='3' class='empty'>还没有公告</td></tr>";
        return;
      }
      list.forEach(a => {
        const tr = document.createElement("tr");
        tr.innerHTML =
          "<td>" + esc(a.title) + "</td>" +
          "<td>" + (a.createdAt ? new Date(a.createdAt).toLocaleString("zh-CN") : "-") + "</td>" +
          "<td class='ops'>" +
            "<a href='#' data-op='edit'>编辑</a>" +
            "<a href='#' data-op='delete'>删除</a>" +
          "</td>";
        tr.querySelector("[data-op='edit']").addEventListener("click", e => {
          e.preventDefault();
          editIdInput.value = a.id;
          document.getElementById("a-title").value = a.title;
          document.getElementById("a-content").value = a.content || "";
          document.getElementById("announcement-form-title").textContent = "编辑公告：" + a.title;
          document.getElementById("a-save-btn").textContent = "保存修改";
          document.getElementById("a-cancel-btn").hidden = false;
        });
        tr.querySelector("[data-op='delete']").addEventListener("click", async e => {
          e.preventDefault();
          if (!confirm("确定删除公告「" + a.title + "」吗？")) return;
          const res = await STORE.removeAnnouncement(a.id);
          status(okEl, syncMsg(res, "公告已删除"));
          renderList();
          renderDashboard();
        });
        tbody.appendChild(tr);
      });
    }

    resetForm();
    renderList();
  })();

  /* ---------------- 用户管理 ---------------- */
  (function userModule() {
    const errEl = document.getElementById("u-error");
    const okEl = document.getElementById("u-success");
    const me = AUTH.currentUser();

    document.getElementById("user-form").addEventListener("submit", async e => {
      e.preventDefault();
      errEl.hidden = true;
      okEl.hidden = true;
      const res = await AUTH.addUser(
        document.getElementById("u-name").value,
        document.getElementById("u-pass").value,
        document.getElementById("u-role").value
      );
      if (!res.ok) {
        return status(errEl, res.msg, true);
      }
      status(okEl, "用户已添加并保存。");
      document.getElementById("user-form").reset();
      renderList();
      renderDashboard();
    });

    function renderList() {
      const users = AUTH.getAllUsers();
      const tbody = document.querySelector("#user-list tbody");
      tbody.innerHTML = "";
      Object.keys(users).forEach(name => {
        const u = users[name];
        const tr = document.createElement("tr");
        const isMe = name === me;
        const isAdmin = u.role === "admin";
        let ops = "";
        if (!isMe) {
          ops += isAdmin
            ? "<a href='#' data-op='demote'>设为普通用户</a>"
            : "<a href='#' data-op='promote'>设为管理员</a>";
          ops += "<a href='#' data-op='resetpw'>重置密码</a>";
          ops += "<a href='#' data-op='delete'>删除</a>";
        } else {
          ops = "<span class='muted'>（当前账号，不可操作）</span>";
        }
        tr.innerHTML =
          "<td>" + esc(name) + (isMe ? " <span class='tag'>当前</span>" : "") + "</td>" +
          "<td>" + (isAdmin ? "<span class='tag'>管理员</span>" : "<span class='muted'>普通用户</span>") + "</td>" +
          "<td>" + (u.createdAt ? new Date(u.createdAt).toLocaleString("zh-CN") : "-") + "</td>" +
          "<td class='ops'>" + ops + "</td>";

        const bind = (op, fn) => {
          const el = tr.querySelector("[data-op='" + op + "']");
          if (el) el.addEventListener("click", fn);
        };
        bind("promote", async e => {
          e.preventDefault();
          const res = await AUTH.setUserRole(name, "admin");
          if (!res.ok) return status(errEl, res.msg, true);
          status(okEl, name + " 已设为管理员。");
          renderList();
          renderDashboard();
        });
        bind("demote", async e => {
          e.preventDefault();
          const res = await AUTH.setUserRole(name, "user");
          if (!res.ok) return status(errEl, res.msg, true);
          status(okEl, name + " 已设为普通用户。");
          renderList();
          renderDashboard();
        });
        bind("resetpw", async e => {
          e.preventDefault();
          const pw = prompt("为 " + name + " 设置新密码（至少 4 位）：");
          if (pw === null) return;
          const res = await AUTH.setUserPassword(name, pw);
          if (!res.ok) return status(errEl, res.msg, true);
          status(okEl, name + " 的密码已重置。");
        });
        bind("delete", async e => {
          e.preventDefault();
          if (!confirm("确定删除用户 " + name + " 吗？此操作不可恢复。")) return;
          const res = await AUTH.removeUser(name);
          if (!res.ok) return status(errEl, res.msg, true);
          status(okEl, "用户 " + name + " 已删除。");
          renderList();
          renderDashboard();
        });
        tbody.appendChild(tr);
      });
    }

    renderList();
  })();

  /* ---------------- 系统设置 ---------------- */
  (function settingsModule() {
    const errEl = document.getElementById("s-error");
    const okEl = document.getElementById("s-success");

    function load() {
      const s = STORE.getSettings();
      document.getElementById("s-site-name").value = s.siteName || "";
      document.getElementById("s-board-title").value = s.announcementTitle || "";
      document.getElementById("s-allow-register").checked = s.allowRegister !== false;
    }

    document.getElementById("settings-form").addEventListener("submit", async e => {
      e.preventDefault();
      errEl.hidden = true;
      okEl.hidden = true;
      const siteName = document.getElementById("s-site-name").value.trim();
      if (!siteName) return status(errEl, "站点名称不能为空", true);
      const res = await STORE.saveSettings({
        siteName: siteName,
        announcementTitle: document.getElementById("s-board-title").value.trim() || "公告板",
        allowRegister: document.getElementById("s-allow-register").checked
      });
      if (res.synced) {
        status(okEl, "设置已保存" + (res.mode === "local" ? "（写入本地数据文件）" : "（已同步到 GitHub）") + "。");
      } else {
        status(okEl, "设置已保存到当前浏览器" + (res.warning ? "，同步失败：" + res.warning : "，未配置同步。"), !!res.warning);
      }
      load();
    });

    load();
  })();

  /* ---------------- 同步与备份 ---------------- */
  (function syncModule() {
    const syncRepo = document.getElementById("sync-repo");
    const syncBranch = document.getElementById("sync-branch");
    const syncToken = document.getElementById("sync-token");
    const syncStatus = document.getElementById("sync-status");

    function showSync(msg, isError) {
      status(syncStatus, msg, isError);
    }

    (function loadSettings() {
      const s = SYNC.getSettings();
      if (s) {
        syncRepo.value = s.owner ? s.owner + "/" + s.repo : "";
        syncBranch.value = s.branch || "main";
        syncToken.value = s.token || "";
      }
    })();

    if (SYNC.isLocalMode()) {
      showSync("当前为本地模式：所有修改直接写入仓库 data/ 目录的数据文件。");
    }

    document.getElementById("sync-save-btn").addEventListener("click", () => {
      const input = syncRepo.value.trim().replace(/^https?:\/\/github\.com\//, "");
      const parts = input.split("/");
      const owner = parts[0] ? parts[0].trim() : "";
      const repo = parts[1] ? parts[1].replace(/\.git$/, "").trim() : "";
      if (!owner || !repo) return showSync("请填写仓库，格式：用户名/仓库名", true);
      const branch = syncBranch.value.trim() || "main";
      const token = syncToken.value.trim();
      if (!token) return showSync("请填写 GitHub Token（需要仓库 Contents 读写权限）", true);
      SYNC.saveSettings({ owner: owner, repo: repo, branch: branch, token: token });
      showSync("设置已保存。之后的修改会自动提交到 " + owner + "/" + repo);
    });

    document.getElementById("sync-now-btn").addEventListener("click", async () => {
      if (SYNC.isLocalMode()) {
        try {
          await SYNC.saveLocalFile("data/problems.js", SYNC.problemsFileContent(STORE.getAllProblems()));
          await SYNC.saveLocalFile("data/users.js", SYNC.usersFileContent(AUTH.getAllUsers()));
          await SYNC.saveLocalFile("data/announcements.js", SYNC.announcementsFileContent(STORE.getAllAnnouncements()));
          await SYNC.saveLocalFile("data/settings.js", SYNC.settingsFileContent(STORE.getSettings()));
          STORE.markAllSynced();
          AUTH.markSynced();
          showSync("已把题目、账号、公告、设置写入仓库 data/ 目录（本地模式）。");
        } catch (e) {
          showSync("本地保存失败：" + e.message, true);
        }
        return;
      }
      if (!SYNC.isConfigured()) {
        return showSync("请先在上方填写并保存 GitHub 同步设置", true);
      }
      showSync("正在同步全部数据文件 …");
      try {
        await SYNC.syncAll(
          STORE.getAllProblems(),
          AUTH.getAllUsers(),
          STORE.getAllAnnouncements(),
          STORE.getSettings()
        );
        STORE.markAllSynced();
        AUTH.markSynced();
        showSync("同步成功：四个数据文件已提交，约 1~3 分钟后 GitHub Pages 更新。");
      } catch (e) {
        showSync("同步失败：" + e.message, true);
      }
    });

    function downloadFile(name, content) {
      const blob = new Blob([content], { type: "application/javascript" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      URL.revokeObjectURL(a.href);
    }

    const fileStatus = document.getElementById("file-status-sync");
    function showFile(msg, isError) {
      status(fileStatus, msg, isError);
    }

    document.getElementById("dl-problems-btn").addEventListener("click", () => {
      downloadFile("problems.js", SYNC.problemsFileContent(STORE.getAllProblems()));
    });
    document.getElementById("dl-users-btn").addEventListener("click", () => {
      downloadFile("users.js", SYNC.usersFileContent(AUTH.getAllUsers()));
    });
    document.getElementById("dl-announcements-btn").addEventListener("click", () => {
      downloadFile("announcements.js", SYNC.announcementsFileContent(STORE.getAllAnnouncements()));
    });
    document.getElementById("dl-settings-btn").addEventListener("click", () => {
      downloadFile("settings.js", SYNC.settingsFileContent(STORE.getSettings()));
    });

    function bindImport(id, fn, label) {
      document.getElementById(id).addEventListener("change", async e => {
        const file = e.target.files && e.target.files[0];
        if (!file) return;
        try {
          const data = SYNC.parseDataFile(await file.text());
          fn(data);
          showFile(label + " 导入成功。");
          renderDashboard();
        } catch (err) {
          showFile("导入失败：" + err.message, true);
        }
        e.target.value = "";
      });
    }
    bindImport("import-problems", d => STORE.importProblems(d), "problems.js");
    bindImport("import-users", d => AUTH.importUsers(d), "users.js");
    bindImport("import-announcements", d => STORE.importAnnouncements(d), "announcements.js");
    bindImport("import-settings", d => STORE.importSettings(d), "settings.js");
  })();

  showTab("dashboard");
})();
