import { ipcMain } from 'electron';
import {
  checkForUpdates,
  downloadUpdate,
  getUpdateState,
  installUpdate,
  openReleasePage,
} from '../services/update-service';

/**
 * 更新相关 IPC。
 * 状态推送走 update:state 事件，这里是拉取和动作。
 */
export function registerUpdateIpc(): void {
  ipcMain.handle('update:state', () => getUpdateState());
  ipcMain.handle('update:check', () => checkForUpdates());
  // 下载是几十兆的长任务，不能等它跑完再回 IPC，否则界面一直挂请求。
  // 这里只负责启动，进度和完成全靠 update:state 事件推。
  ipcMain.handle('update:download', () => {
    void downloadUpdate();
    return getUpdateState();
  });
  ipcMain.handle('update:install', () => installUpdate());
  ipcMain.handle('update:openRelease', () => openReleasePage());
}
