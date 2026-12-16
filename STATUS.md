# WildCode 桌面壁纸工具 — 开发进度

> 最后更新：2026-12-16 ｜ 当前版本 v0.2.0

## 当前阶段

v0.2.0 功能完整、可打包发布，本轮完成了品牌改名、五套主题换肤、界面去模板化重做。图片 / HTML / 视频三类壁纸都能导入、预览、设为桌面。

## 已完成

### 基础框架

- [x] Electron 31 + React 18 + TypeScript + Vite 5
- [x] 主进程 / preload / 渲染进程三层，contextBridge 暴露 API，不泄露 ipcRenderer
- [x] 路由：壁纸库 / AI 生成 / 收藏 / 设置 / 详情
- [x] 统一 `window.api` 类型定义（`src/renderer/api.d.ts`），页面不再各自声明
- [x] Win32 FFI（koffi，无需 C++ 工具链）
- [x] SQLite 数据库 + Repository 层（sql.js WASM）

### 壁纸能力

- [x] 图片壁纸设置（SystemParametersInfoW，5 种显示风格）
- [x] HTML 动态壁纸（WorkerW 注入，透明无边框 BrowserWindow，心跳与 Explorer 重启恢复）
- [x] 视频壁纸设置（`setVideoWallpaper`，循环播放）
- [x] 导入：图片文件、HTML 文件、HTML 文件夹、视频文件
- [x] 缩略图生成（HTML 截图 / 视频抽帧，ffmpeg）
- [x] 壁纸库筛选（类型、标签）、收藏、删除、打开所在目录
- [x] 详情页（图片预览、视频带进度/音量/全屏控制、HTML iframe 实时预览）

### AI 生成

- [x] OpenAI 兼容 Provider（图片 DALL·E 3 / LLM 生成 HTML）
- [x] 两家直连预设（DeepSeek、智谱清言、月之暗面）+ 自定义 Base URL / 模型
- [x] 生成历史记录与重试
- [x] 设置页 AI 配置（Provider / API Key / 模型 / Base URL）

### 品牌与主题（v0.2.0 新增）

- [x] 改名 WildCode 桌面壁纸工具（包名 `wildcode-wallpaper`，appId `com.wildcode.wallpaper`）
- [x] 五套主题：石墨 / 深海 / 松林 / 陶土 / 夜纸，设置页即时切换
- [x] 自定义强调色，留空则跟随主题预设
- [x] 全局 CSS 变量化，强调色梯度由 `--accent-rgb` 推导
- [x] antd token 跟随主题，主按钮字色按强调色明暗自动切换
- [x] 新应用图标（`build/icon.png` / `build/icon.ico`）
- [x] 界面去模板化：去掉渐变标题、毛玻璃卡片、整块强调色选中态

### 打包

- [x] electron-builder：NSIS 安装版 + 便携版，产物 `WildCode-Wallpaper-0.2.0-x64.exe` / `WildCode-Wallpaper-0.2.0-portable.exe`
- [x] 系统托盘（显示窗口 / 退出）
- [x] 开机自启（`app.setLoginItemSettings`）
- [x] 关闭行为对话框（最小化到托盘 / 退出 / 记住选择）
- [x] 数据目录可自定义，改名后兼容旧 `DeskCanvas` 目录

## 未完成

- [ ] HTML 壁纸健康度评测：`registerEvaluateIpc()` 在 `src/main/index.ts` 里仍是注释状态，preload 接口已定义
- [ ] 内置默认壁纸
- [ ] 错误提示文案统一（各页仍是零散的 message.error）
- [ ] Windows 24H2 的 WorkerW 注入实机验证
- [ ] 代码签名（当前打包跳过签名，Windows 会提示来源未知）

## 后续想法

- 壁纸切换过渡、轮播 / 定时切换
- 多显示器独立壁纸
- 内置 HTML 模板（粒子、时钟、天气）
- 更多 Provider（本地 SD、自建接口）
- 壁纸社区、插件系统

## 已知风险

| 风险 | 状态 | 说明 |
|---|---|---|
| Windows 24H2 WorkerW 兼容性 | 待验证 | 注入逻辑依赖 Explorer 的 WorkerW 窗口，系统大版本更新可能变 |
| sql.js 大数据量性能 | 关注中 | 壁纸数量大时考虑换 better-sqlite3（需重编译原生模块，本轮刻意移除） |
| AI 调用成本 | 关注中 | 开发期使用免费额度 |
| 无代码签名 | 已知 | 安装时 SmartScreen 会拦，需用户手动放行 |
