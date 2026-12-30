import * as fs from 'fs';
import * as path from 'path';
import { app, BrowserWindow } from 'electron';
import type { AppSettings } from '../../shared/types';

/**
 * 应用设置服务
 * 使用 JSON 文件持久化，存储在 AppData 固定位置
 * （settings 文件必须在 dataDir 确定之前就可读，所以放在固定位置）
 */

const DEFAULT_SETTINGS: AppSettings = {
  aiProvider: 'openai',
  aiApiKey: '',
  aiBaseUrl: '',
  aiModel: '',
  aiHtmlModel: '',
  aiHtmlBaseUrl: '',
  aiHtmlApiKey: '',
  aiVideoModel: '',
  aiVideoBaseUrl: '',
  aiVideoApiKey: '',
  aiVideoProtocol: 'agnes',
  autoStart: false,
  language: 'zh',
  dataDir: '',
  closeBehavior: 'tray',
  trayCloseTipShown: false,
  theme: 'rock',
  accent: '',
  skinId: '',
  skinFit: 'cover',
  skinDim: 32,
  skinMuted: true,
  skinVolume: 40,
  skinPaused: false,
  lastUpdateCheck: '',
};

const SETTINGS_FILE = 'settings.json';

/** 设置文件统一放在 %APPDATA%\WildCode\Wallpaper；旧版在 %APPDATA%\deskcanvas */
export function getSettingsPath(): string {
  return path.join(app.getPath('appData'), 'WildCode', 'Wallpaper', SETTINGS_FILE);
}

function getLegacySettingsPath(): string {
  return path.join(app.getPath('appData'), 'deskcanvas', SETTINGS_FILE);
}

/** 一次性迁移旧设置：只复制不删除旧文件，回退旧版本或排查问题时还能找回 */
export function ensureSettingsMigrated(): void {
  try {
    const target = getSettingsPath();
    const legacy = getLegacySettingsPath();
    if (fs.existsSync(target) || !fs.existsSync(legacy)) return;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.copyFileSync(legacy, target);
    console.log('[Settings] Migrated legacy settings:', legacy, '->', target);
  } catch (err) {
    console.error('[Settings] Failed to migrate legacy settings:', err);
  }
}

function readSettings(): AppSettings {
  try {
    ensureSettingsMigrated();
    const filePath = getSettingsPath();
    if (fs.existsSync(filePath)) {
      const raw = fs.readFileSync(filePath, 'utf-8');
      const parsed = JSON.parse(raw);
      return { ...DEFAULT_SETTINGS, ...parsed };
    }
  } catch (err) {
    console.error('[Settings] Failed to read settings:', err);
  }
  return { ...DEFAULT_SETTINGS };
}

function writeSettings(settings: AppSettings): void {
  try {
    const filePath = getSettingsPath();
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(settings, null, 2), 'utf-8');
  } catch (err) {
    console.error('[Settings] Failed to write settings:', err);
  }
}

let cachedSettings: AppSettings | null = null;

function getSettings(): AppSettings {
  if (!cachedSettings) {
    cachedSettings = readSettings();
  }
  return cachedSettings;
}

export function getSetting(key: keyof AppSettings): unknown {
  return getSettings()[key];
}

export function setSetting(key: keyof AppSettings, value: unknown): void {
  const settings = getSettings();
  (settings as any)[key] = value;
  cachedSettings = settings;
  writeSettings(settings);
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed()) win.webContents.send('settings:changed', key, value);
  }
  console.log(`[Settings] Updated: ${key} = ${typeof value === 'string' && value.length > 20 ? value.slice(0, 20) + '...' : value}`);
}

/** 同步系统开机自启项；设置页与托盘菜单共用，避免两处逻辑分叉 */
export function applyAutoStart(enabled: boolean): void {
  app.setLoginItemSettings({
    openAtLogin: !!enabled,
    // 使用绝对路径，避免开机时 Electron 在 System32 下查找入口文件
    args: !app.isPackaged ? [app.getAppPath()] : [],
  });
}

export function getAllSettings(): AppSettings {
  return getSettings();
}

export type { AppSettings };
