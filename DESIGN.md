# WildCode 桌面壁纸 — 设计规范

> 最后更新：2026-12-16

## 视觉方向

暗色工具界面，不透明分层。层级靠底色明度差（1%–3%）和顶边一条 1px 内高光区分，不靠毛玻璃和描边框。整个界面只有一套配色，用户可在五套主题间切换，也可以自定强调色。

早期版本的紫色渐变 + 玻璃拟态已全部移除：渐变文字在暗底上糊边，`backdrop-filter` 一多就掉帧，而且紫靛配色是模板感最重的组合。

## 着色板

主题定义在 `src/shared/theme.ts`，主进程也要用它决定启动时的窗口底色。

| id | 名称 | base（底） | panel（面板） | accent（强调） | 背景素材 |
|---|---|---|---|---|---|
| `rock` | 岩灰（默认） | `#121316` | `#17181C` | `#8A95A6` | 夜色山峦 `rock.jpg` |
| `sea` | 暮海 | `#0D1219` | `#121821` | `#6F93CD` | 月夜海面 `sea.jpg` |
| `pine` | 松风 | `#0E1413` | `#131A18` | `#68A089` | 雾松林 `pine.jpg` |
| `sand` | 砂野 | `#141110` | `#1A1614` | `#BD875E` | 黄昏沙丘 `sand.jpg` |
| `paper` | 墨笺 | `#161513` | `#1B1A17` | `#A9997A` | 水墨远山 `paper.jpg` |

每套主题 = 一套配色 + 一张自带背景素材（`src/renderer/themes/assets/`，由 `theme-assets.ts` 引入挂到背景层）。没单独选皮肤时，窗口背景用当前主题素材；选了库里皮肤则优先皮肤。「玻璃配方」不变，只换底色、强调色和背景。强调色可被用户自定（任意 `#RRGGBB`），存进 settings 的 `accent` 字段，留空则跟随主题预设。

## CSS 变量体系

所有颜色写在 `src/renderer/styles/global.css` 的 `:root`，运行时由 `applyTheme()` 覆盖其中三项：`--color-bg-base`、`--color-bg-panel`、`--color-brand`、`--color-brand-light`、`--accent-rgb`、`--color-on-brand`。

强调色梯度不写死，全部由 `--accent-rgb` 推导：

```css
--brand-a06 到 --brand-a50   /* rgba(var(--accent-rgb), 0.06…0.50) */
```

换肤时只改变量，组件不重渲染。写新样式一律用变量，不要再出现 `rgba(108,92,231,x)` 这类硬编码。

### 中性色

| 变量 | 值 | 用途 |
|---|---|---|
| `--surface-03/04/05/06` | 白 3%–6% | 卡片、输入框、次级容器 |
| `--surface-08/10` | 白 8%–10% | 描边、hover |
| `--color-border` | 白 9% | 卡片边框 |
| `--color-border-light` | 白 6% | 卡片默认边框 |
| `--color-text-primary` | `#ECEDEF` | 标题、正文 |
| `--color-text-secondary` | 白 62% | 描述、辅助信息 |
| `--color-text-tertiary` | 白 38% | 占位符、元信息 |

### 语义色

跟着新配色降到低饱和：`success #4F9D7E`、`warning #C9A35F`、`error #C4695A`、`info #6F93CD`。

壁纸类型标识：图片用 success 绿，视频用暖橙 `#C08A5B`，HTML 用当前强调色。

### 强调色上的字

`onAccentText()` 按相对亮度判断：亮度 > 140 用 `#101114` 深字，否则 `#F4F5F6` 浅字。中等亮度的青绿、砂金配白字对比度不够，主按钮上的文字必须走这个函数。

## 字体

- 中文/英文：`'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', sans-serif`
- 正文 14px，页面标题 26px / 600，卡片标题 15–16px / 600，元信息 11–12px
- 暗底白字会显胖（光渗），`body` 字重整体下调到 350

## 圆角

| 元素 | 值 |
|---|---|
| 卡片 | 12px |
| 按钮 | 10px |
| 输入框 | 8px |
| 标签 | 6px |

## 卡片

```css
.glass-card {
  background: var(--color-bg-card);
  border: 1px solid var(--color-border-light);
  border-radius: 12px;
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05);
}
```

- hover 只改变底色和边框，不做 `translateY(-2px)` + 大阴影
- 只有真正叠在内容上的浮层（`.glass-overlay`，如关闭确认框）才用 `backdrop-filter`

## 布局

- 侧边栏 200px 固定，选中项用左侧 2px 竖条 + 极淡底色，不用整块强调色填充
- 内容区 32px 内边距，顶部额外留出 36px 标题栏高度
- 壁纸卡片网格自适应列数，最小卡片宽 232px，间距 16px
- 间距向 8 的倍数靠：紧凑 8、标准 16、宽松 24、区块 32

## 动效

- 微交互 160ms、面板切换 260ms，缓动 `cubic-bezier(0.4, 0, 0.2, 1)`
- 只给需要人注意的那一处动效：进度、状态徽章、换肤即时反馈
- 不做入场错峰动画、不做弹跳回弹、不做辉光脉冲

## 图标

- 使用 `@ant-design/icons`，尺寸 14px（卡片操作）、16px（列表）、20px（按钮内）
- 图标颜色跟随文字色或当前强调色
- 应用图标：深墨圆角底 + 圆角画框 + 青绿山峦 + 暖砂斜带，`build/icon.png`(1024/含 alpha) 与 `build/icon.ico`(16–256 多尺寸)

## 明确不做

- 渐变文字裁切（`background-clip: text`）
- 紫/靛/品红主色
- 大面积毛玻璃
- 装饰性编号、装饰性大标题
- 「即将上线」类占位文案
