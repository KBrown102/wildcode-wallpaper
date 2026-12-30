/**
 * 渲染进程的全局 API 类型
 * 与 src/preload/index.ts 暴露的对象一一对应。
 * 之前每个页面各写一份 declare global，类型合并必然冲突，这里统一一处。
 */
import type {
  Wallpaper,
  ListFilter,
  ImageGenParams,
  HTMLGenParams,
  VideoGenParams,
  VideoGenProgress,
  ImageGenResult,
  HTMLGenResult,
  EvaluationResult,
  ScreenInfo,
  AIGeneration,
  AppSettings,
} from '../shared/types';

/** 导入类操作的统一回执 */
interface ImportResult {
  success: boolean;
  wallpaper?: Wallpaper;
  error?: string;
}

/** 自动更新状态，与主进程 update-service 的 UpdateState 对应 */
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

export interface AppApi {
  wallpaper: {
    setImage: (id: string, style?: string) => Promise<{ success: boolean; error?: string }>;
    setHTML: (id: string) => Promise<{ success: boolean; error?: string }>;
    setVideo: (id: string) => Promise<{ success: boolean; error?: string }>;
    reset: () => Promise<void>;
    getCurrent: () => Promise<Wallpaper | null>;
    getCurrentId: () => Promise<string | null>;
    getFileUrl: (id: string) => Promise<string | null>;
    resolveSkin: (id: string) => Promise<{ type: Wallpaper['type']; name: string; url: string } | null>;
    cancel: () => Promise<{ success: boolean; error?: string }>;
  };
  library: {
    list: (filter?: ListFilter) => Promise<Wallpaper[]>;
    listBuiltin: () => Promise<Wallpaper[]>;
    add: (filePath: string) => Promise<ImportResult>;
    remove: (id: string) => Promise<{ success: boolean; error?: string }>;
    update: (id: string, data: Partial<Wallpaper>) => Promise<Wallpaper>;
    toggleFavorite: (id: string) => Promise<{ isFavorite: boolean }>;
    reorder: (ids: string[]) => Promise<{ success: boolean; error?: string }>;
    importHTML: (dirPath: string) => Promise<ImportResult>;
    importVideo: (filePath: string) => Promise<ImportResult>;
  };
  ai: {
    generateImage: (params: ImageGenParams) => Promise<ImageGenResult & { generation?: AIGeneration }>;
    generateHTML: (params: HTMLGenParams) => Promise<HTMLGenResult & { generation?: AIGeneration }>;
    generateVideo: (params: VideoGenParams) => Promise<{ success: boolean; error?: string; generation?: AIGeneration }>;
    onVideoProgress: (callback: (progress: VideoGenProgress) => void) => () => void;
    getProviders: () => Promise<Array<{ id: string; name: string; models: string[]; baseUrl?: string }>>;
    getHistory: (limit?: number) => Promise<AIGeneration[]>;
    deleteHistory: (id: string) => Promise<{ success: boolean; error?: string }>;
  };
  evaluate: {
    evaluateHTML: (wallpaperId: string) => Promise<EvaluationResult>;
    evaluateFile: (filePath: string) => Promise<EvaluationResult>;
  };
  settings: {
    get: (key: string) => Promise<unknown>;
    set: (key: string, value: unknown) => Promise<{ success: boolean }>;
    getAll: () => Promise<AppSettings>;
    setDataDir: (dataDir: string) => Promise<{ success: boolean; error?: string }>;
    getDataDir: () => Promise<string>;
    onChanged: (callback: (key: string, value: unknown) => void) => () => void;
  };
  system: {
    getScreenInfo: () => Promise<ScreenInfo>;
    selectFile: (options?: Record<string, unknown>) => Promise<string | null>;
    selectDirectory: () => Promise<string | null>;
    getFileAsDataURL: (filePath: string) => Promise<string | null>;
    showInFolder: (filePath: string) => Promise<{ success: boolean; error?: string }>;
    minimize: () => void;
    maximize: () => void;
    isMaximized: () => Promise<boolean>;
    onMaximizeChange: (callback: (maximized: boolean) => void) => () => void;
    close: () => void;
    onCloseDialog: (callback: () => void) => void;
    offCloseDialog: (callback: () => void) => void;
    sendCloseResponse: (action: string, remember: boolean) => Promise<{ success: boolean }>;
    onShowUpdatePage: (callback: () => void) => () => void;
  };
  update: {
    getState: () => Promise<UpdateState>;
    check: () => Promise<UpdateState>;
    download: () => Promise<UpdateState>;
    install: () => Promise<boolean>;
    openRelease: () => Promise<void>;
    onState: (callback: (state: UpdateState) => void) => () => void;
  };
}

declare global {
  interface Window {
    api: AppApi;
  }
}

export {};
