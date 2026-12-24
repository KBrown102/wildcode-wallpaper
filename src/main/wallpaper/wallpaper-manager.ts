import { app, BrowserWindow, screen } from 'electron';
import * as path from 'path';
import * as fs from 'fs';
import { WallpaperRepository } from '../database/repositories/wallpaper.repo';
import { findBuiltinWallpaper, isBuiltinWallpaperId } from '../builtin-wallpapers';
import type { Wallpaper } from '../../shared/types';

/** 交叉溶解时长（毫秒）：新旧窗口同步过渡，全程桌面始终被覆盖 */
const FADE_MS = 380;
/** 淡出旧窗口时略长一点，让旧图退得更软 */
const FADE_OUT_MS = 420;

/**
 * 壁纸管理总控
 * 统一管理图片壁纸和 HTML 动态壁纸的设置、切换、取消
 *
 * 架构说明：
 * - 所有壁纸（图片 / 单 HTML / HTML 目录包）→ WorkerW 背景层注入（桌面图标下方）
 * - 工具绝不修改 HTML 内容，原样加载
 * - 切换壁纸采用「新窗口先就绪、再交叉溶解」，避免旧窗口已关、新窗口未显示的空白期
 */
export class WallpaperManager {
  private wallpaperRepo: WallpaperRepository;
  private currentWallpaper: Wallpaper | null = null;
  private wallpaperWindow: BrowserWindow | null = null;
  /** 应用启动时记录的系统壁纸路径，用于退出时还原 */
  private originalWallpaperPath: string | null = null;
  /** 已注入 WorkerW 的窗口（按 webContents.id 记录，切换过渡期会同时存在两个） */
  private injectedWindows = new Set<number>();
  /** 壁纸操作串行队列：用户快速连点时排队执行，避免两轮交叉溶解互相打断 */
  private queue: Promise<unknown> = Promise.resolve();

  constructor() {
    this.wallpaperRepo = new WallpaperRepository();
  }

  /** 把壁纸操作排进串行队列 */
  private enqueue<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  /**
   * 设置图片壁纸
   * 创建透明窗口显示图片，注入 WorkerW 背景层（图标下方）
   */
  async setImageWallpaper(wallpaperId: string, style?: string): Promise<{ success: boolean; error?: string }> {
    return this.enqueue(() => this.doSetImageWallpaper(wallpaperId, style));
  }

  private async doSetImageWallpaper(wallpaperId: string, _style?: string): Promise<{ success: boolean; error?: string }> {
    // 内置壁纸不在数据库里，直接按 id 取只读清单里的记录
    const wallpaper = isBuiltinWallpaperId(wallpaperId)
      ? findBuiltinWallpaper(wallpaperId)
      : await this.wallpaperRepo.findById(wallpaperId);
    if (!wallpaper) return { success: false, error: '壁纸记录不存在' };
    if (wallpaper.type !== 'image') return { success: false, error: '该壁纸不是图片类型' };
    if (!fs.existsSync(wallpaper.filePath)) return { success: false, error: '壁纸文件不存在' };

    try {
      // 首次设置壁纸时，记录当前系统壁纸路径（用于退出还原）
      await this.ensureOriginalWallpaper();

      // 通过文件头魔数检测真实 MIME 类型（AI 生成的图片扩展名可能与实际格式不符）
      const imgBuffer = fs.readFileSync(wallpaper.filePath);
      const mime = this.detectImageMime(imgBuffer);

      // 写临时 HTML 文件引用原图（避免 data URL 过长导致 loadURL 失败）
      const tmpDir = path.join(app.getPath('temp'), 'deskcanvas');
      if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
      const tmpHtmlPath = path.join(tmpDir, 'wallpaper.html');
      // 使用 file:// 协议引用原图，需要 URL encode 路径
      const imgUrl = wallpaper.filePath.replace(/\\/g, '/');
      const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
        *{margin:0;padding:0}
        html,body{width:100%;height:100%;overflow:hidden;background:#000}
        img{width:100%;height:100%;object-fit:cover;display:block}
      </style></head><body><img src="file:///${imgUrl}"></body></html>`;
      fs.writeFileSync(tmpHtmlPath, html, 'utf-8');

      // 新窗口在旧壁纸还在屏幕上时就完成加载、解码、注入，之后才做交叉溶解
      const win = this.createBaseWindow();
      win.setOpacity(0);
      await win.loadFile(tmpHtmlPath);
      await this.waitForContentPainted(win);
      await this.injectToDesktop(win);
      await this.crossfadeTo(win, wallpaper);

      // 内置壁纸不写库，跳过最近使用时间更新
      if (!isBuiltinWallpaperId(wallpaperId)) {
        await this.wallpaperRepo.updateLastUsed(wallpaperId);
      }
      console.log('[WallpaperManager] Image wallpaper set:', wallpaper.filePath, mime);
      return { success: true };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  }

  /**
   * 设置 HTML 壁纸（单文件或目录包），统一注入 WorkerW 背景层（图标下方）
   * loadFile() 加载本地 HTML，相对路径的 js/css 基于文件所在目录自动解析
   */
  async setHTMLWallpaper(wallpaperId: string): Promise<{ success: boolean; error?: string }> {
    return this.enqueue(() => this.doSetHTMLWallpaper(wallpaperId));
  }

  private async doSetHTMLWallpaper(wallpaperId: string): Promise<{ success: boolean; error?: string }> {
    const wallpaper = await this.wallpaperRepo.findById(wallpaperId);
    if (!wallpaper) return { success: false, error: '壁纸记录不存在' };
    if (wallpaper.type !== 'html') return { success: false, error: '该壁纸不是 HTML 类型' };

    const htmlPath = wallpaper.filePath;
    if (!fs.existsSync(htmlPath)) return { success: false, error: 'HTML 文件不存在' };

    try {
      await this.ensureOriginalWallpaper();

      const stat = fs.statSync(htmlPath);
      let indexPath: string;

      if (stat.isDirectory()) {
        // filePath 是目录，定位入口 HTML
        indexPath = path.join(htmlPath, 'index.html');
        if (!fs.existsSync(indexPath)) {
          return { success: false, error: '目录中未找到 index.html' };
        }
      } else {
        indexPath = htmlPath;
      }

      // 统一走 WorkerW 背景层注入（桌面图标下方）
      // loadFile() 加载本地 HTML，相对路径的 js/css 会基于文件所在目录自动解析
      const win = this.createBaseWindow();
      win.setOpacity(0);
      await win.loadFile(indexPath);
      // HTML 壁纸内容由页面自己渲染，留一点首帧时间即可
      await this.waitForContentPainted(win, 400);
      await this.injectToDesktop(win);
      await this.crossfadeTo(win, wallpaper);

      await this.wallpaperRepo.updateLastUsed(wallpaperId);
      console.log('[WallpaperManager] HTML wallpaper set (WorkerW background):', indexPath);
      return { success: true };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  }

  /**
   * 设置视频壁纸
   * 创建透明窗口播放视频（循环），注入 WorkerW 背景层
   * 仅支持 Chromium 原生播放格式（mp4/webm）
   */
  async setVideoWallpaper(wallpaperId: string): Promise<{ success: boolean; error?: string }> {
    return this.enqueue(() => this.doSetVideoWallpaper(wallpaperId));
  }

  private async doSetVideoWallpaper(wallpaperId: string): Promise<{ success: boolean; error?: string }> {
    const wallpaper = await this.wallpaperRepo.findById(wallpaperId);
    if (!wallpaper) return { success: false, error: '壁纸记录不存在' };
    if (wallpaper.type !== 'video') return { success: false, error: '该壁纸不是视频类型' };
    if (!fs.existsSync(wallpaper.filePath)) return { success: false, error: '视频文件不存在' };

    // Chromium 仅原生支持 mp4/webm，其他格式无法在壁纸窗口播放
    const ext = path.extname(wallpaper.filePath).toLowerCase();
    if (!['.mp4', '.webm'].includes(ext)) {
      return { success: false, error: `视频格式 ${ext} 不支持桌面播放，请使用 mp4 或 webm 格式` };
    }

    try {
      await this.ensureOriginalWallpaper();

      const videoUrl = wallpaper.filePath.replace(/\\/g, '/');
      const tmpDir = path.join(app.getPath('temp'), 'deskcanvas');
      if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
      const tmpHtmlPath = path.join(tmpDir, 'video-wallpaper.html');
      const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
        *{margin:0;padding:0}
        html,body{width:100%;height:100%;overflow:hidden;background:#000}
        video{width:100%;height:100%;object-fit:cover;display:block}
      </style></head><body>
        <video src="file:///${videoUrl}" autoplay loop muted playsinline></video>
      </body></html>`;
      fs.writeFileSync(tmpHtmlPath, html, 'utf-8');

      const win = this.createBaseWindow();
      win.setOpacity(0);
      await win.loadFile(tmpHtmlPath);
      // 等视频解出首帧再溶解，否则会先闪一帧黑
      await this.waitForContentPainted(win, 2000);
      await this.injectToDesktop(win);
      await this.crossfadeTo(win, wallpaper);

      await this.wallpaperRepo.updateLastUsed(wallpaperId);
      console.log('[WallpaperManager] Video wallpaper set (WorkerW background):', wallpaper.filePath);
      return { success: true };
    } catch (err) {
      return { success: false, error: String(err) };
    }
  }

  /** 取消当前壁纸（关闭窗口即可，不影响系统壁纸） */
  async cancelWallpaper(): Promise<void> {
    return this.enqueue(() => this.doCancelWallpaper());
  }

  private async doCancelWallpaper(): Promise<void> {
    await this.closeCurrentWindow();
    this.currentWallpaper = null;
    console.log('[WallpaperManager] Wallpaper cancelled');
  }

  /** 获取当前壁纸 */
  getCurrentWallpaper(): Wallpaper | null {
    return this.currentWallpaper;
  }

  /** 获取当前壁纸 ID（用于 Gallery 按钮状态） */
  getCurrentWallpaperId(): string | null {
    return this.currentWallpaper?.id ?? null;
  }

  /** 应用退出时清理：脱离 WorkerW → 关闭窗口 → 还原系统壁纸 */
  async cleanup(): Promise<void> {
    console.log('[WallpaperManager] Cleaning up...');
    await this.closeCurrentWindow();
    this.currentWallpaper = null;

    // 还原系统壁纸（如果有记录）
    if (this.originalWallpaperPath) {
      try {
        const koffi = (await import('koffi')).default;
        const lib = koffi.load('user32.dll');
        const SPI = lib.func(
          'bool SystemParametersInfoW(uint32 uiAction, uint32 uiParam, str pvParam, uint32 fWinIni)'
        );
        SPI(20 /* SPI_SETDESKWALLPAPER */, 0, this.originalWallpaperPath, 1 /* SPIF_UPDATEINIFILE */);
        console.log('[WallpaperManager] Restored system wallpaper:', this.originalWallpaperPath);
      } catch (err) {
        console.error('[WallpaperManager] Failed to restore wallpaper:', err);
      }
    }

    console.log('[WallpaperManager] Cleanup complete');
  }

  // ─── 内部方法 ──

  /** 首次设置壁纸时记录系统壁纸路径 */
  private async ensureOriginalWallpaper(): Promise<void> {
    if (this.originalWallpaperPath) return;
    try {
      const { getWallpaperPath } = await import('../native/workerw');
      this.originalWallpaperPath = getWallpaperPath();
      console.log('[WallpaperManager] Original wallpaper saved:', this.originalWallpaperPath);
    } catch (err) {
      console.warn('[WallpaperManager] Cannot read original wallpaper:', err);
    }
  }

  /**
   * 交叉溶解：新窗口（已加载、已注入、opacity 0）淡入的同时，旧窗口淡出。
   * 注入了 WorkerW 的窗口会以新注入者置底，所以旧窗口始终盖在上面——
   * 旧窗逐渐透明，露出的就是已经逐渐到位的新图，全程桌面都有覆盖层，不会闪白。
   */
  private async crossfadeTo(newWin: BrowserWindow, wallpaper: Wallpaper): Promise<void> {
    const oldWin = this.wallpaperWindow;
    const t0 = Date.now();

    this.wallpaperWindow = newWin;
    this.currentWallpaper = wallpaper;

    // 注入后 WindowLong 改写过扩展样式，这里再钉一次起点透明度，确保从全透明开始
    try {
      newWin.setOpacity(0);
    } catch { /* ignore */ }

    const tasks: Array<Promise<void>> = [
      this.fadeWindow(newWin, 0, 1, FADE_MS),
    ];

    if (oldWin && oldWin !== newWin && !oldWin.isDestroyed()) {
      tasks.push(
        (async () => {
          await this.fadeWindow(oldWin, 1, 0, FADE_OUT_MS);
          await this.destroyWindow(oldWin);
          console.log(`[WallpaperManager] old window closed at +${Date.now() - t0}ms`);
        })()
      );
    }

    await Promise.all(tasks);
    console.log(`[WallpaperManager] crossfade done in ${Date.now() - t0}ms →`, wallpaper.name);
  }

  /** 通过文件头魔数检测图片 MIME 类型（不依赖扩展名） */
  private detectImageMime(buffer: Buffer): string {
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4E && buffer[3] === 0x47) return 'image/png';
    if (buffer[0] === 0xFF && buffer[1] === 0xD8 && buffer[2] === 0xFF) return 'image/jpeg';
    if (buffer[0] === 0x52 && buffer[1] === 0x49 && buffer[2] === 0x46 && buffer[3] === 0x46) return 'image/webp';
    if (buffer[0] === 0x42 && buffer[1] === 0x4D) return 'image/bmp';
    if (buffer[0] === 0x47 && buffer[1] === 0x49 && buffer[2] === 0x46) return 'image/gif';
    return 'image/png'; // 默认
  }

  /**
   * 等壁纸窗口里真正画出内容再显示：
   * - 图片：等 img 解码完成（否则淡入的开头会是黑底空窗）
   * - 视频：等 canplay（首帧可用），超时兜底
   * - 其它（HTML 壁纸）：等固定时长让页面首帧渲染
   */
  private async waitForContentPainted(win: BrowserWindow, fallbackMs = 600): Promise<void> {
    const script = `
      new Promise((resolve) => {
        const done = () => resolve(true);
        const img = document.querySelector('img');
        if (img) {
          if (img.complete && img.naturalWidth > 0) return done();
          img.addEventListener('load', done);
          img.addEventListener('error', done);
          setTimeout(done, ${fallbackMs});
          return;
        }
        const video = document.querySelector('video');
        if (video) {
          if (video.readyState >= 2) return done();
          video.addEventListener('canplay', done);
          video.addEventListener('loadeddata', done);
          setTimeout(done, ${fallbackMs});
          return;
        }
        setTimeout(done, Math.min(${fallbackMs}, 250));
      })
    `;
    try {
      await win.webContents.executeJavaScript(script, true);
    } catch {
      /* 页面还没准备好或脚本被拦，直接继续 */
    }
  }

  /**
   * 窗口透明度渐变（fade-in 或 fade-out）
   * 按时间推进 + easeOutCubic：时长不受 setTimeout 抖动影响，收尾更软
   */
  private fadeWindow(win: BrowserWindow, from: number, to: number, durationMs = FADE_MS): Promise<void> {
    return new Promise((resolve) => {
      if (win.isDestroyed()) return resolve();
      const start = Date.now();
      try {
        win.setOpacity(from);
      } catch {
        return resolve();
      }
      const timer = setInterval(() => {
        if (win.isDestroyed()) {
          clearInterval(timer);
          return resolve();
        }
        const k = Math.min(1, (Date.now() - start) / durationMs);
        const eased = 1 - Math.pow(1 - k, 3);
        try {
          win.setOpacity(Math.max(0, Math.min(1, from + (to - from) * eased)));
        } catch {
          clearInterval(timer);
          return resolve();
        }
        if (k >= 1) {
          clearInterval(timer);
          resolve();
        }
      }, 16);
    });
  }

  /** 创建基础透明窗口 */
  private createBaseWindow(): BrowserWindow {
    const { width, height } = screen.getPrimaryDisplay().size;
    return new BrowserWindow({
      width, height,
      transparent: true,
      frame: false,
      resizable: false,
      skipTaskbar: true,
      alwaysOnTop: false,
      show: false,
      webPreferences: {
        nodeIntegration: false,
        contextIsolation: true,
      },
    });
  }

  /** 设置窗口尺寸并显示（showInactive 不抢夺焦点） */
  private sizeAndShow(win: BrowserWindow): void {
    const { width, height } = screen.getPrimaryDisplay().size;
    win.setSize(width, height);
    win.setPosition(0, 0);
    win.showInactive();
  }

  /** 注入到 WorkerW 背景层 */
  private async injectToDesktop(win: BrowserWindow): Promise<void> {
    const hwnd = win.getNativeWindowHandle();
    const { injectIntoDesktop } = await import('../native/workerw');
    const injected = injectIntoDesktop(hwnd);
    if (!injected) {
      if (!win.isDestroyed()) win.close();
      throw new Error('WorkerW 注入失败，当前系统可能不支持此壁纸');
    }
    this.injectedWindows.add(win.webContents.id);
    this.sizeAndShow(win);
  }

  /**
   * 销毁单个壁纸窗口
   *
   * 关键：绝不再调 detachFromDesktop 再 close。detach 会把子窗口改回「顶层 + 带边框」样式，
   * 并清掉 WS_EX_LAYERED —— 透明属性一失效，这个全屏窗口会瞬间变成一块不透明的白板，
   * 再叠上系统的窗口出现动画，就是用户看到的「新壁纸就位后又白闪一下、还带缩放」。
   * 直接隐藏再 destroy 即可，WorkerW 下不会残留任何子窗口。
   */
  private async destroyWindow(win: BrowserWindow): Promise<void> {
    if (!win || win.isDestroyed()) return;
    try {
      this.injectedWindows.delete(win.webContents.id);
    } catch {
      /* webContents 可能已销毁 */
    }
    try {
      win.setOpacity(0);
    } catch {
      /* ignore */
    }
    try {
      win.hide();
    } catch {
      /* ignore */
    }
    try {
      win.destroy();
    } catch {
      /* ignore */
    }
  }

  /** 关闭当前壁纸窗口（渐隐 → 隐藏 → 销毁）；取消壁纸或退出时使用 */
  private async closeCurrentWindow(): Promise<void> {
    const win = this.wallpaperWindow;
    this.wallpaperWindow = null;
    if (!win || win.isDestroyed()) return;
    await this.fadeWindow(win, 1, 0, 220);
    await this.destroyWindow(win);
  }

}

// 单例
let instance: WallpaperManager | null = null;

export function getWallpaperManager(): WallpaperManager {
  if (!instance) {
    instance = new WallpaperManager();
  }
  return instance;
}
