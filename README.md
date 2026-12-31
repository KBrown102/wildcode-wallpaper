# WildCode 桌面壁纸

把 AI 生成的东西直接铺到桌面上：图片、HTML 动态页面、视频，都能一键设为壁纸。

基于 Electron 的 Windows 桌面壁纸应用。除了常规图片壁纸，它能把**完整的 HTML 页面**渲染成桌面背景（WorkerW 注入，与桌面图标共存），也能导入本地网页作品、视频当壁纸。

## 特性

- **AI 生成壁纸**：接 OpenAI 兼容接口，图片走生图模型、HTML 壁纸走对话模型，也可对接 Anthropic 或自填 Base URL；生图尺寸跟着所选平台的预设收窄
- **AI 视频壁纸**：三套异步任务规范可选——Agnes（`/videos` + `/agnesapi`）、豆包 Seedance（`/contents/generations/tasks`）、OpenAI Sora（`/videos` + `/content`），时长、分辨率、画幅档位按规范切换
- **HTML 动态壁纸**：整页 HTML/CSS/JS 渲染到桌面层，可交互，不是截图
- **视频壁纸**：mp4 / webm / avi / mov / mkv，自动抽帧生成缩略图；时长与分辨率用包内 ffmpeg 解析，机器上装了 ffprobe 时优先用 ffprobe
- **壁纸库**：图片、HTML 目录、视频统一导入，支持标签、收藏、搜索、缩略图预览，自己存进来的壁纸可拖动排序（内置壁纸固定在前面）
- **主题包**：岩灰 / 暮海 / 松风 / 砂野 / 墨笺五套成套主题，每套含一套配色和一张自带背景素材，选中后同时生效；强调色可自定
- **界面皮肤**：把壁纸库里的图片、HTML 页面、视频铺到软件窗口背景，面板自动变半透明；和桌面壁纸各用各的
- **5 种显示风格**：填充 / 适应 / 拉伸 / 平铺 / 居中
- **生成历史**：记录每次的提示词、模型与结果，可回溯复用
- **系统托盘**：常驻托盘，关闭窗口默认收进托盘继续显示壁纸，首次关闭会弹一次托盘气泡说明；托盘右键菜单可切开机自启、关闭窗口时收进托盘、检查更新，设置里也能改关窗行为
- **数据本地**：壁纸库存本机 SQLite，API Key 与设置写本机 `%APPDATA%\WildCode\Wallpaper\settings.json`（首次启动自动从旧版 `%APPDATA%\deskcanvas\settings.json` 复制迁移），不外传

## 官网

产品主页：<https://wallpaper.wildcode.cn>

页面源码在 [`site/`](site/)，图片素材托管在阿里云 OSS（`wildcode-img/wallpaper/`）。修改 `site/` 下的文件并推送到 `main` 后，GitHub Actions 会自动发布到 GitHub Pages。

## 下载

到 [Releases](https://github.com/KBrown102/wildcode-wallpaper/releases) 下载 NSIS 安装版或便携版。官网下载按钮与自动更新都走 GitHub Releases（`publish` 为 generic provider，指向 `https://github.com/KBrown102/wildcode-wallpaper/releases/latest/download/`）。发版时把安装包、便携版、blockmap、`latest.yml` 和 `SHA256SUMS-<version>.txt` 上传到 GitHub Release。

## 快速开始

> Windows 10/11，Node.js 18+。Windows 24H2 的 WorkerW 兼容性验证进度见 [STATUS.md](STATUS.md)。

```bash
# 安装依赖
npm install

# 开发模式（主进程 + 渲染进程热更新）
npm run dev
```

首次使用到「AI 生成」页填 Provider、API Key、模型，然后就能生成壁纸。

## 构建打包

```bash
npm run build
```

产物在 `release/`：

- `WildCode-Wallpaper-Setup-<version>.exe` — NSIS 安装版（可选安装目录、建桌面快捷方式）
- `WildCode-Wallpaper-<version>-portable.exe` — 便携版

`build/icon.ico` 已随仓库提供（16/24/32/48/64/128/256 多尺寸），源图只有一张：

- `build/icon.svg` — 矢量源文件（WildCode 黑金代码框 + 白色相片卡片）
- `build/icon.png` — 1024×1024 透明底导出图，所有尺寸都从它缩
- `build/icon.ico` — 由 `icon.png` 生成的多尺寸 ICO

改完 `icon.svg` 后先导出一张 1024×1024 透明 PNG 覆盖 `build/icon.png`，再重跑：

```bash
node scripts/make-icon.js
```

它会重新生成 `build/icon.ico`，打包时 electron-builder 读的就是这个文件。顶栏那个 26px 的 logo 是 `src/renderer/assets/logo.png`，从 `icon.png` 缩到 256px，换图标时一并替换。

## 品牌

WildCode 是一个工具系列，这套图标规范是共用的，新工具照抄：

| 项 | 值 |
|---|---|
| 画布 | 1024×1024，透明底，图形居中，四周留白约 2%（64 网格 1.25 格） |
| 底板 | 深墨圆角方块 `#272C39 → #0E1118`，圆角约 22% |
| 边框 | 金色细描边 `#F7DF93 → #E88F2E`，内侧 1.15 格 |
| 品牌符号 | 两侧金色花括号 `{ }`，把主体框在中间（和野码标志同构） |
| 主体 | 白色实心 `#FFFFFF`（95% 不透明），大块占位，保证 16px 可辨 |
| 产品色 | 只做内发光和局部细节，不铺满底板 |

产品色分配：壁纸 `#3BD7B5` 青绿（山景 + 内发光）、工具箱 `#FF9A4A` 暖橙（锁扣 + 内发光）、桌面整理 `#6F8CFF` 蓝紫（内发光）。后续工具沿用同一套黑金括号，换自己的产品色即可。

命名同样统一：`WildCode` + 一个具体名词（Toolbox / Wallpaper），界面顶栏里不写"工具""软件"这类后缀，版本号跟在后面当副信息。

## 代码签名

**暂时没签。** 手上没有代码签名证书，打包时 electron-builder 会跳过签名（日志里每个 exe 都是 `no signing info identified, signing is skipped`），发布的安装包和便携版都是未签名的裸包。

实际影响：Windows SmartScreen 第一次运行会拦一次，点「更多信息 → 仍要运行」能继续；个别杀软或企业管控策略会直接拦下，这种解释成本比技术成本高。

以后拿到证书再补，不需要改代码：

- 在 `electron-builder.json` 里配 `win.certificateFile` + `certificatePassword`
- 或者用 `CSC_LINK` / `CSC_KEY_PASSWORD` 环境变量
- 重新 `npm run build` 就会带上签名

自签名证书（`New-SelfSignedCertificate` + signtool）技术上可行，但只对自己机器或手动信任过证书的机器有效，对外发布等于没签，所以不走这条路。

## 技术栈

| 领域 | 技术 |
|------|------|
| 应用框架 | Electron 31 |
| 界面 | React 18 + TypeScript + Ant Design 5 + zustand |
| 构建 | Vite 5 |
| 本地存储 | SQLite（sql.js，WASM 实现，无需编译） |
| Win32 调用 | koffi（FFI，不需要 C++ 工具链） |
| 图片处理 | sharp |
| 视频抽帧 | @ffmpeg-installer/ffmpeg |
| 打包 | electron-builder（NSIS / Portable） |

## 项目结构

```
src/
├── main/          # Electron 主进程
│   ├── config/    #   数据目录、启动配置
│   ├── database/  #   SQLite 数据访问（Repository 模式）
│   ├── ipc/       #   IPC Handler
│   ├── native/    #   Win32 原生调用（WorkerW 注入）
│   ├── services/  #   AI / 文件 / 设置 / 托盘 / 缩略图
│   └── wallpaper/ #   壁纸引擎（图片 + HTML + 视频）
├── preload/       # contextBridge 安全桥接层
├── renderer/      # React 界面（壁纸库 / 生成 / 收藏 / 历史 / 详情 / 设置）
│   ├── theme.ts   #   主题运行时（写到 CSS 变量）
│   ├── skin.ts    #   界面皮肤运行时（背景层状态）
│   └── api.d.ts   #   window.api 全局类型
└── shared/        # 主进程与渲染进程共用：类型、主题表
```

## 换肤怎么做的

主题表放在 `src/shared/theme.ts`（主进程与渲染共用，只存配色与背景文件名），主进程用它决定启动底色（避免主题不符时闪一下），渲染进程用它画设置页的主题卡片。

每套主题定义：窗口底色、面板底色、强调色，外加一张自带背景素材（`src/renderer/themes/assets/` 下的 jpg），以及背景压黑浓度、适配方式。配色写到 CSS 变量，背景素材由 `src/renderer/theme-assets.ts` 引入并挂到背景层。

背景来源两级：优先用户在壁纸库里选的皮肤；没选皮肤时，用当前主题自带的背景素材。换主题时只改 `--accent-rgb` 和底色，所有按钮、标签、选中态的透明度层次自动跟着变。要加新主题，在 `THEMES` 数组加一项、在 `assets/` 放背景图、在 `theme-assets.ts` 补一行 import 即可。

## 界面皮肤怎么做的

主题管颜色，皮肤管背景，两套互不干扰。皮肤存的是壁纸 id 而不是文件路径，壁纸被删掉之后启动时会自动退回无皮肤。

主进程 `wallpaper:resolveSkin` 把 id 解析成可加载地址：HTML 壁纸如果存的是目录，会自动定位到里面的 `index.html`。渲染进程按类型分流：图片走 CSS `background-image`（四档适配 cover / contain / tile / center），HTML 走 `<iframe sandbox="allow-scripts">` 且不吃鼠标，视频走 `<video muted loop playsInline>`。

面板默认是近似实底的 `--color-bg-panel`，挂上皮肤后改成 72% 透明度加 `backdrop-filter: blur(22px)`，同时窗口底色转透明，背景才透得出来。压暗靠一层可调浓度的黑色遮罩（0–80%），保证面板上的字始终看得清。

视频皮肤优先静音起播（一定放行），起来之后按上次设的音量试一次，被自动播放策略挡住就退回静音继续播，右下角留一个常驻控制条。

## 自动更新怎么做的

走 `electron-updater` 的 generic provider，指向 GitHub Releases 的 `releases/latest/download/`。地址写在 `electron-builder.json` 的 `publish` 段，打包时自动生成两个文件：`app-update.yml` 随安装包进 resources，`latest.yml` 放在产物目录里发给用户比对版本。

运行顺序：启动 30 秒后查一次 GitHub Release，同一天只查一次（日期记在 `settings.json` 的 `lastUpdateCheck`，只在真拿到结果时记账，失败不记，好让网络恢复后重启能补查）。查到了先不下载，在设置页「软件更新」里显示版本号和更新说明，点「下载」才开始拉；下完再点「重启并安装」才换版本。开发模式（`app.isPackaged === false`）和便携版直接跳过，免得覆盖开发环境或塞进临时目录。

## 文档

| 文档 | 内容 |
|------|------|
| [PRODUCT.md](PRODUCT.md) | 产品方向与功能优先级 |
| [DESIGN.md](DESIGN.md) | 视觉与交互风格 |
| [ARCHITECTURE.md](ARCHITECTURE.md) | 技术架构与模块设计 |
| [ROUTES.md](ROUTES.md) | 页面路由 |
| [COMPONENTS.md](COMPONENTS.md) | 组件清单 |
| [DATA.md](DATA.md) | 数据模型与数据库 |
| [API.md](API.md) | IPC 接口 |
| [TUTORIAL.md](TUTORIAL.md) | 使用教程（豆包生成 HTML → 导入应用） |
| [STATUS.md](STATUS.md) | 开发进度与待办 |

## License

[MIT](LICENSE) © WildCode
