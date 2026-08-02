# HYOJ · 零成本在线评测系统（GitHub Pages 版）

一个只需浏览器即可运行的极简 Online Judge：题目、代码提交、自动判题全部在前端完成，
判题调用 [Judge0](https://ce.judge0.com/) 官方免费评测接口，不需要服务器、不需要域名、不需要花钱。

## 功能

- 题目列表、题目详情（描述 / 输入输出格式 / 样例）
- 主页公告板：首页展示系统公告，一键进入题目列表
- 登录 / 注册：提交代码前需要登录
- 管理后台：参照 HUSTOJ 常用后台——题目管理 / 公告管理 / 用户管理 / 系统设置
- 测试数据支持上传 ZIP 压缩包，`xxx.in` / `xxx.out` 自动配对
- 支持 C、C++、Python、Java、JavaScript 五种语言
- 提交代码后逐个测试点自动判题，判定结果：AC / WA / TLE / CE / RE
- 显示每个测试点的耗时、内存与错误详情
- 代码模板 + 本地自动保存

## 数据保存在文件里（核心特性）

所有数据存放在项目的数据文件中，跟着 GitHub 仓库走，换浏览器、换电脑都不丢：

```
data/
├── problems.js   # 题目（含测试点）
└── users.js      # 账号（密码哈希）
```

每个页面加载时直接读取这两个文件，所以**部署到 GitHub Pages 后，所有访问者看到的是同一份数据**。

修改数据的两种方式：

1. **本地模式（推荐，未部署时）**：用 `node server.js` 在本地运行站点（打开 `http://localhost:8000`），
   之后保存/删除题目、注册账号都会**直接写入仓库的 `data/` 目录**，数据就在文件里。
   等以后要发布时，把整个项目推到 GitHub 即可，数据无需再搬运。
2. **GitHub 自动同步（部署后）**：在管理后台配置一次仓库 + Token，之后保存/删除题目、注册账号都会
   自动提交到仓库的 `data/` 目录，所有人共享最新数据。
3. **手动迁移**：后台提供「下载 problems.js / users.js」和「导入」功能。直接双击 `index.html`
   （file:// 方式）打开时，修改只临时保存在当前浏览器，可下载数据文件放入仓库 `data/` 目录，或在新浏览器里导入恢复。

## 目录结构

```
HYOJ/
├── index.html       # 主页（公告板 + 进入题目列表）
├── problem.html     # 题目列表页
├── view.html        # 题目详情 + 提交页
├── login.html       # 登录页
├── register.html    # 注册页
├── admin.html       # 管理后台（仅管理员）
├── data/
│   ├── problems.js  # 题目数据文件
│   ├── users.js     # 账号数据文件
│   ├── announcements.js  # 公告数据文件
│   └── settings.js  # 系统设置数据文件
├── css/style.css    # 样式
├── js/config.js     # 配置：评测接口、语言、代码模板
├── js/judge.js      # 评测逻辑（调用 Judge0）
├── js/auth.js       # 账号逻辑（数据文件 + 本地覆盖）
├── js/store.js      # 题目存储（数据文件 + 本地覆盖）
├── js/sync.js       # GitHub 自动同步
├── js/admin.js      # 后台逻辑（题目 / 公告 / 用户 / 设置 / 同步）
├── js/vendor/       # 本地依赖（ZIP 解压，无需联网加载 CDN）
└── js/app.js        # 页面逻辑
```

## 部署到 GitHub Pages（免费）

完整图文步骤见 **[DEPLOY.md](DEPLOY.md)**，这里只列概要：

1. 注册并登录 [GitHub](https://github.com)。
2. 点击右上角 **+ → New repository**，仓库名随意（例如 `hyoj`），选择 **Public**，点击 **Create repository**。
3. 上传代码：进入新仓库页面 → **Add file → Upload files**，把本项目所有文件和文件夹拖进去，提交到 `main` 分支。
   （也可以用 `git` 推送。）
4. 打开仓库 **Settings → Pages**，在 "Build and deployment" 里把 Source 选为 **Deploy from a branch**，
   Branch 选 `main`，目录选 `/ (root)`，点击 **Save**。
5. 等 1～2 分钟，访问 `https://你的用户名.github.io/仓库名/` 即可使用。

## 本地运行（推荐）

1. 安装 [Node.js](https://nodejs.org)（免费）。
2. 双击 `start.bat`，或在项目目录运行 `node server.js`。
3. 浏览器打开 `http://localhost:8000`（页面左上角会显示「本地模式」）。

本地模式下，管理后台的保存/删除、注册账号都会**直接写入仓库 `data/` 目录的数据文件**，
换浏览器打开同一个本地地址也能看到相同数据；以后把项目推到 GitHub，这些数据就一起发布了。

直接双击 `index.html` 也能浏览和做题，但属于 file:// 只读模式：修改只保存在当前浏览器，
不会写入文件。需要把数据落到文件时，请用上面的本地服务器。

## 配置 GitHub 自动同步

1. 在 GitHub 创建 Token：右上角头像 → **Settings → Developer settings → Personal access tokens →
   Fine-grained tokens → Generate new token**。
2. 在 "Repository access" 里选择本 OJ 所在的仓库，在 "Permissions" 里把 **Contents** 设为 **Read and write**。
3. 生成 Token（`github_pat_…` 开头），复制到管理后台的「GitHub 自动同步」面板，填写仓库
   （`用户名/仓库名`）、分支（默认 `main`），点「保存设置」。
4. 之后每次保存/删除题目、注册账号都会自动提交 `data/` 下的数据文件；
   也可以点「立即同步全部数据」一次性推送。
5. 提交后 GitHub Pages 约 **1~3 分钟**自动重建，随后所有访问者看到新数据。

> 同步是「先读仓库最新数据、合并后再提交」：多人/多浏览器同时操作不会互相覆盖，
> 遇到并发冲突（HTTP 409）会自动重新读取并重试。

## 管理员与后台

- 用户名 **Han24666** 自动拥有管理员权限：注册该用户名，或用该用户名登录已有账号，即成为管理员。
  登录后导航栏会出现「管理后台」入口。
- 后台包含：仪表盘、题目管理（增删改 + ZIP 测试数据）、公告管理、用户管理（增删改角色/重置密码）、
  系统设置（站点名/开放注册/公告板标题）、同步与备份。
- 后台添加的题目会**立即**出现在当前浏览器；配置 GitHub 同步后会同步到所有访问者。

## 测试数据 ZIP 的格式要求

- 推荐按 `1.in` / `1.out`、`2.in` / `2.out` …… 命名，或任意相同的名字（如 `a+b.in` / `a+b.out`），
  系统按「去掉扩展名后的文件名」配对，并按数字顺序排列测试点。
- 支持把文件放在子文件夹里（如 `test/1.in`、`test/1.out`），会自动识别。
- 压缩包内可以包含说明文档等其它文件，不影响解析；只有一边的文件会被忽略并在页面上提示。
- 上传解析后测试点仍可手动修改，再点「保存题目」生效。

## 如何调整语言与模板

编辑 `js/config.js`：

- `languages` 数组控制支持的语言，`id` 是 Judge0 语言编号（当前：C=50、C++=54、Python=71、Java=62、Node.js=93）
- `templates` 控制各语言的初始代码模板
- 若未来官方接口要求 API 密钥，把密钥填入 `authToken`

## 免费接口说明与注意

- 判题走 Judge0 官方免费接口 `https://ce.judge0.com`，无需密钥即可调用（2026-08 实测），且支持浏览器跨域。
- 免费接口有使用额度限制，判题是逐个测试点顺序执行的，请勿高频刷题，以免触发限流。
- 若接口未来开始收费或限流，可改用 RapidAPI 上 Judge0 CE 的免费 Basic 计划，或自建 Judge0（Docker）后把 `judgeUrl` 改成自己的地址。

## 已知限制（这是"最基础版"）

- 数据文件（题目、账号哈希）是公开可读的，**无法防作弊、防抄袭**，适合课程练习或小范围教学。
- 本地模式要求在本机运行 `node server.js` 并通过 `localhost` 访问；直接双击打开的 file:// 模式
  只能临时保存到浏览器，不能写文件。
- GitHub Token 保存在配置过同步的浏览器 localStorage 里；**拥有该 Token 的人可以改写仓库**，
  请勿在公共电脑上配置，也不要公开分享 Token。
- 未配置同步的浏览器里注册的账号只保存在该浏览器；要让账号全局共享，请在配置好同步的浏览器中注册，
  或让管理员直接编辑 `data/users.js`。
- 提交数据到 GitHub 后，Pages 重建需要 1~3 分钟，期间访问者看到的是旧数据。
- 依赖公共接口，网络波动或额度用尽时评测可能失败。

## 可选的替代部署平台

如果 GitHub Pages 访问不稳定，同样的文件也可以免费部署到 **Cloudflare Pages**：
进入 [Cloudflare Pages](https://pages.cloudflare.com/) → Create a project → 上传本项目的 ZIP 压缩包，即可获得免费域名。
（注意：Cloudflare Pages 无法使用上面的 GitHub 自动同步，需用「下载 / 导入数据文件」方式维护数据。）
