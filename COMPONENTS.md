# WildCode 桌面壁纸 — 组件清单

> 最后更新：2026-12-16

只有三个独立组件，其余都是页面级实现。页面之间没有抽公共卡片组件，样式统一走 `global.css` 的类与 CSS 变量。

## Layout/TitleBar

`src/renderer/components/Layout/TitleBar.tsx`

自定义顶栏，52px 高（`.app-head.panel`）。窗口是 `frame:false` 固定尺寸，左侧品牌区（26px 应用图标 + WildCode + 桌面壁纸 + 版本号）靠 CSS `-webkit-app-region: drag` 承担拖拽，右侧三枚按钮调 `window.api.system.minimize/maximize/close`。

无 props。`maximized` 从 `window.api.system.isMaximized()` 初始化，之后订阅 `onMaximizeChange` 增量更新——主进程在 `maximize` / `unmaximize` 事件里推给渲染层。最大化/还原图标是手写的两个 SVG（`MaximizeIcon` / `RestoreIcon`），不用 lucide，为的是按 Windows 原生样式对齐 1.1px 描边。

窗口配置是 `resizable: false`（只禁鼠标拖边）+ `maximizable: true`，所以缩放按钮始终可用。

## Layout/Sidebar

`src/renderer/components/Layout/Sidebar.tsx`

浮动面板里的分组侧边栏，宽 168px，自己用 `useNavigate` / `useLocation` 读路由。

结构分两组：「内容」（壁纸库 / AI 生成 / 收藏）、「应用」（设置）。组名是小号灰字标签，组与组之间留空档。品牌区不在侧边栏，已经上移到顶栏。

选中态是极淡底色 + 文字转高亮色，换肤自动跟随。图标来自 `lucide-react`（LayoutGrid / Sparkles / Heart / Settings），16px、1.8 描边。

## CloseDialog

`src/renderer/components/CloseDialog.tsx`

关闭窗口时的三选一浮层。

**Props**
- `open: boolean`
- `onResponse: (action: 'tray' | 'quit' | 'cancel', remember: boolean) => void`

**行为**：卡片底色取 `--color-bg-panel`，遮罩用 `backdrop-filter: blur(4px)`（全项目唯一保留模糊的地方）。三个按钮分别是「最小化到托盘」「退出程序」「取消」，底部有「记住选择」勾选。

---

## 页面

| 页面 | 文件 | 说明 |
|---|---|---|
| 壁纸库 | `pages/Gallery.tsx` | 类型筛选、标签筛选、导入（图片/HTML 文件/HTML 文件夹/视频）、卡片网格、设为壁纸、收藏、删除 |
| AI 生成 | `pages/Generate.tsx` | 图片生成 / HTML 生成双 Tab，接口配置（Provider 预设、API Key、Base URL、模型）、提示词、生成历史 |
| 详情 | `pages/Detail.tsx` | 图片预览、视频播放器（进度/音量/全屏/预览时长限制）、HTML iframe 实时预览、应用到桌面、收藏、打开目录、删除 |
| 收藏 | `pages/Favorites.tsx` | 已收藏壁纸网格，空态提示去壁纸库点心形 |
| 设置 | `pages/Settings.tsx` | 外观（五套主题 + 自定义强调色）、AI 配置、数据目录、开机自启等 |

## 主题运行时

`src/renderer/theme.ts` 不是组件，但所有页面都依赖它：

- `applyTheme(themeId, accent)` — 把颜色写到 `document.documentElement` 的 CSS 变量
- `useTheme()` — zustand store，字段 `themeId` / `accent` / `hydrated`，方法 `setTheme` / `setAccent` / `hydrate`

`hydrate()` 从 `window.api.settings.get('theme' | 'accent')` 读回上次的选择，所以在 `App.tsx` 挂载时调一次。设置页切换主题直接调 `setTheme`，即时落盘。

## 共享样式类

定义在 `src/renderer/styles/global.css`：

| 类 | 用途 |
|---|---|
| `.app-container` / `.app-body` / `.app-content` | 整体三栏骨架，内容区带 32px 内边距与标题栏留白 |
| `.glass-card` / `.glass-card:hover` | 卡片底子：底色分层 + 1px 内高光，hover 只变底色和边框 |
| `.glass-overlay` | 浮层专用，唯一使用 `backdrop-filter` 的类 |
| `.sidebar` / `.sidebar-item` / `.sidebar-item.active` | 侧边栏与菜单项 |
| `.titlebar` / `.titlebar-drag` / `.titlebar-controls` | 标题栏与拖拽区 |
| `.dc-preview-box` / `.dc-controls` / `.dc-vol` | 详情页播放器、控件层、音量滑块（写在 Detail.tsx 内的 `<style>`） |

写新样式时用变量（`--surface-*`、`--brand-a*`、`--color-*`），不要写死颜色值。
