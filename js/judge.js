/* ============================================================
 * 评测逻辑：调用 Judge0 免费接口，逐个测试点判题。
 * 判定规则：编译错误 / 超时 / 运行时错误直接判定；
 * 正常运行则把标准输出与期望输出做规范化后比较（忽略行尾空格和末尾空行）。
 * ============================================================ */
"use strict";

window.OJ_JUDGE = (() => {
  const cfg = window.OJ_CONFIG;

  // 规范化输出：统一换行符、去掉每行行尾空格、去掉末尾空行
  function normalizeOutput(s) {
    return (s || "")
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map(line => line.replace(/[ \t]+$/g, ""))
      .join("\n")
      .replace(/\n+$/, "");
  }

  function statusName(status) {
    const map = {
      1: "排队中",
      2: "评测中",
      3: "运行成功",
      4: "答案错误",
      5: "超出时间限制",
      6: "编译错误",
      13: "运行时错误",
      15: "系统内部错误"
    };
    return (status && map[status.id]) || "未知状态";
  }

  async function postSubmission(problem, language, code, testCase) {
    const headers = { "Content-Type": "application/json" };
    if (cfg.authToken) headers["X-Auth-Token"] = cfg.authToken;

    const payload = {
      source_code: code,
      language_id: language.id,
      stdin: testCase.input || "",
      cpu_time_limit: problem.timeLimit,
      cpu_extra_time: 1,
      wall_time_limit: Math.min(150, problem.timeLimit * 2 + 5),
      memory_limit: problem.memoryLimit * 1024, // KB
      max_file_size: 1024
    };

    const res = await fetch(cfg.judgeUrl + "/submissions/?base64_encoded=false&wait=false", {
      method: "POST",
      headers: headers,
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.text().catch(() => "");
      throw new Error("提交失败（HTTP " + res.status + "）" + err.slice(0, 200));
    }
    const data = await res.json();
    if (!data.token) throw new Error("评测接口未返回 token");
    return data.token;
  }

  async function waitResult(token, onStatus) {
    const deadline = Date.now() + cfg.pollTimeoutMs;
    while (Date.now() < deadline) {
      await new Promise(r => setTimeout(r, cfg.pollIntervalMs));
      const res = await fetch(cfg.judgeUrl + "/submissions/" + token + "?base64_encoded=false");
      if (!res.ok) throw new Error("查询评测状态失败（HTTP " + res.status + "）");
      const data = await res.json();
      if (onStatus) onStatus(data);
      if (data.status && data.status.id >= 3) return data;
    }
    throw new Error("评测超时，请重试");
  }

  // 把 Judge0 的原始结果映射为 OJ 判定
  function toVerdict(result, expected) {
    const id = result.status ? result.status.id : 0;
    if (id === 6) return { code: "CE", name: "编译错误", ok: false };
    if (id === 5) return { code: "TLE", name: "时间超限", ok: false };
    if (id >= 7 && id <= 14) return { code: "RE", name: "运行时错误", ok: false };
    if (id === 15) return { code: "IE", name: "系统错误", ok: false };
    if (id !== 3) return { code: "ERR", name: "未知状态", ok: false };

    const actual = normalizeOutput(result.stdout);
    const want = normalizeOutput(expected);
    return actual === want
      ? { code: "AC", name: "通过", ok: true }
      : { code: "WA", name: "答案错误", ok: false };
  }

  // 判单个测试点
  async function judgeTest(problem, language, code, testCase, onStatus) {
    const token = await postSubmission(problem, language, code, testCase);
    const raw = await waitResult(token, onStatus);
    const verdict = toVerdict(raw, testCase.output);
    return Object.assign({ verdict: verdict }, raw);
  }

  /**
   * 按顺序评测所有测试点，遇到第一个非通过即停止。
   * hooks: { onCaseStart(i), onStatus(result), onCaseDone(item) }
   */
  async function judge(problem, language, code, hooks) {
    const results = [];
    for (let i = 0; i < problem.testCases.length; i++) {
      const tc = problem.testCases[i];
      hooks.onCaseStart(i + 1);
      let item;
      try {
        const raw = await judgeTest(problem, language, code, tc, hooks.onStatus);
        item = Object.assign({ index: i + 1 }, raw);
      } catch (e) {
        item = {
          index: i + 1,
          verdict: { code: "ERR", name: "评测失败", ok: false },
          error: e.message
        };
      }
      results.push(item);
      hooks.onCaseDone(item);
      if (!item.verdict.ok) break;
    }

    const firstBad = results.find(r => !r.verdict.ok);
    const overall = firstBad ? firstBad.verdict : { code: "AC", name: "通过", ok: true };
    return {
      overall: overall,
      results: results,
      skipped: results.length < problem.testCases.length
    };
  }

  return { judge: judge, statusName: statusName, normalizeOutput: normalizeOutput };
})();
