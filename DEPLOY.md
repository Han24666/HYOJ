# 把 HYOJ 部署到 GitHub Pages（免费教程）

目标：把本地的在线评测系统发布到网上，让任何人都能通过网址访问。
整个过程不需要服务器、不需要域名、不需要花钱。

## 准备工作

- 一个 GitHub 账号（在 <https://github.com> 免费注册）
- 项目文件夹：`C:\Users\HanGe666\Documents\Han\Han's project\HYOJ`

> 免费账号的 GitHub Pages 只支持**公开仓库**，所以仓库必须选 Public。
> 私有仓库开 Pages 需要付费的 GitHub 计划，本教程不涉及。

---

## 第一步：在 GitHub 创建仓库

1. 登录 GitHub，点右上角 **+ → New repository**。
2. **Repository name** 填 `hyoj`（也可以自己起名，后面网址会用到这个名字）。
3. 可见性选择 **Public**（重要）。
4. **不要**勾选 "Add a README file"（项目自带 README，避免冲突）。
5. 点 **Create repository**。

> 如果你已经有一个 `你的用户名.github.io` 网站，**不需要删除它**：
> 新仓库用别的名字（如 `hyoj`）部署后，两个网站可以同时在线——
> 原来的在 `https://你的用户名.github.io/`，新的在 `https://你的用户名.github.io/hyoj/`。
> 注意新仓库**不要**再叫 `你的用户名.github.io`，否则会和现有网站冲突。

---

## 第二步：上传项目文件（二选一）

### 方式 A：网页直接上传（最简单，推荐）

1. 在刚创建的仓库页面点 **Add file → Upload files**。
2. 打开项目文件夹，把以下内容拖进上传框：
   - 网页文件：`index.html`、`problem.html`、`view.html`、`login.html`、`register.html`、`admin.html`
   - 三个文件夹：`css`、`js`、`data`
   - `README.md`、`DEPLOY.md`
   - （`server.js` 和 `start.bat` 只用于本地，可传可不传）
3. 页面底部填提交说明（例如 "部署 HYOJ"），点 **Commit changes**。
4. 等几秒，文件出现在仓库里即可。

### 方式 B：git 命令行（本机已安装 git）

1. 在项目文件夹打开 PowerShell：打开文件夹 → 在地址栏输入 `powershell` → 回车。
2. 依次执行下面命令（把 `你的用户名` 换成你的 GitHub 用户名）：

```powershell
cd "C:\Users\HanGe666\Documents\Han\Han's project\HYOJ"
git init
git add .
git commit -m "部署 HYOJ"
git branch -M main
git remote add origin https://github.com/你的用户名/hyoj.git
git push -u origin main
```

3. 推送时要求登录：用户名填你的 GitHub 用户名；**密码不是登录密码**，
   要填 Personal Access Token（创建方法见第五步，权限选 Contents Read and write 即可）。
4. 完成后刷新仓库页面，能看到全部文件。

---

## 第三步：开启 GitHub Pages

1. 打开仓库页面，点 **Settings**（右侧齿轮图标）。
2. 左侧菜单找到并点 **Pages**。
3. 在 **Build and deployment** 区域：
   - Source 选 **Deploy from a branch**
   - Branch 选 `main`
   - 目录保持 `/ (root)`
   - 点 **Save**
4. 等 1～2 分钟，页面顶部出现绿色提示 **"Your site is live at …"** 即部署成功。

---

## 第四步：验证网站

1. 打开网址：`https://你的用户名.github.io/hyoj/`
2. 能看到题目列表（P1001 A+B 问题等三道题）就成功了。
3. 检查页面左上角**不应**显示「本地模式」——本地模式只出现在 `localhost` 下。
4. 如果打开是 404：
   - 再等 1～2 分钟刷新；
   - 确认 URL 带仓库名（`/hyoj/`）；
   - 确认 Settings → Pages 显示的是 Deployed 状态；
   - 确认仓库 `main` 分支根目录下确实有 `index.html`。

---

## 第五步：配置管理后台自动同步（推荐）

部署后，在线上加题、删题、注册账号时，数据要写回仓库才能让所有人看到。
配置一次 GitHub Token 即可：

### 创建 Token

1. 点 GitHub 右上角头像 → **Settings → Developer settings → Personal access tokens → Fine-grained tokens → Generate new token**。
2. 填名称（如 `hyoj-token`），有效期按需选择。
3. **Repository access** 选 **Only select repositories**，勾选你的 `hyoj` 仓库。
4. 往下找到 **Permissions → Repository permissions → Contents**，选择 **Read and write**。
5. 点 **Generate token**，复制生成的 `github_pat_…`（只显示这一次，先复制保存好）。

### 在后台填写

1. 打开部署好的网址 → 登录 `Han24666`（没有就注册，注册即管理员）。
2. 进入**管理后台 → GitHub 自动同步**面板：
   - 仓库：`你的用户名/hyoj`
   - 分支：`main`
   - Token：粘贴刚生成的 `github_pat_…`
   - 点**保存设置**
3. 点**立即同步全部数据**，显示"同步成功"即配置完成。

之后线上保存/删除题目、注册账号，都会自动提交到仓库的 `data/` 目录，
约 1～3 分钟 GitHub Pages 自动重建，所有人看到最新数据。

---

## 第六步：以后怎么更新网站

**方式一：本地维护（推荐）**

1. 本地运行 `node server.js`，打开 `http://localhost:8000`。
2. 在管理后台加题/改题，数据自动写入 `data/` 目录的文件。
3. 推送更新：

```powershell
cd "C:\Users\HanGe666\Documents\Han\Han's project\HYOJ"
git add .
git commit -m "更新题目"
git push
```

4. 等 1～3 分钟，线上自动更新。

**方式二：线上维护**

配置好第五步的同步后，直接在部署好的网站上操作即可，无需本地文件。

每次 push 之后 GitHub Pages 会自动重新发布，不需要再手动操作。

---

## 常见问题

| 问题 | 解决办法 |
| --- | --- |
| 打开网站 404 | 等 1～2 分钟再刷新；URL 要带仓库名；检查 Settings → Pages 是否为 Deployed |
| 同步失败，提示 401/403 | Token 过期或权限不足：重新生成 Token，Contents 必须选 Read and write |
| 改了数据线上不生效 | GitHub Pages 重建需要 1～3 分钟，按 Ctrl+F5 强制刷新 |
| Token 忘了 | 到 GitHub 重新生成一个，再更新后台的同步设置 |
| 登录不了 Han24666 | 可能别人先注册了该用户名（公开仓库会被抢注），可改用其它管理员名并修改 `data/users.js` 里的角色 |

## 安全提醒

- Token 相当于仓库钥匙：**不要**发到群里、不要写进代码或文档、不要分享；泄露后立即到 GitHub 撤销并重新生成。
- 网站的数据文件公开可读（账号只存密码哈希，无法反推密码），适合课程练习和小范围教学，
  不适合需要防作弊的正式比赛。
