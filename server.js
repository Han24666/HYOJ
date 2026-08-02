/* ============================================================
 * HYOJ 本地服务器（零依赖，只用 Node 内置模块）
 *
 * 用法：在项目目录运行  node server.js
 * 然后浏览器打开      http://localhost:8000
 *
 * - 静态托管整个站点
 * - POST /api/data/problems | /api/data/users
 *   把数据文件直接写入仓库 data/ 目录（本地模式的数据落盘）
 * ============================================================ */
"use strict";

const http = require("http");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 8000;
const MAX_BODY = 100 * 1024 * 1024; // 100 MB

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8",
  ".zip": "application/zip"
};

function send(res, status, body, type) {
  res.writeHead(status, { "Content-Type": type || "text/plain; charset=utf-8" });
  res.end(body);
}

function readBody(req, cb) {
  let size = 0;
  const chunks = [];
  req.on("data", c => {
    size += c.length;
    if (size > MAX_BODY) {
      req.destroy();
      return;
    }
    chunks.push(c);
  });
  req.on("end", () => cb(null, Buffer.concat(chunks).toString("utf8")));
  req.on("error", e => cb(e));
}

const server = http.createServer((req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") {
    res.writeHead(204);
    res.end();
    return;
  }

  // 数据写入接口：把文件内容保存到仓库 data/ 目录
  if (req.method === "POST" && /^\/api\/data\/(problems|users)\/?$/.test(req.url)) {
    const name = req.url.split("/").pop();
    readBody(req, (err, content) => {
      if (err) return send(res, 500, "读取请求失败");
      if (content.indexOf("window.OJ_DATA") === -1) {
        return send(res, 400, "内容不是有效的 HYOJ 数据文件");
      }
      try {
        const file = path.join(ROOT, "data", name + ".js");
        fs.writeFileSync(file, content, "utf8");
        send(res, 200, JSON.stringify({ ok: true, file: "data/" + name + ".js" }), "application/json; charset=utf-8");
      } catch (e) {
        send(res, 500, "写入文件失败: " + e.message);
      }
    });
    return;
  }

  // 静态文件
  let urlPath = decodeURIComponent(req.url.split("?")[0]);
  if (urlPath === "/") urlPath = "/index.html";
  const full = path.normalize(path.join(ROOT, urlPath));
  if (!full.startsWith(ROOT)) return send(res, 403, "禁止访问");

  fs.readFile(full, (err, buf) => {
    if (err) return send(res, 404, "文件不存在: " + urlPath);
    const ext = path.extname(full).toLowerCase();
    send(res, 200, buf, MIME[ext] || "application/octet-stream");
  });
});

server.listen(PORT, () => {
  console.log("HYOJ 本地服务器已启动");
  console.log("请用浏览器打开: http://localhost:" + PORT);
});
