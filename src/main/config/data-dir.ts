import * as fs from 'fs';
import * as path from 'path';
import { app } from 'electron';

/**
 * 数据目录配置
 * - 开发模式（未打包）：项目根目录下的 data/ 文件夹
 * - 生产模式（打包后）：用户目录下的 WildCodeWallpaper/，
 *   早期版本用的是 DeskCanvas/，检测到旧目录则继续用它，避免老用户数据"丢失"
 * - 用户可在设置中自定义，自定义路径存储在 AppData/deskcanvas/settings.json 的 dataDir 字段
 */

// 目录名保持 deskcanvas 不变：改名后若换路径，用户已存的 API Key 与配置会读不到
const SETTINGS_PATH = path.join(app.getPath('appData'), 'deskcanvas', 'settings.json');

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
    if (fs.existsSync(SETTINGS_PATH)) {
      const raw = fs.readFileSync(SETTINGS_PATH, 'utf-8');
      const parsed = JSON.parse(raw);
      if (parsed.dataDir && typeof parsed.dataDir === 'string') {
        return parsed.dataDir;
      }
    }
  } catch {
    // ignore
  }
  return null;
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
