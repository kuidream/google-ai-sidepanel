# 站起来蹬 — Google AI 生态 Chrome 侧边栏插件（Manifest V3）

常驻 Chrome 右侧的原生 **Side Panel** 扩展，**零 Mock 数据、零假进度条**：挂载到 Chrome 并登录谷歌账号后，直接读取已登录页面的真实余额、运行态与浏览活跃度；结合 4 步「个人设定档 + Gemini API Key」，调用真实 Google Gemini API 自动生成当下最适合执行的专属任务。

---

## 核心能力

### 1. 原生 Chrome 右侧侧边栏（Manifest V3）
- 基于 Chrome 官方 `Side Panel API`（Chrome 116+）开发，点击工具栏图标即可在浏览器右侧展开。
- 涵盖 Google AI 全家桶 10 款存活核心工具：**AI Studio、Gemini、Gemini Notebook、Google Colab、Antigravity、Code Wiki、Google Stitch、Google Pomelli、Google Flow、Flow Music**，附带工具专属防坑护栏与实战技巧速查。

### 2. 三层真实数据采集（挂在 Chrome 登录谷歌账号即读）
| 采集层级 | 覆盖工具 / 数据 | 真实数据来源 |
| :--- | :--- | :--- |
| **账号与会员底座** | 谷歌账号邮箱、Google One 云盘与订阅档位 | `chrome.identity.getProfileUserInfo` + 已登录谷歌页面头 + `one.google.com/storage` 直读 |
| **Layer 1 · 后台一键自动同步** | `AI Studio`、`Gemini Notebook`、`Google Colab`、`Google Flow` | 点一下顶部 **「一键同步」**，插件弹出 Loading 遮罩并在后台静默并发抓取（自动访问并展开 Notebook 用量、Flow 积分、Colab 算力、AI Studio 赠金与每日 RPD 档位后立即关闭临时页），无需用户自己切页找入口；后续后台静默持续监控 |
| **Layer 2 · 本机网页实测** | `Gemini 4`、`Gemini Notebook` | 内容脚本监听本机 Chrome 网页真实发送事件，统计今日已发次数（明确标注非剩余额度）、5 小时滚动参考周期倒计时与 Gemini 单对话轮数（满轮提醒沉淀至 Notebook） |
| **Layer 3 · Chrome 真实活跃** | 全部 10 款工具（含免费/桌面端入口） | 基于 `chrome.history`、`chrome.tabs`、`chrome.idle` 统计今日活跃分钟数、今日/近 7 天访问次数与最近使用时间 |

### 3. 个人设定档 + Gemini API Key 自动任务生成
- **4 步设定档向导**：核心目标 → 身份与每周投入时间 → 当前专注项目与自动刷新周期 → **填写你的 Gemini API Key**。
- **实时 Key 验证与 Gemini 4 全系模型选取**：默认选用 **Gemini 4 Neon（`gemini-4-neon`）**，随时可一键切换 **Gemini 4 Carbon**、**Gemini Helium**、**Gemini 4 Hydrogen**、**Gemini 3.8 Flash** 或自定义 Model ID；通过 `x-goog-api-key` 请求头调用 `generativelanguage.googleapis.com/v1beta/models` 真实验证 Key 并同步当前账号全部可用模型。
- **结构化任务输出与定时刷新**：将个人设定档、当前时间与 10 款工具真实状态提交给 Gemini `generateContent`（JSON Schema 强约束），生成带优先级、分步动作与**一键复制起手 Prompt** 的任务卡片，并可通过 `chrome.alarms` 在后台按周期自动更新。

---

## 安装方式一：直接下载 Release 版本（推荐，免开发环境）

无需安装 Node.js 或拉取源码，直接安装即可使用：

1. 前往本仓库的 **[Releases 页面](https://github.com/kuidream/google-ai-sidepanel/releases)**，下载最新版本的压缩包：
   - `zhan-qi-lai-deng-chrome-sidebar-vX.Y.Z.zip`
2. 将压缩包**完整解压到一个固定且不会误删的本地文件夹**（Chrome 加载后需长期读取该目录）。
3. 打开 Chrome（需 116 及以上版本），地址栏输入 `chrome://extensions` 回车。
4. 打开页面右上角的 **开发者模式** 开关。
5. 点击左上角 **加载已解压的扩展程序**，选中刚才解压出来的文件夹（内含 `manifest.json`）。
6. 点击 Chrome 地址栏右侧的拼图图标，将 **「站起来蹬」** 固定到工具栏，点击图标即可在右侧展开侧边栏。

---

## 安装方式二：从源码本地构建与打包成 Chrome 插件

### 环境要求
- Chrome 116+
- Node.js 20+（推荐 Node 22 / 24）

### 1. 安装依赖
```bash
git clone https://github.com/kuidream/google-ai-sidepanel.git
cd google-ai-sidepanel
npm install
```

### 2. 构建未打包的 Chrome 扩展目录（开发/自用）
```bash
npm run build
```
构建完成后，项目根目录下的 `dist/` 文件夹即为一个完整的 Manifest V3 Chrome 扩展（包含 `manifest.json`、`sidepanel.html`、`background.js`、`content_reader.js` 与全部图标资源），可直接在 `chrome://extensions` 中点击 **加载已解压的扩展程序** 选择 `dist/` 目录加载。

### 3. 一键打包成可分发的 Release ZIP 插件包
```bash
npm run pack
```
该命令会自动按顺序执行：
1. TypeScript 类型检查（`npm run lint`）
2. 谷歌页面解析器单元测试（`npm run test:parsers`）
3. 生产构建 MV3 扩展到 `dist/`（`npm run build`）
4. 校验 `package.json` 与 `manifest.json` 版本号一致，并将 `dist/` 打包为标准跨平台 ZIP 与 SHA-256 校验文件：
   - `release/zhan-qi-lai-deng-chrome-sidebar-v<版本号>.zip`
   - `release/zhan-qi-lai-deng-chrome-sidebar-v<版本号>.zip.sha256`

> 生成的 ZIP 包可直接分发给他人解压加载，也可直接上传至 **Chrome Web Store Developer Dashboard**。

### 4. 可选：打包为 `.crx` 离线安装包
如需 `.crx` 文件用于内部分发：
1. 先执行 `npm run build` 生成 `dist/`。
2. 打开 `chrome://extensions` 并开启 **开发者模式**。
3. 点击 **打包扩展程序**，扩展程序根目录选择本项目的 `dist/` 目录（首次打包私钥留空，后续升级务必选择首次生成的 `.pem` 私钥文件）。
4. Chrome 会在上级目录生成 `dist.crx` 与 `dist.pem`。

> 注意：`.pem` 私钥切勿提交到公开 Git 仓库。

---

## 如何发布新的 GitHub Release 版本（维护者指南）

本仓库已内置 GitHub Actions 自动发布流水线（[`.github/workflows/release.yml`](.github/workflows/release.yml)）：

1. 同步更新以下两处版本号（必须保持完全一致，例如 `2.0.1`）：
   - `package.json` 中的 `"version"`
   - `public/manifest.json` 中的 `"version"`
2. 本地执行一次完整验证与打包：
   ```bash
   npm run pack
   ```
3. 提交改动并推送对应的版本标签（`v` 开头）：
   ```bash
   git add package.json public/manifest.json
   git commit -m "chore: release v2.0.1"
   git push origin main
   git tag v2.0.1
   git push origin v2.0.1
   ```
4. GitHub Actions 将自动运行类型检查、解析单测、构建打包，并在 **Releases** 页面自动创建对应版本，附带可下载的 `.zip` 插件包与 `.sha256` 校验文件。

> 也可以在 GitHub 仓库的 **Actions → Build & Publish Chrome Extension Release** 中点击 **Run workflow** 手动构建预发布包，或在 Releases 页面手工上传本地 `npm run pack` 生成的 `release/*.zip`。

---

## 首次使用步骤

1. **确保 Chrome 已登录你的谷歌账号**（打开侧边栏后顶部状态栏会自动显示识别到的谷歌邮箱）。
2. **点击顶部「同步」**：插件会刷新 Chrome 30 天真实历史记录，并依次从 `one.google.com/storage`、`aistudio.google.com/billing` & `/spend`、`colab.research.google.com`、`labs.google/fx/tools/flow` 静默读取最新真实余额与运行态。
   - 若某页面尚未登录，会明确提示「需登录谷歌」，不会填充假数字。
   - 若 Colab 正在连接 GPU/TPU，侧边栏顶部与扩展图标角标会实时亮红提醒，避免空闲白烧算力单位。
3. **切换到「AI 任务」→ 完成 4 步个人设定档**：
   - 第 1~3 步：选择使用目标、当前身份、每周投入时间、近期专注项目与自动生成周期。
   - 第 4 步：贴入你在 [Google AI Studio API Keys](https://aistudio.google.com/apikey) 创建的 Gemini API Key，点击「验证 Key 并拉取可用模型」选中可用模型，点击 **「保存并生成任务」** 即可。

---

## 常用开发命令

| 命令 | 说明 |
| :--- | :--- |
| `npm run dev` | 启动 Vite 本地预览服务器（仅预览 UI，读取真实谷歌账号需加载扩展） |
| `npm run lint` | 运行 TypeScript 全量类型检查（`tsc --noEmit`） |
| `npm run test:parsers` | 运行谷歌页面解析器单元测试（AI Studio / Colab / Flow / Google One / 账号识别） |
| `npm run build` | 构建可直接加载到 Chrome 的未打包扩展目录 `dist/` |
| `npm run pack` | 执行 lint + 单测 + 构建，并输出可分发的 Release ZIP 与 SHA-256 校验文件到 `release/` |

---

## 隐私与安全说明

- **纯本地优先（Local-First）**：个人设定档、Gemini API Key、真实余额快照、访问记录全部隔离保存在本机 `chrome.storage.local`，不搭建任何中间后端，不上传第三方。
- **API Key 安全传输**：仅在用户触发或按周期执行 Gemini 任务生成时，通过请求头 `x-goog-api-key` 直连 Google 官方接口 `https://generativelanguage.googleapis.com`。
- **透明数据核验**：所有官方直读的余额都会在工具详情弹窗中展示「页面原文」片段与上次同步时间，拒绝伪造进度条。
