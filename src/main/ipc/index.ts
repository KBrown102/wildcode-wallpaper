import { registerWallpaperIpc } from './wallpaper.ipc';
import { registerSettingsIpc, registerWindowIpc } from './settings.ipc';
import { registerAIIpc } from './ai.ipc';
import { registerUpdateIpc } from './update.ipc';

/**
 * 注册所有 IPC 处理器
 */
export function registerAllIpcHandlers(): void {
  registerWallpaperIpc();
  registerSettingsIpc();
  registerWindowIpc();
  registerAIIpc();
  registerUpdateIpc();
  // 后续添加：
  // registerEvaluateIpc();
}
