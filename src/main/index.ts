import { app, BrowserWindow, screen, shell, ipcMain, protocol, net } from 'electron';
import { join } from 'path';
import { registerAllIpcHandlers } from './ipc';
import { getDatabase, closeDatabase } from './database/db';
import { getWallpaperManager } from './wallpaper/wallpaper-manager';
import { initTray, refreshTrayMenu, destroyTray, showTrayTip } from './services/tray-service';
import { initUpdater, scheduleBackgroundCheck, checkForUpdates, isPortable } from './services/update-service';
import { getSetting, setSetting } from './services/settings-service';
import { getDataDir } from './config/data-dir';
import { findTheme } from '../shared/theme';

const APP_TITLE = 'WildCode 桌面壁纸';

// 仅开发模式开调试端口，打包后不生效
if (!app.isPackaged) {
  app.commandLine.appendSwitch('remote-debugging-port', '9222');
}

// 禁用 GPU 加速以避免某些机器上的渲染问题（可选，按需开启）
// app.disableHardwareAcceleration();

let mainWindow: BrowserWindow | null = null;
let forceQuit = false; // true 时真正退出，false 时关窗口只最小化到托盘
let dialogShowing = false; // 防止重复触发关闭弹窗

function showMainWindow(): void {
  if (!mainWindow) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

/** 托盘菜单里点「检查更新」：结果用托盘气泡反馈，有新版本则打开设置页 */
async function handleTrayCheckUpdate(): Promise<void> {
  if (!app.isPackaged) {
    showTrayTip('开发模式不检查更新', '托盘里的检查更新只在安装版生效。');
    return;
  }
  if (isPortable()) {
    showTrayTip('便携版不支持自动更新', '请使用安装版，或到 GitHub Releases 下载新版。');
    return;
  }

  showTrayTip('正在检查更新', 'WildCode 桌面壁纸正在后台检查新版本…');
  const result = await checkForUpdates();
  if (result.stage === 'available') {
    showTrayTip(`发现新版本 v${result.latest}`, '已打开设置页，在「检查更新」里下载安装。');
    showMainWindow();
    mainWindow?.webContents.send('window:show-update-page');
  } else if (result.stage === 'up-to-date') {
    showTrayTip('已经是最新版本', `当前版本 v${app.getVersion()}，没有可更新的版本。`);
  } else if (result.stage === 'error') {
    showTrayTip('检查更新失败', result.message || '网络异常，过会儿再试。');
  } else {
    showTrayTip('检查更新', result.message || '暂时无法检查更新。');
  }
}

/** 收进托盘；默认行为下第一次收托盘用气泡告知壁纸仍在后台运行 */
function hideMainWindowToTray(showFirstTip: boolean): void {
  mainWindow?.hide();
  if (showFirstTip && !getSetting('trayCloseTipShown')) {
    setSetting('trayCloseTipShown', true);
    showTrayTip(
      'WildCode 桌面壁纸仍在运行',
      '壁纸会继续在桌面显示。双击右下角托盘图标可重新打开主窗口，右键托盘图标可退出程序。',
    );
  }
}

function createWindow(): void {
  // 启动底色跟用户选的主题走，否则选松风主题启动时先闪一下岩灰色
  const themeBase = findTheme(String(getSetting('theme') || '')).base;

  // 固定尺寸对齐 WildCode 系统优化工具。屏幕比它小的时候按工作区收，避免底边被任务栏吃掉
  const { workAreaSize } = screen.getPrimaryDisplay();
  const width = Math.min(1180, workAreaSize.width);
  const height = Math.min(600, workAreaSize.height);

  mainWindow = new BrowserWindow({
    width,
    height,
    // 只禁鼠标拖边缩放，最大化按钮照用
    resizable: false,
    maximizable: true,
    fullscreenable: false,
    title: APP_TITLE,
    // 无边框窗口，标题栏由渲染进程自己画（含品牌与窗口按钮）
    frame: false,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: false, // 需要访问文件系统，暂时关闭沙箱
      webSecurity: false, // 允许 <video>/<img> 直接加载 file:// 本地文件
    },
    // 背景色，避免加载时白屏
    backgroundColor: themeBase,
    show: false, // 先不显示，等 ready-to-show
  });

  // 页面加载完成后显示窗口，避免白屏闪烁
  mainWindow.on('ready-to-show', () => {
    mainWindow?.show();
  });

  // 最大化状态推给渲染层，顶栏按钮据此切换图标
  const sendMaximized = (value: boolean) => {
    mainWindow?.webContents.send('window:maximize-changed', value);
  };
  mainWindow.on('maximize', () => sendMaximized(true));
  mainWindow.on('unmaximize', () => sendMaximized(false));

  // 外部链接用默认浏览器打开
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: 'deny' };
  });

  // 加载页面：开发模式优先连 Vite dev server（有热更新），连不上再退回本地构建产物
  const rendererPath = join(__dirname, '../renderer/index.html');
  console.log('[Main] Loading renderer from:', process.env.VITE_DEV_SERVER_URL || rendererPath);

  if (process.env.VITE_DEV_SERVER_URL) {
    mainWindow.loadURL(process.env.VITE_DEV_SERVER_URL);
  } else if (!app.isPackaged) {
    mainWindow
      .loadURL('http://localhost:5173')
      .catch(() => {
        console.warn('[Main] Dev server 未启动，回退到本地构建产物');
        mainWindow?.loadFile(rendererPath);
      });
  } else {
    mainWindow.loadFile(rendererPath);
  }

  // 页面加载调试
  mainWindow.webContents.on('did-finish-load', () => {
    console.log('[Main] Page loaded successfully');
  });
  mainWindow.webContents.on('did-fail-load', (_event, code, desc) => {
    console.error('[Main] Page load failed:', code, desc);
  });
  mainWindow.webContents.on('render-process-gone', (_event, details) => {
    console.error('[Main] Renderer gone:', details.reason);
  });

  // 仅 debug 模式打开 DevTools（通过 WILDCODE_DEBUG 或旧的 DESKCANVAS_DEBUG 环境变量控制）
  if (process.env.WILDCODE_DEBUG === '1' || process.env.DESKCANVAS_DEBUG === '1') {
    mainWindow.webContents.openDevTools();
  }

  // 窗口关闭时：根据设置决定行为
  mainWindow.on('close', (e) => {
    if (forceQuit) {
      getWallpaperManager().cancelWallpaper();
      return;
    }

    e.preventDefault();
    const behavior = getSetting('closeBehavior') as string;

    if (behavior === 'tray') {
      hideMainWindowToTray(true);
    } else if (behavior === 'quit') {
      forceQuit = true;
      mainWindow?.close();
    } else {
      // 'ask'：通知渲染进程显示自定义弹窗
      if (dialogShowing) return;
      dialogShowing = true;
      mainWindow?.webContents.send('window:show-close-dialog');
    }
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// 应用就绪后创建窗口
app.whenReady().then(async () => {
  // 初始化数据库
  await getDatabase();
  console.log('[Main] Database initialized');

  // 注册 IPC 处理器
  registerAllIpcHandlers();
  console.log('[Main] IPC handlers registered');

  // 注册自定义协议，让渲染进程的 <video> / <img> 可以通过 local-file:// 协议加载本地文件
  protocol.handle('local-file', (request) => {
    const filePath = decodeURIComponent(request.url.replace('local-file://', ''));
    const fileUrl = `file:///${filePath.replace(/\\/g, '/')}`;
    return net.fetch(fileUrl);
  });
  console.log('[Main] local-file:// protocol registered');

  createWindow();

  // 自动更新：dev / 便携版会自动跳过，见 update-service
  initUpdater();
  scheduleBackgroundCheck();

  // 初始化系统托盘：显示主窗口、自启/收托盘开关、检查更新与退出
  initTray({
    onShowWindow: showMainWindow,
    onQuit: () => { forceQuit = true; mainWindow?.close(); },
    onCheckUpdate: () => { void handleTrayCheckUpdate(); },
  });

  // 处理渲染进程的关闭弹窗回传
  ipcMain.handle('window:close-response', (_event, action: string, remember: boolean) => {
    dialogShowing = false;
    if (remember && action !== 'cancel') {
      setSetting('closeBehavior', action);
      refreshTrayMenu();
    }
    if (action === 'tray') {
      hideMainWindowToTray(false);
    } else if (action === 'quit') {
      forceQuit = true;
      mainWindow?.close();
    }
    // 'cancel' 不做任何操作
    return { success: true };
  });

  // macOS: 点击 Dock 图标重新创建窗口
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// 应用退出前清理资源（before-quit 不等待 async，用 preventDefault + 二次 quit 保证清理完成）
app.on('before-quit', (e) => {
  if (!mainWindow) return; // 已在清理中，不再拦截
  e.preventDefault();
  mainWindow = null; // 防止二次拦截
  destroyTray();
  getWallpaperManager().cleanup().then(() => {
    closeDatabase();
    app.quit();
  });
});

// 所有窗口关闭时退出应用（Windows/Linux 行为）
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
