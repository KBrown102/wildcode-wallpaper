# WildCode 桌面壁纸 — 开发进度

> 最后更新：2026-12-31 ｜ 当前版本 v0.8.1

## 当前阶段

v0.8.1 把 AI 生成补齐到三类：图片、HTML、视频。视频支持三套异步任务规范（Agnes / 豆包 Seedance / OpenAI Sora），界面上按「接口规范」切换，时长、分辨率、画幅的候选跟着规范走；生图尺寸按所选平台的预设收窄；壁纸库支持拖动排序，内置壁纸固定在前。页面结构、皮肤、托盘已在 0.6–0.8 之间完成；自动更新已切回 GitHub Releases 直连。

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

- [x] 改名 WildCode 桌面壁纸（包名 `wildcode-wallpaper`，appId `com.wildcode.wallpaper`）
- [x] 五套成套主题：岩灰 / 暮海 / 松风 / 砂野 / 墨笺，每套含配色 + 自带背景素材，设置页缩略图卡片即时切换
- [x] 自定义强调色，留空则跟随主题预设
- [x] 全局 CSS 变量化，强调色梯度由 `--accent-rgb` 推导
- [x] antd token 跟随主题，主按钮字色按强调色明暗自动切换
- [x] 新应用图标（`build/icon.png` / `build/icon.ico`）
- [x] 界面去模板化：去掉渐变标题、毛玻璃卡片、整块强调色选中态

### 界面皮肤与外壳（v0.3.0 新增）

- [x] 背景皮肤：把库里的图片 / HTML / 视频铺到软件窗口背景，面板转半透明模糊
- [x] 四档适配（填满 / 完整 / 平铺 / 居中）、0–80% 暗化浓度
- [x] 视频皮肤静音起播、右下角常驻控制条（暂停 / 静音 / 音量），自动播放被拦时提示
- [x] 皮肤存壁纸 id，壁纸被删后启动自动退回无皮肤
- [x] 悬浮面板式外壳：52px 顶栏 + 分组侧边栏 + 内容面板，14px 圆角统一样式
- [x] 顶栏自绘窗口按钮（最小化 / 最大化 / 关闭），版本号取自 package.json
- [x] 壁纸库首卡：当前桌面壁纸 + 图片 / HTML / 视频数量统计
- [x] 文档里的仓库地址更正为 `github.com/KBrown102/wildcode-wallpaper`

### 图标与命名（v0.3.1 新增）

- [x] 图标重做：改成和 WildCode 系统工具箱同一构造——浅灰白实心主体 `#ECF2FA` + 深蓝细描边 `#2F3F5D` + 主题色 `#56A08A` 实心部件，母题为两张叠卡
- [x] ico 分层绘制：48 及以上用完整版 `build/icon.png`（叠卡），16/24/32 用简化版 `build/icon-simple.png`（单卡、描边加粗），16px 仍可辨认
- [x] `scripts/make-icon.js` 支持两张源图分层出 ico
- [x] 顶栏 logo 换成简化版（26px 下叠卡会糊）
- [x] 产品名去掉"工具"二字，统一为 `WildCode 桌面壁纸`（productName / 快捷方式 / 窗口标题 / 托盘 / 关闭对话框）
- [x] 品牌规范写进 README「品牌」一节，供系列后续工具沿用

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
- [ ] 代码签名：没有证书，本轮决定不做，打包跳过签名。影响与后续补法见 README「代码签名」一节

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
