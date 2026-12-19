import { create } from 'zustand';
import {
  THEMES,
  DEFAULT_THEME,
  findTheme,
  normalizeThemeId,
  resolveAccent,
  isValidHex,
} from '../shared/theme';
import { THEME_BACKDROPS } from './theme-assets';

/**
 * 渲染进程主题运行时
 * 主题表在 shared/theme.ts（主进程也要用），这里只负责把主题落到 :root 变量上。
 * 页面所有颜色都读这些变量，换主题不需要重渲染任何组件。
 */

export { THEMES, DEFAULT_THEME, resolveAccent, findTheme };

/** 当前主题自带背景图 URL；纯配色主题返回 undefined */
export function getThemeBackdrop(themeId: string): string | undefined {
  const spec = findTheme(themeId);
  return spec.backdrop ? THEME_BACKDROPS[spec.backdrop] : undefined;
}

/** 当前主题规格（含背景压黑浓度、适配方式） */
export function getThemeSpec(themeId: string) {
  return findTheme(themeId);
}

/** hex 转 rgb 三元组，供 CSS 里 rgba(var(--accent-rgb), .2) 使用 */
function hexToRgb(hex: string): [number, number, number] {
  const v = hex.replace('#', '');
  const full = v.length === 3 ? v.split('').map((c) => c + c).join('') : v;
  const n = parseInt(full, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

/** 往白色混，得到同色系的浅色，用于强调文字 */
function lighten(hex: string, amount = 0.34): string {
  const [r, g, b] = hexToRgb(hex);
  const mix = (c: number) => Math.round(c + (255 - c) * amount);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

function isLightColor(hex: string): boolean {
  const [r, g, b] = hexToRgb(hex);
  return (r * 299 + g * 587 + b * 114) / 1000 > 150;
}

/**
 * 把主题落到 :root 上。
 */
export function applyTheme(themeId: string, accent?: string): void {
  const spec = findTheme(themeId);
  const brand = accent && isValidHex(accent) ? accent : spec.accent;
  const root = document.documentElement;

  root.dataset.theme = spec.id;
  root.style.setProperty('--color-bg-base', spec.base);
  root.style.setProperty('--color-bg-panel', spec.panel);
  root.style.setProperty('--color-brand', brand);
  root.style.setProperty('--color-brand-light', lighten(brand, 0.34));
  root.style.setProperty('--accent-rgb', hexToRgb(brand).join(', '));
  root.style.setProperty('--color-on-brand', isLightColor(brand) ? '#101114' : '#F4F5F6');
}

interface ThemeState {
  themeId: string;
  accent: string;
  hydrated: boolean;
  setTheme: (themeId: string, accent?: string) => void;
  hydrate: () => Promise<void>;
}

export const useTheme = create<ThemeState>((set) => ({
  themeId: DEFAULT_THEME,
  accent: '',
  hydrated: false,

  setTheme: (themeId, accent = '') => {
    applyTheme(themeId, accent);
    set({ themeId: normalizeThemeId(themeId), accent });
  },

  hydrate: async () => {
    try {
      const api = (window as any).api;
      const [storedTheme, storedAccent] = await Promise.all([
        api.settings.get('theme'),
        api.settings.get('accent'),
      ]);
      const themeId = normalizeThemeId(typeof storedTheme === 'string' ? storedTheme : '');
      const accent = typeof storedAccent === 'string' ? storedAccent : '';
      applyTheme(themeId, accent);
      set({ themeId, accent, hydrated: true });
    } catch {
      applyTheme(DEFAULT_THEME);
      set({ hydrated: true });
    }
  },
}));
