import { ipcMain, BrowserWindow, app } from 'electron';
import { getSetting, setSetting, getAllSettings } from '../services/settings-service';
import { getDataDir, resetDataDirCache, isInsideInstallDir } from '../config/data-dir';

/**
 * 注册设置相关 IPC 处理器
 */
export function registerSettingsIpc(): void {
  ipcMain.handle('settings:get', (_event, key: string) => {
    return getSetting(key as any);
  });

  ipcMain.handle('settings:set', (_event, key: string, value: unknown) => {
    setSetting(key as any, value);
    // 开机自启需要同步更新系统登录项
    if (key === 'autoStart') {
      const isDev = !app.isPackaged;
      app.setLoginItemSettings({
        openAtLogin: value as boolean,
        // 使用绝对路径，避免开机时 Electron 在 System32 下查找入口文件
        args: isDev ? [app.getAppPath()] : [],
      });
    }
    return { success: true };
  });

  ipcMain.handle('settings:getAll', () => {
    return getAllSettings();
  });

  // 设置数据目录（需要重置缓存，重启后生效）
  ipcMain.handle('settings:setDataDir', (_event, dataDir: string) => {
    const dir = (dataDir || '').trim();
    if (dir && isInsideInstallDir(dir)) {
      return {
        success: false,
        error: '数据目录不能放在程序安装目录里：覆盖安装或升级会清空该目录，壁纸和生成记录会一起丢。请换到安装目录之外。',
      };
    }
    setSetting('dataDir', dir);
    resetDataDirCache();
    return { success: true };
  });

  // 获取当前数据存储路径
  ipcMain.handle('settings:getDataDir', () => {
    return getDataDir();
  });
}

/**
 * 注册窗口控制 IPC 处理器
 *
 * 窗口按发消息的 webContents 反查，不用 getFocusedWindow——
 * 窗口没拿到焦点时（比如被别的程序挡住）getFocusedWindow 返回 null，按钮就点了没反应。
 */
export function registerWindowIpc(): void {
  const winOf = (event: Electron.IpcMainInvokeEvent) =>
    BrowserWindow.fromWebContents(event.sender);

  ipcMain.handle('system:minimize', (event) => {
    winOf(event)?.minimize();
  });

  ipcMain.handle('system:maximize', (event) => {
    const win = winOf(event);
    if (win) {
      win.isMaximized() ? win.unmaximize() : win.maximize();
    }
  });

  ipcMain.handle('system:isMaximized', (event) => {
    return winOf(event)?.isMaximized() ?? false;
  });

  ipcMain.handle('system:close', (event) => {
    winOf(event)?.close();
  });
}
