import { contextBridge, ipcRenderer } from 'electron';

// 类型定义（与渲染进程共享）
export interface Wallpaper {
  id: string;
  name: string;
  type: 'image' | 'html' | 'video';
  filePath: string;
  thumbnailPath: string | null;
  resolution: string | null;
  duration: number | null;
  tags: string[];
  isFavorite: boolean;
  isAIGenerated: boolean;
  createdAt: string;
  lastUsedAt: string | null;
}

export interface ListFilter {
  type?: 'image' | 'html' | 'video';
  isFavorite?: boolean;
  isAIGenerated?: boolean;
  keyword?: string;
  sortBy?: 'createdAt' | 'lastUsedAt' | 'name';
  sortOrder?: 'asc' | 'desc';
  limit?: number;
  offset?: number;
}

export interface ImageGenParams {
  prompt: string;
  negativePrompt?: string;
  width?: number;
  height?: number;
  style?: string;
}

export interface HTMLGenParams {
  description: string;
  features?: string[];
  resolution?: { width: number; height: number };
  existingCode?: string;
}

/** 视频生成参数（Agnes Video 规范：时长 4-12 秒、分辨率为档位） */
export interface VideoGenParams {
  prompt: string;
  seconds?: number;
  size?: '720P' | '1080P' | '1K' | '2K';
  aspectRatio?: '16:9' | '9:16' | '4:3' | '3:4' | '1:1' | '21:9';
}

/** 视频生成进度 */
export interface VideoGenProgress {
  progress: number;
  status: string;
}

export interface ImageGenResult {
  success: boolean;
  imagePath?: string;
  error?: string;
}

export interface HTMLGenResult {
  success: boolean;
  entryPath?: string;
  fileCount?: number;
  error?: string;
}

export interface EvaluationCheck {
  id: string;
  name: string;
  status: 'pass' | 'warning' | 'fail';
  message: string;
  detail?: string;
}

export interface EvaluationResult {
  score: number;
  checks: EvaluationCheck[];
  suggestions: string[];
}

export interface ScreenInfo {
  width: number;
  height: number;
  scale: number;
}

export type UpdateStage =
  | 'idle'
  | 'checking'
  | 'available'
  | 'up-to-date'
  | 'downloading'
  | 'downloaded'
  | 'error'
  | 'unsupported';

export interface UpdateState {
  stage: UpdateStage;
  current: string;
  latest?: string;
  notes?: string;
  publishedAt?: string;
  releaseUrl?: string;
  percent?: number;
  transferred?: number;
  total?: number;
  bytesPerSecond?: number;
  message?: string;
  checkedAt?: string;
}

// 通过 contextBridge 暴露安全 API 给渲染进程
contextBridge.exposeInMainWorld('api', {
  // 壁纸操作
  wallpaper: {
    setImage: (id: string, style?: string) =>
      ipcRenderer.invoke('wallpaper:setImage', id, style),
    setHTML: (id: string) =>
      ipcRenderer.invoke('wallpaper:setHTML', id),
    setVideo: (id: string) =>
      ipcRenderer.invoke('wallpaper:setVideo', id),
    reset: () =>
      ipcRenderer.invoke('wallpaper:reset'),
    getCurrent: () =>
      ipcRenderer.invoke('wallpaper:getCurrent'),
    getCurrentId: () =>
      ipcRenderer.invoke('wallpaper:getCurrentId'),
    getFileUrl: (id: string) =>
      ipcRenderer.invoke('wallpaper:getFileUrl', id),
    resolveSkin: (id: string) =>
      ipcRenderer.invoke('wallpaper:resolveSkin', id),
    cancel: () =>
      ipcRenderer.invoke('wallpaper:cancel'),
  },

  // 壁纸库管理
  library: {
    list: (filter?: ListFilter) =>
      ipcRenderer.invoke('library:list', filter),
    listBuiltin: () =>
      ipcRenderer.invoke('library:listBuiltin'),
    add: (filePath: string) =>
      ipcRenderer.invoke('library:add', filePath),
    remove: (id: string) =>
      ipcRenderer.invoke('library:remove', id),
    update: (id: string, data: Partial<Wallpaper>) =>
      ipcRenderer.invoke('library:update', id, data),
    toggleFavorite: (id: string) =>
      ipcRenderer.invoke('library:toggleFavorite', id),
    reorder: (ids: string[]) =>
      ipcRenderer.invoke('library:reorder', ids),
    importHTML: (dirPath: string) =>
      ipcRenderer.invoke('library:importHTML', dirPath),
    importVideo: (filePath: string) =>
      ipcRenderer.invoke('library:importVideo', filePath),
  },

  // AI 生成
  ai: {
    generateImage: (params: ImageGenParams) =>
      ipcRenderer.invoke('ai:generateImage', params),
    generateHTML: (params: HTMLGenParams) =>
      ipcRenderer.invoke('ai:generateHTML', params),
    generateVideo: (params: VideoGenParams) =>
      ipcRenderer.invoke('ai:generateVideo', params),
    /** 订阅视频生成进度，返回取消订阅函数 */
    onVideoProgress: (callback: (progress: VideoGenProgress) => void) => {
      const listener = (_event: unknown, progress: VideoGenProgress) => callback(progress);
      ipcRenderer.on('ai:videoProgress', listener);
      return () => {
        ipcRenderer.removeListener('ai:videoProgress', listener);
      };
    },
    getProviders: () =>
      ipcRenderer.invoke('ai:getProviders'),
    getHistory: (limit?: number) =>
      ipcRenderer.invoke('ai:getHistory', limit),
    deleteHistory: (id: string) =>
      ipcRenderer.invoke('ai:deleteHistory', id),
  },

  // HTML 壁纸评测
  evaluate: {
    evaluateHTML: (wallpaperId: string) =>
      ipcRenderer.invoke('evaluate:html', wallpaperId),
    evaluateFile: (filePath: string) =>
      ipcRenderer.invoke('evaluate:file', filePath),
  },

  // 设置
  settings: {
    get: (key: string) =>
      ipcRenderer.invoke('settings:get', key),
    set: (key: string, value: unknown) =>
      ipcRenderer.invoke('settings:set', key, value),
    getAll: () =>
      ipcRenderer.invoke('settings:getAll'),
    setDataDir: (dataDir: string) =>
      ipcRenderer.invoke('settings:setDataDir', dataDir),
    getDataDir: () =>
      ipcRenderer.invoke('settings:getDataDir'),
    // 托盘里切换开机自启/收托盘时同步设置页表单
    onChanged: (callback: (key: string, value: unknown) => void) => {
      const listener = (_e: unknown, key: string, value: unknown) => callback(key, value);
      ipcRenderer.on('settings:changed', listener);
      return () => ipcRenderer.removeListener('settings:changed', listener);
    },
  },

  // 系统
  system: {
    getScreenInfo: () =>
      ipcRenderer.invoke('system:screenInfo'),
    selectFile: (options?: Record<string, unknown>) =>
      ipcRenderer.invoke('system:selectFile', options),
    selectDirectory: () =>
      ipcRenderer.invoke('system:selectDirectory'),
    getFileAsDataURL: (filePath: string) =>
      ipcRenderer.invoke('system:getFileAsDataURL', filePath),
    showInFolder: (filePath: string) =>
      ipcRenderer.invoke('system:showInFolder', filePath),
    minimize: () =>
      ipcRenderer.invoke('system:minimize'),
    maximize: () =>
      ipcRenderer.invoke('system:maximize'),
    isMaximized: () =>
      ipcRenderer.invoke('system:isMaximized'),
    // 最大化 / 还原状态变化，返回取消订阅函数
    onMaximizeChange: (callback: (maximized: boolean) => void) => {
      const listener = (_e: unknown, value: boolean) => callback(value);
      ipcRenderer.on('window:maximize-changed', listener);
      return () => ipcRenderer.removeListener('window:maximize-changed', listener);
    },
    close: () =>
      ipcRenderer.invoke('system:close'),
    // 关闭弹窗 IPC
    onCloseDialog: (callback: () => void) => {
      ipcRenderer.on('window:show-close-dialog', callback);
    },
    offCloseDialog: (callback: () => void) => {
      ipcRenderer.removeListener('window:show-close-dialog', callback);
    },
    sendCloseResponse: (action: string, remember: boolean) =>
      ipcRenderer.invoke('window:close-response', action, remember),
    // 托盘里检查到新版本时，让渲染进程跳到设置页的更新区
    onShowUpdatePage: (callback: () => void) => {
      const listener = () => callback();
      ipcRenderer.on('window:show-update-page', listener);
      return () => ipcRenderer.removeListener('window:show-update-page', listener);
    },
  },

  // 自动更新
  update: {
    getState: () =>
      ipcRenderer.invoke('update:state'),
    check: () =>
      ipcRenderer.invoke('update:check'),
    download: () =>
      ipcRenderer.invoke('update:download'),
    install: () =>
      ipcRenderer.invoke('update:install'),
    openRelease: () =>
      ipcRenderer.invoke('update:openRelease'),
    // 状态变化推送，返回取消订阅函数
    onState: (callback: (state: UpdateState) => void) => {
      const listener = (_e: unknown, value: UpdateState) => callback(value);
      ipcRenderer.on('update:state', listener);
      return () => ipcRenderer.removeListener('update:state', listener);
    },
  },
});
