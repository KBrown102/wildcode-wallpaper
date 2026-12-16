/**
 * 主题表：主进程与渲染进程共用
 * 主进程用它决定窗口启动底色（避免主题不符闪一下），渲染进程用它在设置页画色卡。
 * 参考 WildCode 系统优化工具箱：几套主题只差底色和强调色，版式配方不动。
 */
export interface ThemeSpec {
  id: string;
  label: string;
  /** 窗口底色 */
  base: string;
  /** 一级面板（侧边栏、筛选条）底色 */
  panel: string;
  /** 强调色 */
  accent: string;
}

export const THEMES: ThemeSpec[] = [
  {
    id: 'graphite',
    label: '石墨',
    base: '#121316',
    panel: '#17181C',
    accent: '#8A95A6',
  },
  {
    id: 'deep',
    label: '深海',
    base: '#0D1219',
    panel: '#121821',
    accent: '#6F93CD',
  },
  {
    id: 'pine',
    label: '松林',
    base: '#0E1413',
    panel: '#131A18',
    accent: '#68A089',
  },
  {
    id: 'clay',
    label: '陶土',
    base: '#141110',
    panel: '#1A1614',
    accent: '#BD875E',
  },
  {
    id: 'paper',
    label: '夜纸',
    base: '#161513',
    panel: '#1B1A17',
    accent: '#A9997A',
  },
];

export const DEFAULT_THEME = 'graphite';

export function findTheme(themeId: string): ThemeSpec {
  return THEMES.find((t) => t.id === themeId) || THEMES[0];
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
