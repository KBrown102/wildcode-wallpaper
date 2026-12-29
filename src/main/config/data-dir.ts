import * as fs from 'fs';
import * as path from 'path';
import { app } from 'electron';
import { ensureSettingsMigrated, getSettingsPath } from '../services/settings-service';

/**
 * 数据目录配置
 * - 开发模式（未打包）：项目根目录下的 data/ 文件夹
 * - 生产模式（打包后）：用户目录下的 WildCodeWallpaper/，
 *   早期版本用的是 DeskCanvas/，检测到旧目录则继续用它，避免老用户数据"丢失"
 * - 用户可在设置中自定义，自定义路径存储在 %APPDATA%/WildCode/Wallpaper/settings.json 的 dataDir 字段
 */

function getDefaultDataDir(): string {
  if (!app.isPackaged) {
    // 开发模式：用项目根目录下的 data/ 文件夹
    const projectRoot = path.resolve(app.getAppPath(), '..', '..');
    return path.join(projectRoot, 'data');
  }
  // 生产模式：新目录优先，旧版本目录存在且新目录还没建时继续用旧的
  const newDir = path.join(app.getPath('home'), 'WildCodeWallpaper');
  const legacyDir = path.join(app.getPath('home'), 'DeskCanvas');
  if (fs.existsSync(legacyDir) && !fs.existsSync(newDir)) {
    return legacyDir;
  }
  return newDir;
}

function readCustomDataDir(): string | null {
  try {
    // 数据库可能在第一次读设置之前就初始化数据目录，先把旧 deskcanvas 设置迁过来
    ensureSettingsMigrated();
    const settingsPath = getSettingsPath();
    if (fs.existsSync(settingsPath)) {
      const raw = fs.readFileSync(settingsPath, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed.dataDir && typeof parsed.dataDir === 'string') {
        const dir = parsed.dataDir.trim();
        if (!dir) return null;
        // 落在安装目录里的自定义路径一律忽略：NSIS 覆盖安装会先清空安装目录，
        // 壁纸文件、数据库、缩略图会连同旧程序一起被删掉
        if (isInsideInstallDir(dir)) {
          console.warn('[data-dir] 自定义数据目录在安装目录内，覆盖安装会清空，已改用默认目录:', dir);
          return null;
        }
        return dir;
      }
    }
  } catch {
    // ignore
  }
  return null;
}

/**
 * 判断目录是否落在程序安装目录内部（或其本身）
 * - 覆盖安装 / 升级会清空安装目录，数据放这里等于每次升级都丢
 * - 开发模式不判断：dev 下进程路径是 node_modules 里的 electron，判断没有意义
 */
export function isInsideInstallDir(dir: string): boolean {
  if (!app.isPackaged) return false;
  const installDir = path.dirname(process.execPath);
  const rel = path.relative(installDir, path.resolve(dir));
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

let cachedDataDir: string | null = null;

export function getDataDir(): string {
  if (cachedDataDir) return cachedDataDir;
  cachedDataDir = readCustomDataDir() || getDefaultDataDir();
  // 确保目录存在
  if (!fs.existsSync(cachedDataDir)) {
    fs.mkdirSync(cachedDataDir, { recursive: true });
  }
  return cachedDataDir;
}

/** 重置缓存（用户修改 dataDir 后调用） */
export function resetDataDirCache(): void {
  cachedDataDir = null;
}
