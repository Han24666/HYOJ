/* ============================================================
 * 页面逻辑：主页（公告板）/ 题目列表 / 题目详情与提交
 * ============================================================ */
"use strict";

(function () {
  const cfg = window.OJ_CONFIG || {};
  const store = window.OJ_STORE;
  const problems = store ? store.getAllProblems() : [];

  function esc(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtTime(sec) {
    return sec == null ? "-" : sec + " s";
  }

  function fmtMemory(kb) {
    if (kb == null) return "-";
    const mb = kb / 1024;
    return mb >= 100 ? Math.round(mb) + " MB" : mb.toFixed(1) + " MB";
  }

  const verdictClass = {
    AC: "ac", WA: "wa", TLE: "tle", CE: "ce", RE: "re", IE: "ie", ERR: "err"
  };
  const verdictLabel = {
    AC: "Accepted · 全部通过",
    WA: "Wrong Answer · 答案错误",
    TLE: "Time Limit Exceeded · 超时",
    CE: "Compilation Error · 编译错误",
    RE: "Runtime Error · 运行时错误",
    IE: "Internal Error · 系统错误",
    ERR: "评测失败"
  };

  /* ---------------- 主页：公告板 ---------------- */
  const board = document.getElementById("announcement-board");
  if (board) {
    const settings = store ? store.getSettings() : {};
    const brand = document.getElementById("site-name");
    const hero = document.getElementById("hero-title");
    const boardTitle = document.getElementById("board-title");

    function applySettings() {
      const s = store ? store.getSettings() : {};
      const name = s.siteName || "HYOJ";
      document.title = name + " · 在线评测";
      if (brand) brand.textContent = name;
      if (hero) hero.textContent = "欢迎来到 " + name;
      if (boardTitle) boardTitle.textContent = s.announcementTitle || "公告板";
    }

    function renderAnnouncements() {
      const list = store ? store.sortedAnnouncements() : [];
      board.innerHTML = "";
      if (!list.length) {
        board.innerHTML = "<p class='muted'>暂无公告</p>";
        return;
      }
      list.forEach(a => {
        const div = document.createElement("div");
        div.className = "announcement";
        const date = a.createdAt ? new Date(a.createdAt).toLocaleString("zh-CN") : "";
        div.innerHTML =
          "<div class='announcement-title'>" + esc(a.title || "公告") + "</div>" +
          "<div class='announcement-meta'>" + esc(date) + "</div>" +
          "<div class='announcement-content'>" + esc(a.content || "").replace(/\n/g, "<br>") + "</div>";
        board.appendChild(div);
      });
    }

    applySettings();
    renderAnnouncements();
    if (store && store.refreshLatestAnnouncements) {
      store.refreshLatestAnnouncements()
        .then(() => {
          applySettings();
          renderAnnouncements();
        })
        .catch(() => {});
    }
    return;
  }

  /* ---------------- 题目列表页 ---------------- */
  const tbody = document.querySelector("#problem-table tbody");
  if (tbody) {
    if (!problems.length) {
      tbody.innerHTML = "<tr><td colspan='5' class='empty'>暂无题目，请到管理后台添加或编辑 data/problems.js。</td></tr>";
    }
    problems.forEach(p => {
      const href = "view.html?id=" + encodeURIComponent(p.id);
      const tr = document.createElement("tr");
      tr.innerHTML =
        "<td><a href='" + href + "'>" + esc(p.id) + "</a></td>" +
        "<td><a href='" + href + "'>" + esc(p.title) + "</a></td>" +
        "<td>" + esc(p.difficulty || "-") + "</td>" +
        "<td>" + p.timeLimit + " s</td>" +
        "<td>" + p.memoryLimit + " MB</td>";
      tbody.appendChild(tr);
    });
    return;
  }

  /* ---------------- 题目详情/提交页 ---------------- */
  const problemView = document.getElementById("problem-view");
  if (!problemView) return;

  const params = new URLSearchParams(location.search);
  const problem = problems.find(p => p.id === params.get("id"));
  if (!problem) {
    problemView.innerHTML = "<div class='empty'>未找到题目，<a href='problem.html'>返回题目列表</a></div>";
    return;
  }
  document.title = problem.title + " · HYOJ";

  function renderText(t) {
    return esc(t)
      .replace(/`([^`]+)`/g, "<code>$1</code>")
      .replace(/\n/g, "<br>");
  }

  let sampleHtml = "";
  if (problem.samples && problem.samples.length) {
    sampleHtml = "<section class='block'><h2>样例</h2>";
    problem.samples.forEach((s, i) => {
      sampleHtml +=
        "<div class='sample'><h3>样例 " + (i + 1) + "</h3>" +
        "<div class='sample-row'>" +
        "<div class='sample-box'><div class='sample-label'>输入</div><pre>" + esc(s.input) + "</pre></div>" +
        "<div class='sample-box'><div class='sample-label'>输出</div><pre>" + esc(s.output) + "</pre></div>" +
        "</div></div>";
    });
    sampleHtml += "</section>";
  }

  problemView.innerHTML =
    "<h1>" + esc(problem.title) + "</h1>" +
    "<div class='meta'>" +
      "<span class='tag'>" + esc(problem.difficulty || "普通") + "</span>" +
      "<span class='tag'>时间限制 " + problem.timeLimit + " s</span>" +
      "<span class='tag'>内存限制 " + problem.memoryLimit + " MB</span>" +
    "</div>" +
    "<section class='block'><h2>题目描述</h2><p>" + renderText(problem.description) + "</p></section>" +
    "<section class='block'><h2>输入格式</h2><p>" + renderText(problem.inputFormat) + "</p></section>" +
    "<section class='block'><h2>输出格式</h2><p>" + renderText(problem.outputFormat) + "</p></section>" +
    (problem.hint ? "<section class='block'><h2>提示</h2><p>" + renderText(problem.hint) + "</p></section>" : "") +
    sampleHtml;

  /* ---- 语言选择与代码编辑区 ---- */
  const langSelect = document.getElementById("lang-select");
  const editor = document.getElementById("code-editor");
  cfg.languages.forEach(lang => {
    const opt = document.createElement("option");
    opt.value = lang.id;
    opt.textContent = lang.name;
    langSelect.appendChild(opt);
  });

  let currentLangId = Number(langSelect.value);
  const savedKey = "hyoj-code-" + problem.id;

  function restoreEditor() {
    const saved = localStorage.getItem(savedKey);
    if (saved) {
      try {
        const data = JSON.parse(saved);
        if (data.langId === currentLangId) {
          editor.value = data.code;
          return;
        }
      } catch (e) { /* 忽略损坏数据 */ }
    }
    editor.value = (cfg.templates && cfg.templates[currentLangId]) || "";
  }

  langSelect.addEventListener("change", () => {
    currentLangId = Number(langSelect.value);
    restoreEditor();
  });
  restoreEditor();

  /* ---- 提交与评测 ---- */
  const submitBtn = document.getElementById("submit-btn");
  const resultPanel = document.getElementById("result-panel");
  const overallEl = document.getElementById("overall-verdict");
  const resultTbody = document.querySelector("#result-table tbody");
  const detailEl = document.getElementById("result-detail");

  function makeResultRows(n) {
    resultTbody.innerHTML = "";
    for (let i = 1; i <= n; i++) {
      const tr = document.createElement("tr");
      tr.innerHTML =
        "<td>#" + i + "</td>" +
        "<td><span class='verdict pending'>等待中</span></td>" +
        "<td>-</td><td>-</td><td>-</td>";
      resultTbody.appendChild(tr);
    }
  }

  function updateRow(row, item) {
    const cells = row.querySelectorAll("td");
    const cls = verdictClass[item.verdict.code] || "pending";
    cells[1].innerHTML = "<span class='verdict " + cls + "'>" + esc(item.verdict.name) + "</span>";
    cells[2].textContent = fmtTime(item.time);
    cells[3].textContent = fmtMemory(item.memory);
    if (item.error) {
      cells[4].textContent = item.error;
    } else if (item.verdict.code === "CE") {
      cells[4].textContent = "编译错误";
    } else if (item.verdict.code !== "AC") {
      cells[4].textContent = "见下方详情";
    } else {
      cells[4].textContent = "";
    }
  }

  function renderDetail(res) {
    const bad = res.results.find(r => !r.verdict.ok);
    if (!bad) return;
    const lines = [];
    if (bad.error) lines.push("错误：" + bad.error);
    if (bad.compile_output) lines.push("编译输出：\n" + bad.compile_output);
    if (bad.stderr) lines.push("标准错误：\n" + bad.stderr);
    if (bad.verdict.code === "WA") {
      lines.push("你的输出：\n" + ((bad.stdout != null && bad.stdout !== "") ? bad.stdout : "(空)"));
      lines.push("期望输出：\n" + problem.testCases[bad.index - 1].output);
    }
    if (lines.length) {
      detailEl.textContent = lines.join("\n\n");
      detailEl.hidden = false;
    }
  }

  function renderOverall(res) {
    const v = res.overall;
    const cls = verdictClass[v.code] || "pending";
    overallEl.innerHTML = "<span class='verdict big " + cls + "'>" + (verdictLabel[v.code] || v.name) + "</span>";

    const rows = resultTbody.querySelectorAll("tr");
    for (let i = res.results.length; i < rows.length; i++) {
      rows[i].querySelectorAll("td")[1].innerHTML = "<span class='verdict pending'>未评测</span>";
    }
    renderDetail(res);
  }

  async function onSubmit() {
    if (!OJ_AUTH.currentUser()) {
      alert("请先登录后再提交代码。");
      location.href = "login.html?return=" +
        encodeURIComponent("view.html?id=" + encodeURIComponent(problem.id));
      return;
    }

    const code = editor.value.trim();
    if (!code) {
      alert("请先编写代码再提交。");
      return;
    }
    if (!problem.testCases || !problem.testCases.length) {
      alert("该题目没有配置测试点，请在 data/problems.js 中补充。");
      return;
    }

    localStorage.setItem(savedKey, JSON.stringify({ langId: currentLangId, code: editor.value }));

    submitBtn.disabled = true;
    submitBtn.textContent = "评测中…";
    resultPanel.hidden = false;
    overallEl.innerHTML = "<span class='verdict pending'>评测中…</span>";
    detailEl.hidden = true;
    detailEl.textContent = "";
    makeResultRows(problem.testCases.length);

    let currentRow = null;
    const hooks = {
      onCaseStart(i) {
        currentRow = resultTbody.querySelectorAll("tr")[i - 1];
        currentRow.querySelectorAll("td")[1].innerHTML = "<span class='verdict pending'>评测中</span>";
      },
      onStatus(data) {
        if (currentRow && data && data.status) {
          currentRow.querySelectorAll("td")[1].innerHTML =
            "<span class='verdict pending'>" + esc(OJ_JUDGE.statusName(data.status)) + "</span>";
        }
      },
      onCaseDone(item) {
        updateRow(currentRow, item);
      }
    };

    try {
      const lang = cfg.languages.find(l => l.id === currentLangId);
      const res = await OJ_JUDGE.judge(problem, lang, editor.value, hooks);
      renderOverall(res);
    } catch (e) {
      overallEl.innerHTML = "<span class='verdict big err'>评测失败：" + esc(e.message) + "</span>";
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = "提交评测";
    }
  }

  submitBtn.addEventListener("click", onSubmit);
})();
