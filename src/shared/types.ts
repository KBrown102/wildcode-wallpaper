// 共享类型定义，供主进程和渲染进程使用

export type WallpaperType = 'image' | 'html' | 'video';

export interface Wallpaper {
  id: string;
  name: string;
  type: WallpaperType;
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
  type?: WallpaperType;
  isFavorite?: boolean;
  isAIGenerated?: boolean;
  tag?: string;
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
  /** 优化模式：传入原始 HTML 代码，AI 基于此代码进行修改 */
  existingCode?: string;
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

export type WallpaperStyle = 'fill' | 'fit' | 'stretch' | 'tile' | 'center';

export type GenerationStatus = 'pending' | 'success' | 'failed';

/** 应用设置，主进程持久化到 settings.json，渲染进程通过 IPC 读写 */
export interface AppSettings {
  // AI Provider 配置
  aiProvider: 'openai' | 'anthropic' | 'custom';
  aiApiKey: string;
  aiBaseUrl: string;
  aiModel: string;
  // HTML 生成专用模型（走 /chat/completions，与生图模型分开）
  aiHtmlModel: string;
  aiHtmlBaseUrl: string;
  aiHtmlApiKey: string;
  // 应用偏好
  autoStart: boolean;
  language: 'zh' | 'en';
  // 数据存储位置（留空则使用默认路径）
  dataDir: string;
  // 关闭窗口行为：默认 tray=最小化到托盘，可选 ask=每次询问、quit=直接退出
  closeBehavior: 'ask' | 'tray' | 'quit';
  // 首次「关窗收托盘」的托盘提示是否已经显示过
  trayCloseTipShown: boolean;
  // 外观：主题 id（rock/sea/pine/sand/paper）与自定义强调色
  theme: string;
  accent: string;
  // 界面皮肤：把壁纸库里的一张壁纸铺到软件窗口背景（空字符串 = 不启用）
  skinId: string;
  skinFit: 'cover' | 'contain' | 'tile' | 'center';
  skinDim: number; // 0-80，背景上压一层黑的浓度
  skinMuted: boolean;
  skinVolume: number; // 0-100
  skinPaused: boolean;
  // 上次自动检查更新的日期（YYYY-MM-DD），一天只自动查一次
  lastUpdateCheck: string;
}

export interface AIGeneration {
  id: string;
  type: 'image' | 'html';
  prompt: string;
  providerId: string;
  model: string | null;
  resultPath: string | null;
  wallpaperId: string | null;
  status: GenerationStatus;
  errorMessage: string | null;
  createdAt: string;
}
