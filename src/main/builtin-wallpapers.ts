import { app } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import type { Wallpaper } from '../shared/types';

/**
 * 软件自带的只读内置壁纸。
 * 不写数据库，用 `builtin:` 前缀的 id 和用户壁纸库区分开。
 * 图片放在 resources/builtin-wallpapers，打包时通过 extraResources 放到进程资源目录。
 */
const BUILTIN_PREFIX = 'builtin:';

interface BuiltinDef {
  key: string;
  name: string;
  file: string;
  resolution: string;
  tags: string[];
}

const BUILTIN_DEFS: BuiltinDef[] = [
  { key: 'aurora', name: '极光雪岭', file: 'aurora.jpg', resolution: '1280x720', tags: ['风景', '自然'] },
  { key: 'neon', name: '霓虹雨夜', file: 'neon.jpg', resolution: '1280x720', tags: ['城市', '科技', '暗色'] },
  { key: 'ring', name: '星环轨道', file: 'ring.jpg', resolution: '1280x720', tags: ['科技', '抽象', '暗色'] },
  { key: 'bamboo', name: '竹林晨雾', file: 'bamboo.jpg', resolution: '1280x720', tags: ['风景', '自然'] },
  { key: 'dune', name: '赤色沙丘', file: 'dune.jpg', resolution: '1280x720', tags: ['风景', '自然'] },
  { key: 'deepsea', name: '深海光柱', file: 'deepsea.jpg', resolution: '1280x720', tags: ['风景', '自然', '暗色'] },
];

/** 内置壁纸目录：开发态在工程 resources 下，打包后在 process.resourcesPath 下 */
export function getBuiltinDir(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'builtin-wallpapers')
    : path.join(__dirname, '../../resources/builtin-wallpapers');
}

export function isBuiltinWallpaperId(id: unknown): id is string {
  return typeof id === 'string' && id.startsWith(BUILTIN_PREFIX);
}

/** 列出可用的内置壁纸（文件不存在的条目直接跳过） */
export function listBuiltinWallpapers(): Wallpaper[] {
  const dir = getBuiltinDir();
  const result: Wallpaper[] = [];
  for (const def of BUILTIN_DEFS) {
    const filePath = path.join(dir, def.file);
    if (!fs.existsSync(filePath)) continue;
    result.push({
      id: `${BUILTIN_PREFIX}${def.key}`,
      name: def.name,
      type: 'image',
      filePath,
      thumbnailPath: filePath,
      resolution: def.resolution,
      duration: null,
      tags: def.tags,
      isFavorite: false,
      isAIGenerated: false,
      createdAt: '',
      lastUsedAt: null,
    });
  }
  return result;
}

export function findBuiltinWallpaper(id: string): Wallpaper | null {
  if (!isBuiltinWallpaperId(id)) return null;
  return listBuiltinWallpapers().find((w) => w.id === id) || null;
}