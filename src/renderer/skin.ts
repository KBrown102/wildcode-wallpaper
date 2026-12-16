import { create } from 'zustand';

/**
 * 界面皮肤：把壁纸库里的图片 / HTML / 视频铺到软件窗口背景。
 *
 * 和主题的分工：主题管颜色（改 CSS 变量），皮肤管背景（改一层 DOM）。
 * 两者互不干扰，可以同时用，也可以只开一个。
 */

export type SkinMedia = 'image' | 'video' | 'html' | null;

interface SkinState {
  /** 选中的壁纸 id，空字符串表示不启用皮肤 */
  skinId: string;
  fit: 'cover' | 'contain' | 'tile' | 'center';
  /** 背景压黑的浓度 0-80 */
  dim: number;
  muted: boolean;
  volume: number;
  paused: boolean;
  /** 解析后的实际资源，由主进程给出可加载地址 */
  media: SkinMedia;
  url: string;
  name: string;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  pick: (id: string) => Promise<void>;
  setFit: (fit: SkinState['fit']) => void;
  setDim: (dim: number) => void;
  setVideo: (patch: Partial<Pick<SkinState, 'muted' | 'volume' | 'paused'>>) => void;
  /** 壁纸被删或改名后重新解析一次，找不到就自动退回无皮肤 */
  refresh: () => Promise<void>;
}

async function persist(key: string, value: unknown) {
  try {
    await window.api.settings.set(key, value);
  } catch {
    // 落盘失败不影响当前会话的显示
  }
}

export const useSkin = create<SkinState>((set, get) => ({
  skinId: '',
  fit: 'cover',
  dim: 32,
  muted: true,
  volume: 40,
  paused: false,
  media: null,
  url: '',
  name: '',
  hydrated: false,

  hydrate: async () => {
    if (get().hydrated) return;
    const api = window.api;
    const [skinId, fit, dim, muted, volume, paused] = await Promise.all([
      api.settings.get('skinId'),
      api.settings.get('skinFit'),
      api.settings.get('skinDim'),
      api.settings.get('skinMuted'),
      api.settings.get('skinVolume'),
      api.settings.get('skinPaused'),
    ]);
    set({
      skinId: typeof skinId === 'string' ? skinId : '',
      fit: (fit as SkinState['fit']) || 'cover',
      dim: typeof dim === 'number' ? dim : 32,
      muted: muted !== false,
      volume: typeof volume === 'number' ? volume : 40,
      paused: paused === true,
      hydrated: true,
    });
    await get().refresh();
  },

  pick: async (id: string) => {
    set({ skinId: id });
    await persist('skinId', id);
    if (!id) {
      set({ media: null, url: '', name: '' });
      return;
    }
    await get().refresh();
  },

  setFit: (fit) => {
    set({ fit });
    void persist('skinFit', fit);
  },

  setDim: (dim) => {
    set({ dim });
    void persist('skinDim', dim);
  },

  setVideo: (patch) => {
    set(patch);
    if (patch.muted !== undefined) void persist('skinMuted', patch.muted);
    if (patch.volume !== undefined) void persist('skinVolume', patch.volume);
    if (patch.paused !== undefined) void persist('skinPaused', patch.paused);
  },

  refresh: async () => {
    const { skinId } = get();
    if (!skinId) {
      set({ media: null, url: '', name: '' });
      return;
    }
    const resolved = await window.api.wallpaper.resolveSkin(skinId);
    if (!resolved) {
      // 壁纸已经不在库里（被删了），把设置也清掉，免得每次启动都白找一遍
      set({ skinId: '', media: null, url: '', name: '' });
      await persist('skinId', '');
      return;
    }
    set({ media: resolved.type, url: resolved.url, name: resolved.name });
  },
}));
