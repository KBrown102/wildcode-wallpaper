import * as path from 'path';
import { getAllSettings } from './settings-service';
import { getFileManager } from './file-manager';
import { createHTMLWallpaper } from './wallpaper-service';
import { generateVideoThumbnail, getVideoInfo } from './video-thumbnail';
import { GenerationRepository } from '../database/repositories/generation.repo';
import { WallpaperRepository } from '../database/repositories/wallpaper.repo';
import type { ImageGenParams, HTMLGenParams, VideoGenParams, AIGeneration, VideoGenProgress, VideoProtocol } from '../../shared/types';

const API_TIMEOUT = 60000; // 60 秒超时（AGENTS.md 规范）
const VIDEO_POLL_INTERVAL = 2000;   // 异步任务轮询间隔
const VIDEO_TIMEOUT = 12 * 60 * 1000; // 视频生成最长等待 12 分钟

/** 各家视频接口的默认 Base / 模型 / 分辨率档 */
const VIDEO_DEFAULT_BASE: Record<VideoProtocol, string> = {
  agnes: 'https://api.agnes-ai.cn/v1',
  seedance: 'https://ark.cn-beijing.volces.com/api/v3',
  sora: 'https://api.openai.com/v1',
};
const VIDEO_DEFAULT_MODEL: Record<VideoProtocol, string> = {
  agnes: 'agnes-video-2.5',
  seedance: 'doubao-seedance-2-0-260128',
  sora: 'sora-2',
};
const VIDEO_DEFAULT_SIZE: Record<VideoProtocol, string> = {
  agnes: '720P',
  seedance: '720p',
  sora: '1280x720',
};

/**
 * AI 壁纸生成服务
 * 支持图片生成（DALL-E 3）和 HTML 生成（LLM）
 */
export class AIService {
  private genRepo: GenerationRepository;
  private wallpaperRepo: WallpaperRepository;

  constructor() {
    this.genRepo = new GenerationRepository();
    this.wallpaperRepo = new WallpaperRepository();
  }

  // ─── 图片生成（DALL-E 3） ──

  async generateImage(params: ImageGenParams): Promise<AIGeneration> {
    const settings = getAllSettings();
    if (!settings.aiApiKey) throw new Error('请先在设置中配置 API Key');
    if (settings.aiProvider === 'anthropic') {
      throw new Error('图片生成需要 OpenAI 兼容的 /images/generations 接口，Anthropic 不支持。\n请在设置中切换为其他平台（如 Agnes AI、硅基流动 SiliconFlow 等）。');
    }

    const model = settings.aiModel || 'dall-e-3';
    const providerId = settings.aiProvider;

    // 创建生成记录
    const record = await this.genRepo.create({
      type: 'image',
      prompt: params.prompt,
      providerId,
      model,
      resultPath: null,
      wallpaperId: null,
      status: 'pending',
      errorMessage: null,
    });

    try {
      const baseUrl = settings.aiBaseUrl || this.getDefaultBaseURL(providerId);
      const url = `${baseUrl}/images/generations`;

      const response = await fetch(url, {
        method: 'POST',
        headers: this.getHeaders(settings),
        body: JSON.stringify({
          model,
          prompt: params.prompt,
          n: 1,
          size: params.width && params.height
            ? `${params.width}x${params.height}`
            : '1024x1024',
        }),
        signal: AbortSignal.timeout(API_TIMEOUT),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`API 请求失败 (${response.status}): ${errText.slice(0, 200)}`);
      }

      const data = await response.json();
      const imageData = data.data?.[0];
      if (!imageData) throw new Error('API 返回数据格式异常');

      // 保存图片（兼容 b64_json 和 url 两种返回格式）
      const fileManager = getFileManager();
      let imagePath: string;

      if (imageData.b64_json) {
        // OpenAI 标准格式：base64 编码
        imagePath = fileManager.saveAIGeneratedImage(imageData.b64_json, 'png');
      } else if (imageData.url) {
        // Agnes AI 等Provider：返回图片直链，需下载
        imagePath = await this.downloadImage(imageData.url);
      } else {
        throw new Error('API 返回数据中既无 b64_json 也无 url 字段');
      }

      // 生成缩略图
      let thumbnailPath: string | null = null;
      try {
        thumbnailPath = await fileManager.generateThumbnail(imagePath);
      } catch { /* 缩略图失败不影响主流程 */ }

      // 创建壁纸记录
      const wallpaper = await this.wallpaperRepo.create({
        name: `AI: ${params.prompt.slice(0, 30)}`,
        type: 'image',
        filePath: imagePath,
        thumbnailPath,
        resolution: `${params.width || 1024}x${params.height || 1024}`,
        duration: null,
        tags: ['ai-generated'],
        isFavorite: false,
        isAIGenerated: true,
        lastUsedAt: null,
      });

      // 更新生成记录
      await this.genRepo.updateStatus(record.id, 'success');
      await this.genRepo.linkToWallpaper(record.id, wallpaper.id);

      return { ...record, status: 'success', resultPath: imagePath, wallpaperId: wallpaper.id };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.genRepo.updateStatus(record.id, 'failed', message);
      throw err;
    }
  }

  // ─── HTML 生成（LLM） ──

  async generateHTML(params: HTMLGenParams): Promise<AIGeneration> {
    const settings = getAllSettings();
    // HTML 生成：优先使用专用 API Key，fallback 到主 Key
    const htmlApiKey = settings.aiHtmlApiKey || settings.aiApiKey;
    if (!htmlApiKey) throw new Error('请先在设置中配置 API Key');

    const model = settings.aiHtmlModel || settings.aiModel || this.getDefaultModel(settings.aiProvider);
    const providerId = settings.aiProvider;

    const record = await this.genRepo.create({
      type: 'html',
      prompt: params.description,
      providerId,
      model,
      resultPath: null,
      wallpaperId: null,
      status: 'pending',
      errorMessage: null,
    });

    try {
      const htmlContent = await this.callLLMForHTML(
        { ...settings, aiBaseUrl: settings.aiHtmlBaseUrl || settings.aiBaseUrl, aiApiKey: htmlApiKey },
        model, params
      );

      // 保存 HTML 文件到工具目录
      const fileManager = getFileManager();
      const htmlPath = fileManager.saveAIGeneratedHTML(htmlContent);

      // 通过共享函数创建壁纸记录 + 生成缩略图
      const resolution = `${params.resolution?.width || 1920}x${params.resolution?.height || 1080}`;
      const wallpaper = await createHTMLWallpaper(
        htmlPath,
        `AI: ${params.description.slice(0, 30)}`,
        { tags: ['ai-generated'], isAIGenerated: true, resolution }
      );

      await this.genRepo.updateStatus(record.id, 'success');
      await this.genRepo.linkToWallpaper(record.id, wallpaper.id);

      return { ...record, status: 'success', resultPath: htmlPath, wallpaperId: wallpaper.id };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.genRepo.updateStatus(record.id, 'failed', message);
      throw err;
    }
  }

  // ─── 视频生成（异步任务：POST /videos 建任务 → 轮询 /agnesapi 取结果） ──

  async generateVideo(
    params: VideoGenParams,
    onProgress?: (p: VideoGenProgress) => void
  ): Promise<AIGeneration> {
    const settings = getAllSettings();
    // 视频生成：优先使用专用 API Key，fallback 到主 Key
    const videoApiKey = settings.aiVideoApiKey || settings.aiApiKey;
    if (!videoApiKey) throw new Error('请先在设置中配置 API Key');

    const protocol: VideoProtocol = params.protocol || settings.aiVideoProtocol || 'agnes';
    const model = settings.aiVideoModel || VIDEO_DEFAULT_MODEL[protocol];
    const providerId = settings.aiProvider;
    const baseUrl = (settings.aiVideoBaseUrl || VIDEO_DEFAULT_BASE[protocol]).replace(/\/+$/, '');
    const seconds = Math.max(4, Math.round(params.seconds || 5));
    const size = params.size || VIDEO_DEFAULT_SIZE[protocol];
    const aspectRatio = params.aspectRatio || '16:9';

    const record = await this.genRepo.create({
      type: 'video',
      prompt: params.prompt,
      providerId,
      model,
      resultPath: null,
      wallpaperId: null,
      status: 'pending',
      errorMessage: null,
    });

    try {
      // 1-2. 建任务 + 轮询（三家规范各一套，统一收口到这里）
      const task = await this.runVideoTask({
        protocol, baseUrl, model, apiKey: videoApiKey, providerId,
        prompt: params.prompt, seconds, size, aspectRatio, onProgress,
      });
      const videoUrl = task.url;

      // 3. 下载视频并落盘
      const fileManager = getFileManager();
      const dlRes = await fetch(videoUrl, {
        headers: task.headers,
        signal: AbortSignal.timeout(180000),
      });
      if (!dlRes.ok) throw new Error(`下载视频失败 (${dlRes.status})`);
      const buffer = Buffer.from(await dlRes.arrayBuffer());

      let urlExt = '';
      try {
        urlExt = path.extname(new URL(videoUrl).pathname).toLowerCase();
      } catch { /* 地址解析失败时按 mp4 处理 */ }
      const ext = ['.mp4', '.webm', '.mov'].includes(urlExt) ? urlExt : '.mp4';
      const videoPath = fileManager.saveAIGeneratedVideo(buffer, ext);

      // 4. 读取时长与分辨率（用包内 ffmpeg），读不到就用请求参数兜底
      let duration: number | null = seconds;
      let resolution: string | null = task.fallbackResolution;
      try {
        const info = await getVideoInfo(videoPath);
        if (info && info.width && info.height) {
          duration = info.duration || seconds;
          resolution = `${info.width}x${info.height}`;
        }
      } catch { /* ignore */ }

      // 5. 创建壁纸记录，再抽帧生成缩略图
      const wallpaper = await this.wallpaperRepo.create({
        name: `AI 视频: ${params.prompt.slice(0, 30)}`,
        type: 'video',
        filePath: videoPath,
        thumbnailPath: null,
        resolution,
        duration,
        tags: ['ai-generated', 'video'],
        isFavorite: false,
        isAIGenerated: true,
        lastUsedAt: null,
      });

      try {
        const thumbPath = await generateVideoThumbnail(
          videoPath, fileManager.getThumbnailsDir(), wallpaper.id
        );
        if (thumbPath) await this.wallpaperRepo.update(wallpaper.id, { thumbnailPath: thumbPath });
      } catch { /* 缩略图失败不影响主流程 */ }

      await this.genRepo.updateStatus(record.id, 'success');
      await this.genRepo.linkToWallpaper(record.id, wallpaper.id);
      onProgress?.({ progress: 100, status: 'saved' });

      return { ...record, status: 'success', resultPath: videoPath, wallpaperId: wallpaper.id };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.genRepo.updateStatus(record.id, 'failed', message);
      throw err;
    }
  }

  /** 视频任务执行结果 */
  private async runVideoTask(ctx: {
    protocol: VideoProtocol;
    baseUrl: string;
    model: string;
    apiKey: string;
    providerId: string;
    prompt: string;
    seconds: number;
    size: string;
    aspectRatio: string;
    onProgress?: (p: VideoGenProgress) => void;
  }): Promise<{ url: string; headers?: Record<string, string>; fallbackResolution: string }> {
    if (ctx.protocol === 'seedance') return this.runSeedanceTask(ctx);
    if (ctx.protocol === 'sora') return this.runSoraTask(ctx);
    return this.runAgnesTask(ctx);
  }

  /** Agnes：POST /videos 建任务 → 轮询站点根下的 /agnesapi → 顶层 url */
  private async runAgnesTask(ctx: {
    baseUrl: string; model: string; apiKey: string; providerId: string;
    prompt: string; seconds: number; size: string; aspectRatio: string;
    onProgress?: (p: VideoGenProgress) => void;
  }): Promise<{ url: string; headers?: Record<string, string>; fallbackResolution: string }> {
    const { baseUrl, model, apiKey, providerId, prompt, seconds, size, aspectRatio, onProgress } = ctx;

    const createRes = await fetch(`${baseUrl}/videos`, {
      method: 'POST',
      headers: this.getHeaders({ aiProvider: providerId, aiApiKey: apiKey }),
      body: JSON.stringify({
        model,
        prompt,
        mode: 'text',
        seconds: String(Math.min(12, seconds)),
        size,
        aspect_ratio: aspectRatio,
      }),
      signal: AbortSignal.timeout(API_TIMEOUT),
    });
    if (!createRes.ok) {
      const errText = await createRes.text();
      throw new Error(`创建视频任务失败 (${createRes.status}): ${errText.slice(0, 300)}`);
    }

    const task = await createRes.json();
    const videoId: string | undefined = task.video_id || task.id;
    if (!videoId) throw new Error('视频任务已创建但未返回 video_id');

    // 查询端点在站点根路径 /agnesapi，不在 /v1 下
    const queryUrl = `${this.getVideoQueryOrigin(baseUrl)}/agnesapi`
      + `?video_id=${encodeURIComponent(videoId)}&model_name=${encodeURIComponent(model)}`;

    let progress = 0;
    let status: string = task.status || 'queued';
    let videoUrl: string | null = null;
    const startedAt = Date.now();

    while (!videoUrl) {
      if (Date.now() - startedAt > VIDEO_TIMEOUT) {
        throw new Error('视频生成超时（超过 12 分钟仍未完成），可稍后重试或缩短时长');
      }
      await new Promise((r) => setTimeout(r, VIDEO_POLL_INTERVAL));

      let completedUrl: string | null = null;
      let failedMsg: string | null = null;

      try {
        const pollRes = await fetch(queryUrl, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(API_TIMEOUT),
        });
        if (pollRes.ok) {
          const data = await pollRes.json();
          if (data.status) status = data.status;
          if (typeof data.progress === 'number') progress = data.progress;
          if (status === 'completed') {
            completedUrl = data.url || null;
            if (!completedUrl) failedMsg = '视频任务已完成，但接口未返回视频地址';
          } else if (status === 'failed') {
            failedMsg = data.error?.message || '视频生成失败';
          }
        }
        // 非 2xx（含 429）只当作这一轮没查到，继续轮询
      } catch {
        // 网络抖动：继续下一轮
      }

      if (failedMsg) throw new Error(failedMsg);
      if (completedUrl) videoUrl = completedUrl;
      onProgress?.({ progress, status });
    }

    return {
      url: videoUrl,
      fallbackResolution: this.getVideoResolutionLabel(aspectRatio, size),
    };
  }

  /** 豆包 Seedance：POST /contents/generations/tasks → 轮询 /tasks/{id} → content.video_url */
  private async runSeedanceTask(ctx: {
    baseUrl: string; model: string; apiKey: string;
    prompt: string; seconds: number; size: string; aspectRatio: string;
    onProgress?: (p: VideoGenProgress) => void;
  }): Promise<{ url: string; headers?: Record<string, string>; fallbackResolution: string }> {
    const { baseUrl, model, apiKey, prompt, seconds, size, aspectRatio, onProgress } = ctx;
    const resolution = this.toSeedanceResolution(size);
    const duration = Math.min(30, Math.max(4, seconds));

    const createRes = await fetch(`${baseUrl}/contents/generations/tasks`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        content: [{ type: 'text', text: prompt }],
        resolution,
        ratio: aspectRatio,
        duration,
        watermark: false,
      }),
      signal: AbortSignal.timeout(API_TIMEOUT),
    });
    if (!createRes.ok) {
      const errText = await createRes.text();
      throw new Error(`创建视频任务失败 (${createRes.status}): ${errText.slice(0, 300)}`);
    }

    const created = await createRes.json();
    const taskId: string | undefined = created.id;
    if (!taskId) throw new Error('视频任务已创建但未返回任务 ID');

    const queryUrl = `${baseUrl}/contents/generations/tasks/${encodeURIComponent(taskId)}`;
    let progress = 0;
    let status = 'queued';
    let videoUrl: string | null = null;
    const startedAt = Date.now();

    while (!videoUrl) {
      if (Date.now() - startedAt > VIDEO_TIMEOUT) {
        throw new Error('视频生成超时（超过 12 分钟仍未完成），可稍后重试或缩短时长');
      }
      await new Promise((r) => setTimeout(r, VIDEO_POLL_INTERVAL));

      let completedUrl: string | null = null;
      let failedMsg: string | null = null;

      try {
        const pollRes = await fetch(queryUrl, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(API_TIMEOUT),
        });
        if (pollRes.ok) {
          const data = await pollRes.json();
          status = data.status || status;
          if (status === 'succeeded') {
            completedUrl = data.content?.video_url || null;
            if (!completedUrl) failedMsg = '任务已完成，但接口未返回视频地址';
          } else if (status === 'failed' || status === 'expired' || status === 'cancelled') {
            failedMsg = data.error?.message || `视频任务${status === 'expired' ? '已超时' : status === 'cancelled' ? '被取消' : '失败'}`;
          }
          progress = status === 'running' ? 50 : 0;
        }
      } catch {
        // 网络抖动：继续下一轮
      }

      if (failedMsg) throw new Error(failedMsg);
      if (completedUrl) videoUrl = completedUrl;
      onProgress?.({ progress, status: status === 'queued' ? 'queued' : 'in_progress' });
    }

    return {
      url: videoUrl,
      fallbackResolution: this.getVideoResolutionLabel(aspectRatio, resolution === '1080p' ? '1080P' : resolution === '4k' ? '2K' : '720P'),
    };
  }

  /** OpenAI Sora：POST /videos → 轮询 /videos/{id} → 完成时 GET /videos/{id}/content 取字节 */
  private async runSoraTask(ctx: {
    baseUrl: string; model: string; apiKey: string;
    prompt: string; seconds: number; size: string; aspectRatio: string;
    onProgress?: (p: VideoGenProgress) => void;
  }): Promise<{ url: string; headers?: Record<string, string>; fallbackResolution: string }> {
    const { baseUrl, model, apiKey, prompt, seconds, size, aspectRatio, onProgress } = ctx;

    // Sora 的 seconds 只收 4/8/12，size 是像素串
    const soraSeconds = [4, 8, 12].reduce((a, b) => (Math.abs(b - seconds) < Math.abs(a - seconds) ? b : a), 4);
    const sizePixel = /^\d+x\d+$/.test(size)
      ? size
      : this.getVideoResolutionLabel(aspectRatio, size === '1080P' ? '1080P' : '720P');

    const createRes = await fetch(`${baseUrl}/videos`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        prompt,
        seconds: String(soraSeconds),
        size: sizePixel,
      }),
      signal: AbortSignal.timeout(API_TIMEOUT),
    });
    if (!createRes.ok) {
      const errText = await createRes.text();
      throw new Error(`创建视频任务失败 (${createRes.status}): ${errText.slice(0, 300)}`);
    }

    const created = await createRes.json();
    const videoId: string | undefined = created.id;
    if (!videoId) throw new Error('视频任务已创建但未返回视频 ID');

    const queryUrl = `${baseUrl}/videos/${encodeURIComponent(videoId)}`;
    let progress = typeof created.progress === 'number' ? created.progress : 0;
    let status: string = created.status || 'queued';
    let contentUrl: string | null = null;
    const startedAt = Date.now();

    while (!contentUrl) {
      if (Date.now() - startedAt > VIDEO_TIMEOUT) {
        throw new Error('视频生成超时（超过 12 分钟仍未完成），可稍后重试或缩短时长');
      }
      await new Promise((r) => setTimeout(r, VIDEO_POLL_INTERVAL));

      try {
        const pollRes = await fetch(queryUrl, {
          headers: { Authorization: `Bearer ${apiKey}` },
          signal: AbortSignal.timeout(API_TIMEOUT),
        });
        if (pollRes.ok) {
          const data = await pollRes.json();
          status = data.status || status;
          if (typeof data.progress === 'number') progress = data.progress;
          if (status === 'completed') {
            contentUrl = `${queryUrl}/content`;
          } else if (status === 'failed') {
            throw new Error(data.error?.message || '视频生成失败');
          }
        }
      } catch (err) {
        // 只有接口明确报失败才抛，网络类错误继续轮询
        if (err instanceof Error && err.message && !/fetch|network|timeout/i.test(err.message)) throw err;
      }

      onProgress?.({ progress, status });
    }

    return {
      url: contentUrl,
      headers: { Authorization: `Bearer ${apiKey}` },
      fallbackResolution: sizePixel,
    };
  }

  /** 分辨率档位 → Seedance 的 resolution 值 */
  private toSeedanceResolution(size: string): '480p' | '720p' | '1080p' | '4k' {
    const map: Record<string, '480p' | '720p' | '1080p' | '4k'> = {
      '480p': '480p',
      '720p': '720p',
      '720P': '720p',
      '1080p': '1080p',
      '1080P': '1080p',
      '1K': '1080p',
      '2K': '4k',
      '4k': '4k',
    };
    return map[size] || '720p';
  }

  /** 视频查询端点的站点根地址：baseUrl 去掉末尾的 /v1 之类的版本段 */
  private getVideoQueryOrigin(baseUrl: string): string {
    const trimmed = baseUrl.replace(/\/+$/, '');
    const stripped = trimmed.replace(/\/v\d+(?:beta\d*)?$/i, '');
    try {
      return new URL(stripped).origin;
    } catch {
      return stripped;
    }
  }

  /** 画幅 × 分辨率档 → 像素尺寸（ffprobe 读不到时的兜底值，取自 Agnes 文档映射表） */
  private getVideoResolutionLabel(aspectRatio: string, size: string): string {
    const table: Record<string, Record<string, string>> = {
      '21:9': { '720P': '1470x630', '1080P': '2206x946', '1K': '1024x1024', '2K': '2940x1260' },
      '16:9': { '720P': '1280x720', '1080P': '1920x1080', '1K': '1024x1024', '2K': '2560x1440' },
      '4:3': { '720P': '1112x834', '1080P': '1664x1248', '1K': '1024x1024', '2K': '2224x1668' },
      '1:1': { '720P': '960x960', '1080P': '1440x1440', '1K': '1024x1024', '2K': '1920x1920' },
      '3:4': { '720P': '834x1112', '1080P': '1248x1664', '1K': '1024x1024', '2K': '1668x2224' },
      '9:16': { '720P': '720x1280', '1080P': '1080x1920', '1K': '1024x1024', '2K': '1440x2560' },
    };
    return table[aspectRatio]?.[size] || '1280x720';
  }

  // ─── 获取生成历史 ──

  async getHistory(limit: number = 50): Promise<AIGeneration[]> {    return this.genRepo.findAll(limit);
  }

  // ─── 删除生成历史记录 ──

  async deleteHistory(id: string): Promise<void> {
    await this.genRepo.delete(id);
  }

  // ─── 内部方法 ──

  private getDefaultBaseURL(provider: string): string {
    switch (provider) {
      case 'openai': return 'https://api.openai.com/v1';
      case 'anthropic': return 'https://api.anthropic.com';
      case 'agnes': return 'https://apihub.agnes-ai.com/v1';
      default: return 'https://api.openai.com/v1';
    }
  }

  private getDefaultModel(provider: string): string {
    switch (provider) {
      case 'openai': return 'gpt-4o';
      case 'anthropic': return 'claude-sonnet-4-20250514';
      default: return 'gpt-4o';
    }
  }

  private getHeaders(settings: { aiProvider: string; aiApiKey: string }): Record<string, string> {
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (settings.aiProvider === 'anthropic') {
      headers['x-api-key'] = settings.aiApiKey;
      headers['anthropic-version'] = '2023-06-01';
    } else {
      headers['Authorization'] = `Bearer ${settings.aiApiKey}`;
    }
    return headers;
  }

  /** 调用 LLM 生成 HTML 壁纸代码 */
  private async callLLMForHTML(
    settings: { aiProvider: string; aiApiKey: string; aiBaseUrl: string },
    model: string,
    params: HTMLGenParams
  ): Promise<string> {
    const baseUrl = settings.aiBaseUrl || this.getDefaultBaseURL(settings.aiProvider);
    const isRefine = !!params.existingCode;

    const systemPrompt = isRefine
      ? `You are an expert HTML/CSS/JavaScript developer specializing in creating beautiful desktop wallpaper animations.

You are modifying an EXISTING HTML wallpaper based on the user's refinement instructions.

Rules:
- Output ONLY a complete, self-contained HTML file (no markdown, no explanation)
- The HTML must work standalone with inline CSS and JS
- Use the full viewport (100vw x 100vh)
- Keep the overall style and structure of the original, but apply the requested changes
- Do NOT use external resources (CDN scripts are OK)
- Ensure smooth 60fps animations
- Preserve what works well in the original and only modify what the user asks to change`
      : `You are an expert HTML/CSS/JavaScript developer specializing in creating beautiful desktop wallpaper animations.

Rules:
- Output ONLY a complete, self-contained HTML file (no markdown, no explanation)
- The HTML must work standalone with inline CSS and JS
- Use the full viewport (100vw x 100vh)
- Make it visually stunning with animations, gradients, particles, or other effects
- Do NOT use external resources (CDN scripts are OK)
- Ensure smooth 60fps animations
- The wallpaper should be mesmerizing and suitable for a desktop background`;

    const userPrompt = isRefine
      ? `Here is the current HTML wallpaper code:

\`\`\`html
${params.existingCode}
\`\`\`

Please modify it based on the following instructions:

${params.description}

${params.features?.length ? `Additional features: ${params.features.join(', ')}` : ''}

Output ONLY the complete modified HTML code, nothing else.`
      : `Create an HTML desktop wallpaper based on this description:

${params.description}

${params.features?.length ? `Features to include: ${params.features.join(', ')}` : ''}
${params.resolution ? `Target resolution: ${params.resolution.width}x${params.resolution.height}` : ''}

Output ONLY the complete HTML code, nothing else.`;

    if (settings.aiProvider === 'anthropic') {
      const url = `${baseUrl}/v1/messages`;
      const response = await fetch(url, {
        method: 'POST',
        headers: this.getHeaders(settings),
        body: JSON.stringify({
          model,
          max_tokens: 8192,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
        }),
        signal: AbortSignal.timeout(API_TIMEOUT),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`Anthropic API 失败 (${response.status}): ${errText.slice(0, 200)}`);
      }

      const data = await response.json();
      const text = data.content?.[0]?.text;
      if (!text) throw new Error('Anthropic 返回数据格式异常');
      return this.extractHTML(text);
    } else {
      // OpenAI 兼容格式
      const url = `${baseUrl}/chat/completions`;
      const response = await fetch(url, {
        method: 'POST',
        headers: this.getHeaders(settings),
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          max_tokens: 8192,
        }),
        signal: AbortSignal.timeout(API_TIMEOUT),
      });

      if (!response.ok) {
        const errText = await response.text();
        throw new Error(`API 请求失败 (${response.status}): ${errText.slice(0, 200)}`);
      }

      const data = await response.json();
      const text = data.choices?.[0]?.message?.content;
      if (!text) throw new Error('API 返回数据格式异常');
      return this.extractHTML(text);
    }
  }

  /** 从 URL 下载图片并保存到本地 */
  private async downloadImage(url: string): Promise<string> {
    const response = await fetch(url, { signal: AbortSignal.timeout(API_TIMEOUT) });
    if (!response.ok) throw new Error(`下载图片失败 (${response.status})`);
    const buffer = Buffer.from(await response.arrayBuffer());
    const base64 = buffer.toString('base64');
    const fileManager = getFileManager();
    return fileManager.saveAIGeneratedImage(base64, 'png');
  }

  /** 从 LLM 回复中提取纯 HTML（去除可能的 markdown 代码块包裹） */
  private extractHTML(text: string): string {
    // 去除 ```html ... ``` 包裹
    const match = text.match(/```(?:html)?\s*([\s\S]*?)```/);
    if (match) return match[1].trim();
    // 如果没有代码块包裹，尝试提取 <!DOCTYPE 或 <html 开始的内容
    const htmlStart = text.indexOf('<!DOCTYPE') >= 0 ? text.indexOf('<!DOCTYPE') : text.indexOf('<html');
    if (htmlStart >= 0) return text.slice(htmlStart).trim();
    return text.trim();
  }
}

// 单例
let instance: AIService | null = null;

export function getAIService(): AIService {
  if (!instance) {
    instance = new AIService();
  }
  return instance;
}
