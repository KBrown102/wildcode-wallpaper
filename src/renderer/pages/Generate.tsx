import React, { useEffect, useState, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Tabs, Input, Select, Button, Card, message, Space, Progress } from 'antd';
import {
  PictureOutlined,
  CodeOutlined,
  VideoCameraOutlined,
  ThunderboltOutlined,
  CheckCircleOutlined,
  CloseCircleOutlined,
  KeyOutlined,
  LinkOutlined,
  InfoCircleOutlined,
  DeleteOutlined,
  EditOutlined,
} from '@ant-design/icons';
import type { ImageGenParams, HTMLGenParams, VideoGenParams, AIGeneration, VideoProtocol } from '../../shared/types';

const { TextArea } = Input;

const C = {
  text: 'var(--color-text-primary)',
  text2: 'var(--color-text-secondary)',
  text3: 'var(--color-text-tertiary)',
  card: 'var(--surface-06)',
  border: 'var(--surface-08)',
  brand: 'var(--color-brand)',
  brandLight: 'var(--color-brand-light)',
  success: 'var(--color-success)',
  error: 'var(--color-error)',
};

/** 尺寸候选（各家平台接受的档位不同，按模型自动收窄） */
const imageSizes = [
  { value: '1024x1024', label: '1024 x 1024 (方形)' },
  { value: '1792x1024', label: '1792 x 1024 (横屏)' },
  { value: '1024x1792', label: '1024 x 1792 (竖屏)' },
];

/** 全集之外的尺寸也给个中文说明，避免下拉里只剩一串像素 */
const extraSizeLabels: Record<string, string> = {
  '1280x720': '1280 x 720 (横屏)',
  '720x1280': '720 x 1280 (竖屏)',
  '768x1024': '768 x 1024 (竖版)',
  '1024x768': '1024 x 768 (横版)',
  '1536x1024': '1536 x 1024 (横屏)',
  '1024x1536': '1024 x 1536 (竖屏)',
};

/** 图片生成平台预设（sizes 为该平台接受的尺寸，避免把 1792x1024 传给 gpt-image-1） */
const imagePresets = [
  {
    name: 'Agnes AI', baseUrl: 'https://apihub.agnes-ai.com/v1', model: 'agnes-image-2.0-flash',
    sizes: ['1024x1024', '1792x1024', '1024x1792'],
  },
  {
    name: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1', model: 'black-forest-labs/FLUX.1-schnell',
    sizes: ['1024x1024', '768x1024', '1024x768'],
  },
  {
    name: '豆包 Seedream', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: 'doubao-seedream-3-0-t2i-250415',
    sizes: ['1024x1024', '1280x720', '720x1280'],
  },
  {
    name: 'OpenAI gpt-image-1', baseUrl: 'https://api.openai.com/v1', model: 'gpt-image-1',
    sizes: ['1024x1024', '1536x1024', '1024x1536'],
  },
];

/** HTML 生成平台预设 */
const htmlPresets = [
  { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-chat' },
  { name: '智谱清言', baseUrl: 'https://open.bigmodel.cn/api/paas/v4', model: 'glm-4' },
  { name: '月之暗面', baseUrl: 'https://api.moonshot.cn/v1', model: 'moonshot-v1-8k' },
  { name: '豆包（方舟）', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: 'doubao-seed-1-6-250615' },
];

/** 视频生成平台预设（protocol 决定建任务/轮询/取成品走哪套规范） */
const videoPresets: Array<{ name: string; baseUrl: string; model: string; protocol: VideoProtocol }> = [
  { name: 'Agnes 视频 2.5', baseUrl: 'https://api.agnes-ai.cn/v1', model: 'agnes-video-2.5', protocol: 'agnes' },
  { name: 'Agnes 视频 2.5 Flash', baseUrl: 'https://api.agnes-ai.cn/v1', model: 'agnes-video-2.5-flash', protocol: 'agnes' },
  { name: '豆包 Seedance', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: 'doubao-seedance-2-0-260128', protocol: 'seedance' },
  { name: 'OpenAI Sora', baseUrl: 'https://api.openai.com/v1', model: 'sora-2', protocol: 'sora' },
];

/** 接口规范选项 */
const videoProtocolOptions = [
  { value: 'agnes', label: 'Agnes（/videos + /agnesapi）' },
  { value: 'seedance', label: '豆包 Seedance（/contents/generations/tasks）' },
  { value: 'sora', label: 'OpenAI Sora（/videos + /content）' },
];

const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

/** 时长档位：Agnes 4-12；Seedance 4-30；Sora 只有 4/8/12 */
const videoSecondsOptions: Record<VideoProtocol, Array<{ value: number; label: string }>> = {
  agnes: range(4, 12).map((s) => ({ value: s, label: `${s} 秒` })),
  seedance: [4, 5, 6, 8, 10, 12, 15, 20, 25, 30].map((s) => ({ value: s, label: `${s} 秒` })),
  sora: [4, 8, 12].map((s) => ({ value: s, label: `${s} 秒` })),
};

/** 分辨率档位：Agnes 是 720P/1080P/2K；Seedance 是 480p~4k */
const videoSizeOptions: Record<VideoProtocol, Array<{ value: string; label: string }>> = {
  agnes: [
    { value: '720P', label: '720P（快、便宜）' },
    { value: '1080P', label: '1080P（高清）' },
    { value: '2K', label: '2K（最清晰，最贵）' },
  ],
  seedance: [
    { value: '480p', label: '480p（最省）' },
    { value: '720p', label: '720p（常用）' },
    { value: '1080p', label: '1080p（高清）' },
    { value: '4k', label: '4K（最清晰）' },
  ],
  // Sora 不支持画幅，尺寸直接给像素档
  sora: [
    { value: '1280x720', label: '1280×720（横屏）' },
    { value: '720x1280', label: '720×1280（竖屏）' },
    { value: '1792x1024', label: '1792×1024（宽横屏）' },
    { value: '1024x1792', label: '1024×1792（长竖屏）' },
  ],
};

const videoAspectOptions = [
  { value: '16:9', label: '16:9 横屏' },
  { value: '9:16', label: '9:16 竖屏' },
  { value: '21:9', label: '21:9 超宽' },
  { value: '4:3', label: '4:3 传统横屏' },
  { value: '1:1', label: '1:1 方形' },
  { value: '3:4', label: '3:4 竖版' },
];

/** 每秒单价（Agnes Video 2.5 刊例价），用于生成前给个费用预估 */
const videoPricePerSecond: Record<string, number> = { '720P': 0.15, '1080P': 0.25, '1K': 0.25, '2K': 0.35 };

/** 每种规范的默认参数（切协议时把不合法的档位拉回来） */
const VIDEO_DEFAULTS: Record<VideoProtocol, { seconds: number; size: string; baseUrl: string; model: string; modelTest: RegExp }> = {
  agnes: { seconds: 5, size: '720P', baseUrl: 'https://api.agnes-ai.cn/v1', model: 'agnes-video-2.5-flash', modelTest: /^agnes/i },
  seedance: { seconds: 5, size: '720p', baseUrl: 'https://ark.cn-beijing.volces.com/api/v3', model: 'doubao-seedance-2-0-260128', modelTest: /doubao|seedance/i },
  sora: { seconds: 8, size: '1280x720', baseUrl: 'https://api.openai.com/v1', model: 'sora-2', modelTest: /^sora/i },
};

const presetBtnStyle: React.CSSProperties = {
  padding: '3px 10px', border: `1px solid ${C.border}`, borderRadius: 6,
  background: 'var(--surface-03)', color: C.text2,
  cursor: 'pointer', fontSize: 12, transition: 'all 0.2s',
};

const configCardStyle: React.CSSProperties = {
  background: 'var(--brand-a06)', borderColor: 'var(--brand-a15)',
  marginBottom: 16,
};

const labelStyle: React.CSSProperties = { color: C.text3, fontSize: 11, marginBottom: 4 };

const inputStyle: React.CSSProperties = { background: 'var(--surface-04)', color: C.text };

const Generate: React.FC = () => {
  const [searchParams] = useSearchParams();
  const refineId = searchParams.get('refine') || '';
  const refineType = searchParams.get('type') || '';

  const [activeTab, setActiveTab] = useState<'image' | 'html' | 'video'>(refineType === 'image' ? 'image' : 'html');
  const [generating, setGenerating] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [configReady, setConfigReady] = useState(false);

  // Image generation state
  const [imagePrompt, setImagePrompt] = useState('');
  const [imageSize, setImageSize] = useState('1792x1024');

  // HTML generation state
  const [htmlDesc, setHtmlDesc] = useState('');
  const [htmlFeatures, setHtmlFeatures] = useState('');

  // Video generation state
  const [videoPrompt, setVideoPrompt] = useState('');
  const [videoSeconds, setVideoSeconds] = useState(5);
  const [videoSize, setVideoSize] = useState<string>('720P');
  const [videoAspect, setVideoAspect] = useState<'16:9' | '9:16' | '21:9' | '4:3' | '1:1' | '3:4'>('16:9');
  const [videoProtocol, setVideoProtocol] = useState<VideoProtocol>('agnes');
  const [videoProgress, setVideoProgress] = useState<{ progress: number; status: string } | null>(null);

  // Refine mode state
  const [refineMode, setRefineMode] = useState(!!refineId);
  const [refineWallpaperName, setRefineWallpaperName] = useState('');
  const [existingCode, setExistingCode] = useState('');

  // History state
  const [history, setHistory] = useState<AIGeneration[]>([]);
  const [historyLoaded, setHistoryLoaded] = useState(false);

  // ── 图片接口配置 ──
  const [aiProvider, setAiProvider] = useState('custom');
  const [aiApiKey, setAiApiKey] = useState('');
  const [aiBaseUrl, setAiBaseUrl] = useState('');
  const [aiModel, setAiModel] = useState('');

  // ── HTML 接口配置 ──
  const [aiHtmlApiKey, setAiHtmlApiKey] = useState('');
  const [aiHtmlBaseUrl, setAiHtmlBaseUrl] = useState('');
  const [aiHtmlModel, setAiHtmlModel] = useState('');

  // ── 视频接口配置 ──
  const [aiVideoApiKey, setAiVideoApiKey] = useState('');
  const [aiVideoBaseUrl, setAiVideoBaseUrl] = useState('');
  const [aiVideoModel, setAiVideoModel] = useState('');

  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** 防抖保存 */
  const debouncedSave = useCallback((key: string, value: string) => {
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      window.api.settings.set(key, value).then(() => message.success('已保存', 1));
    }, 400);
  }, []);

  const updateConfig = (setter: React.Dispatch<React.SetStateAction<string>>, key: string, value: string) => {
    setter(value);
    debouncedSave(key, value);
  };

  /** 加载配置 */
  useEffect(() => {
    window.api.settings.getAll().then(s => {
      if (s) {
        setAiProvider(s.aiProvider || 'custom');
        setAiApiKey(s.aiApiKey || '');
        setAiBaseUrl(s.aiBaseUrl || '');
        setAiModel(s.aiModel || '');
        setAiHtmlApiKey(s.aiHtmlApiKey || '');
        setAiHtmlBaseUrl(s.aiHtmlBaseUrl || '');
        setAiHtmlModel(s.aiHtmlModel || '');
        setAiVideoApiKey(s.aiVideoApiKey || '');
        setAiVideoBaseUrl(s.aiVideoBaseUrl || '');
        setAiVideoModel(s.aiVideoModel || '');
        setVideoProtocol((s.aiVideoProtocol as VideoProtocol) || 'agnes');
      }
      setConfigReady(true);
    }).catch(() => setConfigReady(true));
    return () => { if (saveTimerRef.current) clearTimeout(saveTimerRef.current); };
  }, []);

  /** 加载生成历史 */
  const loadHistory = useCallback(async () => {
    try {
      const records = await window.api.ai.getHistory(30);
      setHistory(records);
      setHistoryLoaded(true);
    } catch {
      setHistoryLoaded(true);
    }
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  /** 订阅主进程推送的视频生成进度 */
  useEffect(() => {
    const off = window.api.ai.onVideoProgress((p) => setVideoProgress(p));
    return () => { if (typeof off === 'function') off(); };
  }, []);

  /** 优化模式：从详情页进入时加载原始壁纸信息 */
  useEffect(() => {
    if (!refineId) return;

    (async () => {
      try {
        const list = await window.api.library.list({});
        const wp = list.find((w: any) => w.id === refineId);
        if (!wp) return;

        setRefineWallpaperName(wp.name);

        if (wp.type === 'html') {
          // 读取 HTML 源文件内容
          const fp = wp.filePath.replace(/\\/g, '/');
          const entryPath = /\.html?$/i.test(fp) ? fp : `${fp}/index.html`;
          try {
            const resp = await fetch(`file:///${entryPath}`);
            if (resp.ok) {
              const code = await resp.text();
              setExistingCode(code);
            }
          } catch {
            console.warn('Failed to read HTML file for refine mode');
          }
          setHtmlDesc(wp.name.replace(/^AI:\s*/, ''));
          setActiveTab('html');
        } else if (wp.type === 'image') {
          setImagePrompt(wp.name.replace(/^AI:\s*/, ''));
          setActiveTab('image');
        }
      } catch (err) {
        console.error('Failed to load wallpaper for refine:', err);
      }
    })();
  }, [refineId]);

  const applyImagePreset = (p: typeof imagePresets[0]) => {
    updateConfig(setAiBaseUrl, 'aiBaseUrl', p.baseUrl);
    updateConfig(setAiModel, 'aiModel', p.model);
    message.success(`图片生成已切换为${p.name}`);
  };

  const applyHtmlPreset = (p: typeof htmlPresets[0]) => {
    updateConfig(setAiHtmlBaseUrl, 'aiHtmlBaseUrl', p.baseUrl);
    updateConfig(setAiHtmlModel, 'aiHtmlModel', p.model);
    message.success(`HTML 生成已切换为${p.name}`);
  };

  const applyVideoPreset = (p: typeof videoPresets[0]) => {
    switchVideoProtocol(p.protocol);
    updateConfig(setAiVideoBaseUrl, 'aiVideoBaseUrl', p.baseUrl);
    updateConfig(setAiVideoModel, 'aiVideoModel', p.model);
    message.success(`视频生成已切换为${p.name}`);
  };

  /**
   * 切接口规范：时长/分辨率拉回该规范的档位；
   * 模型和 Base URL 若明显属于上一家（或还停在上一家默认值），一并换过去，
   * 免得选了 Sora 却把 agnes-video 的模型名发给 OpenAI。
   */
  const switchVideoProtocol = (p: VideoProtocol) => {
    const prev = videoProtocol;
    setVideoProtocol(p);
    window.api.settings.set('aiVideoProtocol', p).catch(() => { /* 忽略保存失败 */ });
    const d = VIDEO_DEFAULTS[p];
    setVideoSeconds(d.seconds);
    setVideoSize(d.size);

    if (aiVideoModel.trim() && !d.modelTest.test(aiVideoModel.trim())) {
      updateConfig(setAiVideoModel, 'aiVideoModel', d.model);
    }
    const prevBase = VIDEO_DEFAULTS[prev].baseUrl;
    if (aiVideoBaseUrl.trim() && aiVideoBaseUrl.trim().replace(/\/+$/, '') === prevBase) {
      updateConfig(setAiVideoBaseUrl, 'aiVideoBaseUrl', d.baseUrl);
    }
  };

  /** 生图尺寸候选：跟当前模型所属平台走，别把 1792x1024 传给只认三档的 gpt-image-1 */
  const activeImageSizes = React.useMemo(() => {
    const preset = imagePresets.find((p) => p.model === aiModel);
    const values = preset ? preset.sizes : imageSizes.map((s) => s.value);
    return values.map((v) => imageSizes.find((s) => s.value === v) || { value: v, label: extraSizeLabels[v] || v });
  }, [aiModel]);

  /** 模型一切换就把尺寸收回到可用档位 */
  useEffect(() => {
    if (!activeImageSizes.some((s) => s.value === imageSize)) {
      setImageSize(activeImageSizes[0].value);
    }
  }, [activeImageSizes, imageSize]);

  /** 视频时长/尺寸也跟着协议收口：旧配置或换协议后留下的非法档位回到该协议默认 */
  useEffect(() => {
    if (!videoSecondsOptions[videoProtocol].some((o) => o.value === videoSeconds)) {
      setVideoSeconds(VIDEO_DEFAULTS[videoProtocol].seconds);
    }
    if (!videoSizeOptions[videoProtocol].some((o) => o.value === videoSize)) {
      setVideoSize(VIDEO_DEFAULTS[videoProtocol].size);
    }
  }, [videoProtocol, videoSeconds, videoSize]);

  const handleGenerateImage = async () => {
    if (!imagePrompt.trim()) { message.warning('请输入描述'); return; }
    setGenerating(true);
    setResult(null);
    try {
      const [w, h] = imageSize.split('x').map(Number);
      const res = await window.api.ai.generateImage({ prompt: imagePrompt.trim(), width: w, height: h });
      if (res.success && res.generation) {
        setResult(res.generation);
        message.success('图片生成成功！');
        loadHistory();
      } else {
        message.error(res.error || '生成失败');
      }
    } catch (err) { message.error(`生成失败: ${String(err)}`); }
    finally { setGenerating(false); }
  };

  const handleGenerateHTML = async () => {
    if (!htmlDesc.trim()) { message.warning('请输入描述'); return; }
    setGenerating(true);
    setResult(null);
    try {
      const features = htmlFeatures.split(/[,，\n]/).map(s => s.trim()).filter(Boolean);
      const params: HTMLGenParams = {
        description: htmlDesc.trim(),
        features: features.length > 0 ? features : undefined,
      };
      // 优化模式：传入原始 HTML 代码
      if (refineMode && existingCode) {
        params.existingCode = existingCode;
      }
      const res = await window.api.ai.generateHTML(params);
      if (res.success && res.generation) {
        setResult(res.generation);
        message.success('HTML 壁纸生成成功！');
        loadHistory();
      } else {
        message.error(res.error || '生成失败');
      }
    } catch (err) { message.error(`生成失败: ${String(err)}`); }
    finally { setGenerating(false); }
  };

  const handleGenerateVideo = async () => {
    if (!videoPrompt.trim()) { message.warning('请输入描述'); return; }
    setGenerating(true);
    setResult(null);
    setVideoProgress({ progress: 0, status: 'queued' });
    try {
      const params: VideoGenParams = {
        prompt: videoPrompt.trim(),
        protocol: videoProtocol,
        seconds: videoSeconds,
        size: videoSize,
        aspectRatio: videoAspect,
      };
      const res = await window.api.ai.generateVideo(params);
      if (res.success && res.generation) {
        setResult(res.generation);
        message.success('视频壁纸生成成功！');
        loadHistory();
      } else {
        message.error(res.error || '生成失败');
      }
    } catch (err) { message.error(`生成失败: ${String(err)}`); }
    finally {
      setGenerating(false);
      setVideoProgress(null);
    }
  };

  const handleSetAsWallpaper = async () => {
    if (!result?.wallpaperId) return;
    try {
      const res = result.type === 'image'
        ? await window.api.wallpaper.setImage(result.wallpaperId, 'fill')
        : result.type === 'video'
          ? await window.api.wallpaper.setVideo(result.wallpaperId)
          : await window.api.wallpaper.setHTML(result.wallpaperId);
      if (res.success) message.success('已设为壁纸');
      else message.error(res.error || '设置失败');
    } catch (err) { message.error(`设置失败: ${String(err)}`); }
  };

  /** 删除历史记录 */
  const handleDeleteHistory = async (id: string) => {
    try {
      const res = await window.api.ai.deleteHistory(id);
      if (res.success) {
        setHistory(prev => prev.filter(h => h.id !== id));
        message.success('已删除');
      } else {
        message.error(res.error || '删除失败');
      }
    } catch (err) {
      message.error(`删除失败: ${String(err)}`);
    }
  };

  const exitRefineMode = () => {
    setRefineMode(false);
    setRefineWallpaperName('');
    setExistingCode('');
    setHtmlDesc('');
    window.location.hash = '#/generate';
  };

  if (!configReady) {
    return <div style={{ padding: 40, textAlign: 'center', color: C.text2 }}>加载中...</div>;
  }

  return (
    <div style={{ maxWidth: 720 }}>
      <h2 className="drag-handle" style={{ color: C.text, fontSize: 15, fontWeight: 700, margin: '0 0 24px',
        background: 'linear-gradient(135deg, var(--color-text-primary), var(--color-brand))',
        WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
        AI 生成
      </h2>

      {/* 优化模式横幅 */}
      {refineMode && (
        <div style={{
          padding: '12px 16px', marginBottom: 16, borderRadius: 10,
          background: 'var(--brand-a12)', border: '1px solid var(--brand-a30)',
          display: 'flex', alignItems: 'center', gap: 10,
        }}>
          <EditOutlined style={{ color: C.brandLight, fontSize: 16 }} />
          <div style={{ flex: 1 }}>
            <div style={{ color: C.text, fontSize: 13, fontWeight: 500 }}>
              优化模式：{refineWallpaperName}
            </div>
            <div style={{ color: C.text3, fontSize: 11, marginTop: 2 }}>
              修改描述后重新生成，AI 将基于原始代码进行优化
            </div>
          </div>
          <button onClick={exitRefineMode} style={{
            padding: '4px 12px', borderRadius: 6, border: `1px solid ${C.border}`,
            background: 'transparent', color: C.text2, cursor: 'pointer', fontSize: 12,
          }}>退出</button>
        </div>
      )}

      <Tabs
        activeKey={activeTab}
        onChange={(key) => { setActiveTab(key as 'image' | 'html' | 'video'); setResult(null); }}
        items={[
          /* ════════ 图片生成 Tab ════════ */
          {
            key: 'image',
            label: <span><PictureOutlined /> 图片生成</span>,
            children: (
              <div>
                {/* 接口配置 */}
                <Card size="small" style={configCardStyle} styles={{ body: { padding: '14px 18px' } }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <PictureOutlined style={{ color: C.brandLight, fontSize: 14 }} />
                    <span style={{ color: C.text, fontSize: 13, fontWeight: 500 }}>接口配置</span>
                    <span style={{ color: C.text3, fontSize: 11 }}>/images/generations</span>
                    <span style={{ color: C.text3, fontSize: 11, marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <InfoCircleOutlined />
                      需要文生图模型（DALL-E、FLUX 等），纯文本 LLM 无法生图
                    </span>
                  </div>

                  {/* 平台预设 */}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                    {imagePresets.map(p => (
                      <button key={p.name} onClick={() => applyImagePreset(p)} style={presetBtnStyle}
                        onMouseEnter={e => { (e.target as HTMLElement).style.borderColor = C.brand; (e.target as HTMLElement).style.color = C.text; }}
                        onMouseLeave={e => { (e.target as HTMLElement).style.borderColor = C.border; (e.target as HTMLElement).style.color = C.text2; }}>
                        {p.name}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                    <div style={{ width: 120 }}>
                      <div style={labelStyle}>Provider</div>
                      <Select value={aiProvider} size="small"
                        onChange={v => updateConfig(setAiProvider, 'aiProvider', v)}
                        options={[
                          { value: 'openai', label: 'OpenAI' },
                          { value: 'anthropic', label: 'Anthropic' },
                          { value: 'custom', label: '自定义' },
                        ]}
                        style={{ width: '100%' }}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={labelStyle}>API Key</div>
                      <Input.Password value={aiApiKey} size="small"
                        onChange={e => updateConfig(setAiApiKey, 'aiApiKey', e.target.value)}
                        placeholder="sk-..." style={inputStyle}
                        prefix={<KeyOutlined style={{ color: C.text3, fontSize: 12 }} />}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <div style={{ flex: 1 }}>
                      <div style={labelStyle}>Base URL</div>
                      <Input value={aiBaseUrl} size="small"
                        onChange={e => updateConfig(setAiBaseUrl, 'aiBaseUrl', e.target.value)}
                        placeholder="https://api.openai.com/v1" style={inputStyle}
                        prefix={<LinkOutlined style={{ color: C.text3, fontSize: 12 }} />}
                      />
                    </div>
                    <div style={{ width: 180 }}>
                      <div style={labelStyle}>模型</div>
                      <Input value={aiModel} size="small"
                        onChange={e => updateConfig(setAiModel, 'aiModel', e.target.value)}
                        placeholder="dall-e-3" style={inputStyle}
                        prefix={<ThunderboltOutlined style={{ color: C.text3, fontSize: 12 }} />}
                      />
                    </div>
                  </div>
                </Card>

                {/* 生成表单 */}
                <Card size="small" style={{ background: C.card, borderColor: C.border, marginBottom: 16 }}
                  styles={{ body: { padding: 20 } }}>
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ color: C.text2, fontSize: 13, marginBottom: 8 }}>描述你想生成的壁纸</div>
                    <TextArea value={imagePrompt} onChange={e => setImagePrompt(e.target.value)}
                      placeholder="例如：赛博朋克风格的城市夜景，霓虹灯闪烁，雨夜街道，4K画质"
                      rows={4} style={{ ...inputStyle, borderColor: C.border }} />
                  </div>
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ color: C.text2, fontSize: 13, marginBottom: 8 }}>图片尺寸</div>
                    <Select value={imageSize} onChange={setImageSize} options={activeImageSizes}
                      style={{ width: '100%', background: 'var(--surface-04)', color: C.text }} />
                  </div>
                  <Button type="primary" onClick={handleGenerateImage} loading={generating}
                    icon={<ThunderboltOutlined />} block
                    style={{ background: C.brand, borderColor: C.brand, height: 44, fontSize: 15 }}>
                    {generating ? '生成中（约 30-60 秒）...' : '生成图片壁纸'}
                  </Button>
                </Card>
              </div>
            ),
          },

          /* ════════ HTML 生成 Tab ════════ */
          {
            key: 'html',
            label: <span><CodeOutlined /> HTML 生成</span>,
            children: (
              <div>
                {/* 接口配置 */}
                <Card size="small" style={configCardStyle} styles={{ body: { padding: '14px 18px' } }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <CodeOutlined style={{ color: C.brandLight, fontSize: 14 }} />
                    <span style={{ color: C.text, fontSize: 13, fontWeight: 500 }}>接口配置</span>
                    <span style={{ color: C.text3, fontSize: 11 }}>/chat/completions</span>
                    <span style={{ color: C.text3, fontSize: 11, marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <InfoCircleOutlined />
                      需要 LLM（DeepSeek、GPT-4o、GLM-4 等），文生图模型无法生成代码
                    </span>
                  </div>

                  {/* 平台预设 */}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                    {htmlPresets.map(p => (
                      <button key={p.name} onClick={() => applyHtmlPreset(p)} style={presetBtnStyle}
                        onMouseEnter={e => { (e.target as HTMLElement).style.borderColor = C.brand; (e.target as HTMLElement).style.color = C.text; }}
                        onMouseLeave={e => { (e.target as HTMLElement).style.borderColor = C.border; (e.target as HTMLElement).style.color = C.text2; }}>
                        {p.name}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                    <div style={{ flex: 1 }}>
                      <div style={labelStyle}>API Key</div>
                      <Input.Password value={aiHtmlApiKey} size="small"
                        onChange={e => updateConfig(setAiHtmlApiKey, 'aiHtmlApiKey', e.target.value)}
                        placeholder="sk-...（留空则使用图片生成的 API Key）" style={inputStyle}
                        prefix={<KeyOutlined style={{ color: C.text3, fontSize: 12 }} />}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <div style={{ flex: 1 }}>
                      <div style={labelStyle}>Base URL（留空使用图片生成的 URL）</div>
                      <Input value={aiHtmlBaseUrl} size="small"
                        onChange={e => updateConfig(setAiHtmlBaseUrl, 'aiHtmlBaseUrl', e.target.value)}
                        placeholder="https://api.deepseek.com/v1" style={inputStyle}
                        prefix={<LinkOutlined style={{ color: C.text3, fontSize: 12 }} />}
                      />
                    </div>
                    <div style={{ width: 180 }}>
                      <div style={labelStyle}>模型</div>
                      <Input value={aiHtmlModel} size="small"
                        onChange={e => updateConfig(setAiHtmlModel, 'aiHtmlModel', e.target.value)}
                        placeholder="deepseek-chat" style={inputStyle}
                        prefix={<ThunderboltOutlined style={{ color: C.text3, fontSize: 12 }} />}
                      />
                    </div>
                  </div>
                </Card>

                {/* 生成表单 */}
                <Card size="small" style={{ background: C.card, borderColor: C.border, marginBottom: 16 }}
                  styles={{ body: { padding: 20 } }}>
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ color: C.text2, fontSize: 13, marginBottom: 8 }}>
                      {refineMode ? '描述你想修改的内容' : '描述你想要的动态壁纸效果'}
                    </div>
                    <TextArea value={htmlDesc} onChange={e => setHtmlDesc(e.target.value)}
                      placeholder={refineMode
                        ? '例如：颜色改成深蓝色调，增加更多流星效果'
                        : '例如：深蓝色宇宙背景，缓慢旋转的星云，偶尔划过的流星，带有微妙的粒子效果'}
                      rows={4} style={{ ...inputStyle, borderColor: C.border }} />
                  </div>
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ color: C.text2, fontSize: 13, marginBottom: 8 }}>特效要求（可选，逗号分隔）</div>
                    <Input value={htmlFeatures} onChange={e => setHtmlFeatures(e.target.value)}
                      placeholder="例如：粒子效果, 渐变动画, 鼠标交互"
                      style={{ ...inputStyle, borderColor: C.border }} />
                  </div>
                  {refineMode && existingCode && (
                    <div style={{ marginBottom: 16 }}>
                      <div style={{ color: C.text3, fontSize: 11, marginBottom: 4 }}>原始代码（AI 将基于此代码修改）</div>
                      <div style={{
                        padding: '8px 12px', borderRadius: 6, maxHeight: 80, overflow: 'hidden',
                        background: 'rgba(0,0,0,0.3)', color: C.text3, fontSize: 11,
                        fontFamily: 'monospace', lineHeight: 1.4,
                        border: '1px solid var(--surface-05)',
                      }}>
                        {existingCode.slice(0, 200)}{existingCode.length > 200 ? '...' : ''}
                      </div>
                    </div>
                  )}
                  <Button type="primary" onClick={handleGenerateHTML} loading={generating}
                    icon={<ThunderboltOutlined />} block
                    style={{ background: C.brand, borderColor: C.brand, height: 44, fontSize: 15 }}>
                    {generating ? '生成中（约 30-60 秒）...' : refineMode ? '优化生成 HTML 壁纸' : '生成 HTML 壁纸'}
                  </Button>
                </Card>
              </div>
            ),
          },

          /* ════════ 视频生成 Tab ════════ */
          {
            key: 'video',
            label: <span><VideoCameraOutlined /> 视频生成</span>,
            children: (
              <div>
                {/* 接口配置 */}
                <Card size="small" style={configCardStyle} styles={{ body: { padding: '14px 18px' } }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                    <VideoCameraOutlined style={{ color: C.brandLight, fontSize: 14 }} />
                    <span style={{ color: C.text, fontSize: 13, fontWeight: 500 }}>接口配置</span>
                    <span style={{ color: C.text3, fontSize: 11 }}>POST /videos（异步任务）</span>
                    <span style={{ color: C.text3, fontSize: 11, marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 4 }}>
                      <InfoCircleOutlined />
                      三家异步任务规范各不一样，选预设会自动切到对应规范
                    </span>
                  </div>

                  {/* 平台预设 */}
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                    {videoPresets.map(p => (
                      <button key={p.name} onClick={() => applyVideoPreset(p)} style={presetBtnStyle}
                        onMouseEnter={e => { (e.target as HTMLElement).style.borderColor = C.brand; (e.target as HTMLElement).style.color = C.text; }}
                        onMouseLeave={e => { (e.target as HTMLElement).style.borderColor = C.border; (e.target as HTMLElement).style.color = C.text2; }}>
                        {p.name}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                    <div style={{ flex: 1 }}>
                      <div style={labelStyle}>API Key</div>
                      <Input.Password value={aiVideoApiKey} size="small"
                        onChange={e => updateConfig(setAiVideoApiKey, 'aiVideoApiKey', e.target.value)}
                        placeholder="sk-...（留空则使用图片生成的 API Key）" style={inputStyle}
                        prefix={<KeyOutlined style={{ color: C.text3, fontSize: 12 }} />}
                      />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 10 }}>
                    <div style={{ flex: 1 }}>
                      <div style={labelStyle}>Base URL（选预设会自动填）</div>
                      <Input value={aiVideoBaseUrl} size="small"
                        onChange={e => updateConfig(setAiVideoBaseUrl, 'aiVideoBaseUrl', e.target.value)}
                        placeholder="https://api.agnes-ai.cn/v1" style={inputStyle}
                        prefix={<LinkOutlined style={{ color: C.text3, fontSize: 12 }} />}
                      />
                    </div>
                    <div style={{ width: 220 }}>
                      <div style={labelStyle}>接口规范</div>
                      <Select value={videoProtocol} onChange={(v) => switchVideoProtocol(v as VideoProtocol)}
                        size="small" options={videoProtocolOptions} style={{ width: '100%' }} />
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 10, marginTop: 10 }}>
                    <div style={{ flex: 1 }}>
                      <div style={labelStyle}>模型</div>
                      <Input value={aiVideoModel} size="small"
                        onChange={e => updateConfig(setAiVideoModel, 'aiVideoModel', e.target.value)}
                        placeholder={videoProtocol === 'seedance'
                          ? 'doubao-seedance-2-0-260128'
                          : videoProtocol === 'sora' ? 'sora-2' : 'agnes-video-2.5'}
                        style={inputStyle}
                        prefix={<ThunderboltOutlined style={{ color: C.text3, fontSize: 12 }} />}
                      />
                    </div>
                  </div>
                </Card>

                {/* 生成表单 */}
                <Card size="small" style={{ background: C.card, borderColor: C.border, marginBottom: 16 }}
                  styles={{ body: { padding: 20 } }}>
                  <div style={{ marginBottom: 16 }}>
                    <div style={{ color: C.text2, fontSize: 13, marginBottom: 8 }}>描述你想要的动态壁纸</div>
                    <TextArea value={videoPrompt} onChange={e => setVideoPrompt(e.target.value)}
                      placeholder="例如：夜晚的森林中三只猫组成微型铜管乐队向前行进，镜头平稳后退，月光穿过树叶，自然脚步声与乐器声，电影级质感"
                      rows={4} style={{ ...inputStyle, borderColor: C.border }} />
                    <div style={{ color: C.text3, fontSize: 11, marginTop: 6 }}>
                      按「主体与场景 → 动作与变化 → 镜头语言 → 视觉风格 → 声音与节奏」写，出片更稳
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
                    <div style={{ width: 110 }}>
                      <div style={labelStyle}>时长</div>
                      <Select value={videoSeconds} onChange={setVideoSeconds} size="small"
                        options={videoSecondsOptions[videoProtocol]} style={{ width: '100%' }} />
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={labelStyle}>{videoProtocol === 'sora' ? '尺寸' : '分辨率'}</div>
                      <Select value={videoSize} onChange={v => setVideoSize(v)} size="small"
                        options={videoSizeOptions[videoProtocol]} style={{ width: '100%' }} />
                    </div>
                    {videoProtocol !== 'sora' && (
                      <div style={{ flex: 1.2 }}>
                        <div style={labelStyle}>画幅</div>
                        <Select value={videoAspect} onChange={v => setVideoAspect(v)} size="small"
                          options={videoAspectOptions} style={{ width: '100%' }} />
                      </div>
                    )}
                  </div>

                  <div style={{ color: C.text3, fontSize: 11, marginBottom: 16 }}>
                    {videoProtocol === 'agnes'
                      ? (aiVideoModel.includes('flash')
                        ? 'Flash 档 720P 当前限时免费（以平台账单为准）'
                        : `本次约 ¥${(videoSeconds * (videoPricePerSecond[videoSize] || 0.15)).toFixed(2)}，实际费用以平台账单为准；时长越短越便宜`)
                      : videoProtocol === 'seedance'
                        ? '按方舟的 token 计费，含音频会更贵；具体以平台账单为准'
                        : 'Sora 按秒计费且需组织验证，具体以平台账单为准'}
                  </div>

                  {generating && videoProgress && (
                    <div style={{ marginBottom: 16 }}>
                      <Progress
                        percent={videoProgress.progress}
                        status={videoProgress.status === 'saved' ? 'success' : 'active'}
                        strokeColor={C.brand}
                        size="small"
                      />
                      <div style={{ color: C.text3, fontSize: 11 }}>
                        {videoProgress.status === 'queued' && '任务排队中...'}
                        {videoProgress.status === 'in_progress' && '正在生成画面...'}
                        {videoProgress.status === 'saved' && '已完成，正在入库...'}
                      </div>
                    </div>
                  )}

                  <Button type="primary" onClick={handleGenerateVideo} loading={generating}
                    icon={<ThunderboltOutlined />} block
                    style={{ background: C.brand, borderColor: C.brand, height: 44, fontSize: 15 }}>
                    {generating ? '生成中（视频通常需要 1-5 分钟）...' : '生成视频壁纸'}
                  </Button>
                </Card>
              </div>
            ),
          },
        ]}
      />

      {/* 生成结果 */}
      {result && (
        <Card size="small" style={{ background: C.card, borderColor: C.border, marginTop: 16 }}
          styles={{ body: { padding: 20 } }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
            {result.status === 'success' ? (
              <CheckCircleOutlined style={{ color: C.success, fontSize: 18 }} />
            ) : (
              <CloseCircleOutlined style={{ color: C.error, fontSize: 18 }} />
            )}
            <span style={{ color: C.text, fontWeight: 500 }}>
              {result.status === 'success' ? '生成成功' : '生成失败'}
            </span>
          </div>
          {result.status === 'success' && result.wallpaperId && (
            <Space>
              <Button type="primary" onClick={handleSetAsWallpaper}
                style={{ background: C.brand, borderColor: C.brand }}>
                设为壁纸
              </Button>
            </Space>
          )}
          {result.errorMessage && (
            <div style={{ color: C.error, fontSize: 13, marginTop: 8 }}>{result.errorMessage}</div>
          )}
        </Card>
      )}

      {/* 生成历史 */}
      {historyLoaded && (
        <div style={{ marginTop: 32 }}>
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ color: C.text, fontSize: 16, fontWeight: 600 }}>生成历史</span>
            <span style={{ color: C.text3, fontSize: 12, marginLeft: 8 }}>({history.length})</span>
          </div>

          {history.length === 0 ? (
            <div style={{
              padding: '24px', textAlign: 'center', color: C.text3, fontSize: 13,
              background: C.card, borderRadius: 10, border: `1px solid ${C.border}`,
            }}>
              暂无生成记录
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {history.map(record => (
                <div key={record.id} style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '10px 14px', borderRadius: 8,
                  background: C.card, border: `1px solid ${C.border}`,
                  transition: 'background 0.2s',
                }}
                  onMouseEnter={e => { (e.currentTarget as HTMLElement).style.background = 'var(--surface-08)'; }}
                  onMouseLeave={e => { (e.currentTarget as HTMLElement).style.background = C.card as string; }}
                >
                  {/* 类型标签 */}
                  <span style={{
                    fontSize: 10, padding: '2px 6px', borderRadius: 4, fontWeight: 600,
                    background: record.type === 'image'
                      ? 'rgba(79,157,126,0.14)'
                      : record.type === 'video'
                        ? 'rgba(214,158,74,0.16)'
                        : 'var(--brand-a15)',
                    color: record.type === 'image'
                      ? C.success
                      : record.type === 'video'
                        ? '#d69e4a'
                        : C.brandLight,
                  }}>
                    {record.type === 'image' ? '图片' : record.type === 'video' ? '视频' : 'HTML'}
                  </span>

                  {/* 提示词摘要 */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{
                      color: C.text, fontSize: 13, overflow: 'hidden',
                      textOverflow: 'ellipsis', whiteSpace: 'nowrap',
                    }}>
                      {record.prompt}
                    </div>
                    <div style={{ color: C.text3, fontSize: 11, marginTop: 2 }}>
                      {new Date(record.createdAt).toLocaleString('zh-CN', {
                        month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit'
                      })}
                      {record.status === 'success' && (
                        <span style={{ color: C.success, marginLeft: 8 }}>成功</span>
                      )}
                      {record.status === 'failed' && (
                        <span style={{ color: C.error, marginLeft: 8 }}>失败</span>
                      )}
                      {record.status === 'pending' && (
                        <span style={{ color: C.text3, marginLeft: 8 }}>进行中</span>
                      )}
                    </div>
                  </div>

                  {/* 删除按钮 */}
                  <button
                    onClick={() => handleDeleteHistory(record.id)}
                    title="删除记录"
                    style={{
                      background: 'none', border: 'none', cursor: 'pointer',
                      color: C.text3, fontSize: 14, padding: '4px',
                      display: 'flex', alignItems: 'center',
                      transition: 'color 0.2s',
                    }}
                    onMouseEnter={e => { (e.currentTarget as HTMLElement).style.color = C.error; }}
                    onMouseLeave={e => { (e.currentTarget as HTMLElement).style.color = C.text3; }}
                  >
                    <DeleteOutlined />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default Generate;



