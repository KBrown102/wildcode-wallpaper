import { app, BrowserWindow, shell } from 'electron';
import { autoUpdater, type UpdateInfo, type ProgressInfo } from 'electron-updater';
import { getSetting, setSetting } from './settings-service';

/**
 * 自动更新。
 *
 * 更新源在 electron-builder.json 的 publish 段（generic provider，指向 GitHub Releases 的 latest/download），打包时
 * electron-builder 会往 resources 里写 app-update.yml，这里不用再拼地址。
 *
 * 三种情况不做检查：
 *   1. 开发模式（app.isPackaged 为 false），没有 app-update.yml，查了必报错
 *   2. 便携版（PORTABLE_EXECUTABLE_FILE 有值），没有安装器，装不上
 *   3. 系统架构不匹配（理论上不会，兜底）
 *
 * 下载策略：autoDownload 关掉，先问用户。赔得起流量的是用户，不是程序。
 */

const REPO = 'KBrown102/wildcode-wallpaper';
const RELEASE_PAGE = `https://github.com/${REPO}/releases`;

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
  /** 当前安装的版本 */
  current: string;
  /** 新版本号 */
  latest?: string;
  /** 发布说明，可能是 markdown */
  notes?: string;
  publishedAt?: string;
  releaseUrl?: string;
  percent?: number;
  transferred?: number;
  total?: number;
  bytesPerSecond?: number;
  /** 给用户看的一句话，不要塞堆栈 */
  message?: string;
  checkedAt?: string;
}

let state: UpdateState = { stage: 'idle', current: app.getVersion() };
let initialized = false;

/** 便携版判断：pyinstaller 那套没有这个概念，electron-builder 的 portable 会注入这个变量 */
export function isPortable(): boolean {
  return !!process.env.PORTABLE_EXECUTABLE_FILE;
}

export function getUpdateState(): UpdateState {
  return state;
}

function broadcast(): void {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('update:state', state);
  }
}

function patch(next: Partial<UpdateState>): void {
  state = { ...state, ...next };
  broadcast();
}

/** 把 electron-updater 的报错翻译成人话 */
function friendlyError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  if (/ETIMEDOUT|ECONNRESET|ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(raw)) {
    return '连不上更新服务器，网络不通或太慢，可以过会儿再试';
  }
  if (/404/.test(raw)) {
    return '没有找到发布版本，可能还没发布过 Release';
  }
  if (/net::|ERR_/i.test(raw)) {
    return '下载中断了，检查网络后重试';
  }
  if (/sha512|checksum|integrity/i.test(raw)) {
    return '下载的文件校验失败，可能被中断或被篡改，重新下载一次';
  }
  return raw.length > 160 ? raw.slice(0, 160) + '…' : raw;
}

export function initUpdater(): void {
  if (initialized) return;
  initialized = true;

  if (!app.isPackaged) {
    state = { ...state, stage: 'unsupported', message: '开发模式不检查更新' };
    return;
  }
  if (isPortable()) {
    state = {
      ...state,
      stage: 'unsupported',
      message: '便携版不支持自动安装更新，请用安装版，或到 Releases 下载新版',
    };
    return;
  }

  autoUpdater.autoDownload = false;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.allowPrerelease = false;
  autoUpdater.logger = null;

  autoUpdater.on('checking-for-update', () => {
    patch({ stage: 'checking', message: undefined });
  });

  autoUpdater.on('update-available', (info: UpdateInfo) => {
    patch({
      stage: 'available',
      latest: info.version,
      notes: typeof info.releaseNotes === 'string' ? info.releaseNotes : '',
      publishedAt: info.releaseDate,
      releaseUrl: `${RELEASE_PAGE}/tag/v${info.version}`,
      checkedAt: new Date().toISOString(),
      message: undefined,
    });
  });

  autoUpdater.on('update-not-available', (info: UpdateInfo) => {
    patch({
      stage: 'up-to-date',
      latest: info.version,
      checkedAt: new Date().toISOString(),
      message: undefined,
    });
  });

  autoUpdater.on('download-progress', (p: ProgressInfo) => {
    patch({
      stage: 'downloading',
      percent: Math.round(p.percent * 10) / 10,
      transferred: p.transferred,
      total: p.total,
      bytesPerSecond: p.bytesPerSecond,
    });
  });

  autoUpdater.on('update-downloaded', (info: UpdateInfo) => {
    patch({
      stage: 'downloaded',
      latest: info.version,
      percent: 100,
      message: undefined,
    });
  });

  autoUpdater.on('error', (err) => {
    console.error('[Update] error:', err);
    patch({ stage: 'error', message: friendlyError(err) });
  });
}

/** 等这一次检查出结果再返回，避免界面上的按钮转半秒就停 */
function waitOutcome(timeoutMs = 25000): Promise<UpdateState> {
  return new Promise((resolve) => {
    const done = () => {
      clearTimeout(timer);
      autoUpdater.off('update-available', done);
      autoUpdater.off('update-not-available', done);
      autoUpdater.off('error', done);
      resolve(state);
    };
    const timer = setTimeout(done, timeoutMs);
    autoUpdater.once('update-available', done);
    autoUpdater.once('update-not-available', done);
    autoUpdater.once('error', done);
  });
}

export async function checkForUpdates(): Promise<UpdateState> {
  if (!app.isPackaged) return { ...state, stage: 'unsupported', message: '开发模式不检查更新' };
  if (isPortable()) return state;

  try {
    patch({ stage: 'checking', message: undefined });
    const pending = waitOutcome();
    await autoUpdater.checkForUpdates();
    return await pending;
  } catch (err) {
    console.error('[Update] check failed:', err);
    patch({ stage: 'error', message: friendlyError(err) });
    return state;
  }
}

export async function downloadUpdate(): Promise<UpdateState> {
  if (state.stage !== 'available' && state.stage !== 'error') return state;
  try {
    patch({ stage: 'downloading', percent: 0, message: undefined });
    await autoUpdater.downloadUpdate();
  } catch (err) {
    console.error('[Update] download failed:', err);
    patch({ stage: 'error', message: friendlyError(err) });
  }
  return state;
}

/** 装完重启。electron-updater 自己负责拉起安装程序并退出当前进程 */
export function installUpdate(): boolean {
  if (state.stage !== 'downloaded') return false;
  setImmediate(() => autoUpdater.quitAndInstall(false, true));
  return true;
}

export function openReleasePage(): void {
  shell.openExternal(state.releaseUrl || RELEASE_PAGE);
}

/**
 * 启动后台检查：延迟 30 秒，一天最多一次。
 * 延迟是为了别和应用启动抢网络和磁盘，用户开软件第一眼不该是转圈。
 *
 * 只有真问到结果才把当天记成已检查。失败不记账，否则那天网络一断，
 * 重启多少次都不会再自己查了。
 */
export function scheduleBackgroundCheck(): void {
  if (!app.isPackaged || isPortable()) return;
  setTimeout(async () => {
    const today = new Date().toISOString().slice(0, 10);
    if (String(getSetting('lastUpdateCheck') || '') === today) return;
    const result = await checkForUpdates();
    if (result.stage === 'available' || result.stage === 'up-to-date') {
      setSetting('lastUpdateCheck', today);
    }
  }, 30_000);
}
