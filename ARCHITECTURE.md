# WildCode 桌面壁纸工具 — 技术架构

> 最后更新：2026-12-16

## 整体架构

```
┌──────────────────────────────────────────────────────────────┐
│                    Electron Renderer Process                  │
│  ┌──────────┐  ──────────┐  ┌──────────┐  ┌──────────────┐ │
│  │ 壁纸库    │  │ AI 生成  │  │ 收藏     │  │   设置页面   │ │
│  └────┬─────┘  └────┬─────┘  └────┬─────┘  └──────┬───────┘ │
│       ──────────────┴─────────────────────────────┘         │
│                         IPC (contextBridge)                    │
├──────────────────────────────────────────────────────────────┤
│                     Electron Main Process                     │
│  ─────────────────────────────────────────────────────────┐ │
│  │                    IPC Handler Layer                     │ │
│  └────┬──────────────┬──────────────┬──────────────┬───────┘ │
│       │              │              │              │           │
│  ┌────▼────┐   ┌─────▼─────┐  ┌────▼────┐  ┌─────▼─────┐   │
│  │Wallpaper│   │    AI     │  │  File   │  │  Settings │   │
│  │ Engine  │   │  Service  │  │ Manager │  │  Manager  │   │
│  └────┬────┘   └─────┬─────┘  └────┬────┘  └───────────┘   │
│       │              │              │                         │
│  ┌────▼──────────────▼──────────────▼──────────────────┐    │
│  │              Native Bridge (Win32 FFI)               │    │
│  │  SystemParametersInfoW · FindWindow · SetParent · …  │    │
│  └──────────────────────────────────────────────────────┘    │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐    │
│  │              SQLite (wallpaper.db)                    │    │
│  └──────────────────────────────────────────────────────┘    │
└──────────────────────────────────────────────────────────────┘
```

## 进程职责

### 主进程（Main Process）

负责所有系统级操作：

- **Wallpaper Engine**：图片壁纸（SystemParametersInfoW）和 HTML 壁纸（WorkerW 注入）
- **Native Bridge**：通过 koffi 调用 Win32 API（无需 C++ 编译工具链）
- **AI Service**：管理 AI Provider，调用外部 API
- **File Manager**：文件存储、缩略图生成、目录管理
- **Database**：SQLite 数据持久化
- **Settings**：应用配置管理

### 渲染进程（Renderer Process）

只负责 UI 展示和用户交互：

- 通过 contextBridge 暴露的受限 API 与主进程通信
- 无法直接访问文件系统或系统 API
- 所有数据通过 IPC 获取和提交

### 预加载脚本（Preload）

- 使用 contextBridge 安全桥接
- 只暴露必要的 IPC 方法，不暴露 ipcRenderer 本身
- 定义 TypeScript 类型确保调用安全

## 核心模块

### Wallpaper Engine

```
WallpaperManager (总控)
├── ImageWallpaper (图片壁纸)
│   └── SystemParametersInfoW + 注册表样式控制
├── HTMLWallpaper (HTML 动态壁纸)
│   ├── WorkerW 查找与注入
│   ├── BrowserWindow 管理（透明无边框）
│   └── 心跳检测与恢复机制
└── VideoWallpaper (视频壁纸)
    └── 临时 HTML 包一层 <video loop> ，复用 WorkerW 注入通道
```

### AI Service

```
AIProviderRegistry (注册表)
├── IAIProvider (接口)
│   ├── generateImage()
│   ├── generateHTML()
│   └── checkAvailability()
├── OpenAIProvider (DALL·E + GPT-4o)
├── LocalSDProvider (预留)
└── CustomProvider (OpenAI 兼容 API)
```

### File Manager

```
FileManager
├── 壁纸存储（images/、html/、generated/）
├── 缩略图生成（sharp + capturePage）
├── 文件导入（图片 + HTML 目录）
└── 路径管理与校验
```

## 数据流

### 设置图片壁纸

```
用户点击"设为壁纸"
  → Renderer 调用 api.wallpaper.setImage(id, style)
    → IPC Handler 接收
      → WallpaperManager 查询数据库获取文件路径
        → ImageWallpaper 调用 SystemParametersInfoW
          → 更新数据库 lastUsedAt
            → 返回成功状态
              → Renderer 更新 UI
```

### 设置 HTML 壁纸

```
用户点击"设为壁纸"
  → Renderer 调用 api.wallpaper.setHTML(id)
    → IPC Handler 接收
      → HTMLWallpaper 创建/复用 BrowserWindow
        → 加载 HTML 入口文件
          → WorkerW 注入（SetParent）
            → 更新数据库状态
              → 返回成功状态
                → Renderer 更新 UI
```

### AI 生成图片

```
用户输入描述并点击生成
  → Renderer 调用 api.ai.generateImage(params)
    → IPC Handler 接收
      → AIProviderRegistry 获取当前 Provider
        → OpenAIProvider 调用 DALL·E API
          → 下载图片到本地
            → FileManager 生成缩略图
              → Database 写入壁纸记录 + 生成记录
                → 返回结果（图片路径 + 缩略图）
                  → Renderer 跳转到壁纸库展示
```

## 技术依赖

| 依赖 | 用途 | 版本要求 |
|------|------|---------|
| electron | 应用框架 | ^31.7.7 |
| react + react-dom | UI 框架 | ^18.3.1 |
| typescript | 类型系统 | ^5.5.4 |
| vite | 构建工具 | ^5.4.0 |
| antd + @ant-design/icons | UI 组件库与图标 | ^5.20.0 / ^5.6.1 |
| lucide-react | 侧边栏与标题栏线性图标 | ^0.427.0 |
| zustand | 主题状态（轻量，只存 themeId/accent） | ^4.5.4 |
| koffi | Win32 API 调用（FFI，无需编译） | ^3.1.0 |
| sharp | 图片缩放与缩略图 | ^0.33.4 |
| sql.js | 数据库（WASM 实现） | ^1.14.1 |
| @ffmpeg-installer/ffmpeg | 视频抽帧生成缩略图 | ^1.1.0 |
| uuid | 主键生成 | ^10.0.0 |
| electron-builder | 打包分发 | ^25.1.8 |

## 主题模块

主题要跨进程共享：主进程创建窗口时得知道底色，渲染进程要写 CSS 变量。

```
src/shared/theme.ts          主题表、resolveAccent()、onAccentText()、isValidHex()
src/renderer/theme.ts        applyTheme() 写 CSS 变量 + zustand store（themeId/accent/hydrated）
src/renderer/styles/global.css  :root 变量与所有组件样式
```

`applyTheme()` 覆盖 `document.documentElement` 上的 `--color-bg-base`、`--color-bg-panel`、`--color-brand`、`--color-brand-light`、`--accent-rgb`、`--color-on-brand`，其余强调色梯度（`--brand-a06` 到 `--brand-a50`）由 `--accent-rgb` 在 CSS 里推导。换肤只改变量，React 组件不重渲染。

appId、窗口底色、antd token 三处都要跟着主题走：窗口底色取 `findTheme(getSetting('theme')).base`，antd 的 `colorPrimary` 取 `resolveAccent()`，主按钮字色取 `onAccentText()`。

## 类型约定

`window.api` 的类型只在 `src/renderer/api.d.ts` 声明一次（`AppApi` 接口 + `declare global`）。各页面不要再写 `declare global interface Window`，重复声明会触发 TS2717 合并冲突。

`AppSettings` 定义在 `src/shared/types.ts`，主进程的 settings-service 用 `import type` 引用并 re-export，渲染进程直接引用 shared 里的定义。
