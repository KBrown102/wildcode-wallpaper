/**
 * 主题表：主进程与渲染进程共用
 * 主进程用它决定窗口启动底色（避免主题不符闪一下），渲染进程用它在设置页画主题卡。
 *
 * 每套主题 = 一套配色 + 一张自带背景素材。背景文件名只存相对名，实际资源由渲染层
 * 从 themes/assets 引入；主进程不读图片。
 */

export type ThemeFit = 'cover' | 'contain' | 'tile' | 'center';

export interface ThemeSpec {
  id: string;
  label: string;
  /** 窗口底色 */
  base: string;
  /** 一级面板（侧边栏、筛选条）底色 */
  panel: string;
  /** 强调色 */
  accent: string;
  /** 自带背景素材文件名（renderer/themes/assets 下），无则为纯配色主题 */
  backdrop?: string;
  /** 背景压黑浓度 0-80 */
  backdropDim?: number;
  /** 背景适配方式 */
  backdropFit?: ThemeFit;
}

export const THEMES: ThemeSpec[] = [
  {
    id: 'rock',
    label: '岩灰',
    base: '#121316',
    panel: '#17181C',
    accent: '#8A95A6',
    backdrop: 'rock.jpg',
    backdropDim: 32,
    backdropFit: 'cover',
  },
  {
    id: 'sea',
    label: '暮海',
    base: '#0D1219',
    panel: '#121821',
    accent: '#6F93CD',
    backdrop: 'sea.jpg',
    backdropDim: 32,
    backdropFit: 'cover',
  },
  {
    id: 'pine',
    label: '松风',
    base: '#0E1413',
    panel: '#131A18',
    accent: '#68A089',
    backdrop: 'pine.jpg',
    backdropDim: 34,
    backdropFit: 'cover',
  },
  {
    id: 'sand',
    label: '砂野',
    base: '#141110',
    panel: '#1A1614',
    accent: '#BD875E',
    backdrop: 'sand.jpg',
    backdropDim: 36,
    backdropFit: 'cover',
  },
  {
    id: 'paper',
    label: '墨笺',
    base: '#161513',
    panel: '#1B1A17',
    accent: '#A9997A',
    backdrop: 'paper.jpg',
    backdropDim: 40,
    backdropFit: 'cover',
  },
];

export const DEFAULT_THEME = 'rock';

/** 旧版主题 id 映射，老用户设置里存的是旧 id，启动时归并到新表 */
const LEGACY_IDS: Record<string, string> = {
  graphite: 'rock',
  deep: 'sea',
  pine: 'pine',
  clay: 'sand',
  paper: 'paper',
};

/** 归一化主题 id：旧 id 翻译成新 id，非法 id 回退默认 */
export function normalizeThemeId(themeId: string): string {
  const mapped = LEGACY_IDS[themeId] ?? themeId;
  return THEMES.some((t) => t.id === mapped) ? mapped : DEFAULT_THEME;
}

export function findTheme(themeId: string): ThemeSpec {
  return THEMES.find((t) => t.id === normalizeThemeId(themeId)) || THEMES[0];
}

export function isValidHex(color: string): boolean {
  return /^#[0-9a-fA-F]{6}$/.test(color);
}

/** 当前主题的强调色（含自定义覆盖） */
export function resolveAccent(themeId: string, accent: string): string {
  if (accent && isValidHex(accent)) return accent;
  return findTheme(themeId).accent;
}

/** 强调色上该用深字还是浅字：中等亮度的青绿/砂色配白字对比不够 */
export function onAccentText(hex: string): string {
  if (!isValidHex(hex)) return '#F4F5F6';
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const luminance = (r * 299 + g * 587 + b * 114) / 1000;
  return luminance > 140 ? '#101114' : '#F4F5F6';
}
