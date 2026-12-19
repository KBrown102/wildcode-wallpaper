import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSkin } from '../../skin';
import { useTheme, getThemeBackdrop, getThemeSpec } from '../../theme';

/**
 * 背景皮肤层，垫在所有面板下面。
 *
 * 背景来源两级：优先用户在壁纸库里选的皮肤；没选皮肤时，用当前主题自带的背景素材。
 * 图片走一层 CSS 背景，HTML 塞 iframe（不吃鼠标），视频交给 <video>。
 * 三者同一时刻只有一个可见；上面再压一层可调浓度的黑，保证面板上的字看得清。
 */
export const BackgroundLayer: React.FC = () => {
  const skin = useSkin();
  const themeId = useTheme((s) => s.themeId);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  // 用户皮肤是否有效（解析出了资源地址）
  const skinActive = !!skin.media && !!skin.url;
  // 主题自带背景兜底
  const themeBackdrop = getThemeBackdrop(themeId);
  const themeSpec = getThemeSpec(themeId);

  const activeMedia = skinActive
    ? skin.media
    : themeBackdrop
      ? ('image' as const)
      : null;
  const activeUrl = skinActive ? skin.url : themeBackdrop ?? '';
  const activeFit = skinActive ? skin.fit : themeSpec.backdropFit ?? 'cover';
  const activeDim = skinActive ? skin.dim : themeSpec.backdropDim ?? 32;

  // 静音起播一定放行，起来之后再按用户上次设的音量试一次；
  // 被策略挡回来就退回静音继续播，别在墙上挂一块黑屏。
  useEffect(() => {
    const node = videoRef.current;
    if (!node || activeMedia !== 'video') return;

    node.volume = Math.max(0, Math.min(100, skin.volume)) / 100;
    if (skin.paused) {
      node.pause();
      return;
    }

    node.muted = true;
    setAutoplayBlocked(false);
    const attempt = node.play();
    if (attempt && attempt.then) {
      attempt
        .then(() => {
          if (!skin.muted) {
            node.muted = false;
            if (node.paused) {
              node.muted = true;
              skin.setVideo({ muted: true });
              setAutoplayBlocked(true);
              void node.play().catch(() => {});
            }
          }
        })
        .catch(() => setAutoplayBlocked(true));
    }
  }, [activeMedia, activeUrl, skin.muted, skin.volume, skin.paused, skin.setVideo]);

  if (!activeMedia || !activeUrl) return null;

  return (
    <div className="bg-layer" aria-hidden>
      {activeMedia === 'image' && (
        <div
          className={`bg-photo fit-${activeFit}`}
          style={{ backgroundImage: `url("${activeUrl}")` }}
        />
      )}

      {activeMedia === 'video' && (
        <video
          ref={videoRef}
          className={`bg-video fit-${activeFit === 'contain' ? 'contain' : 'cover'}`}
          src={activeUrl}
          muted={skin.muted}
          loop
          playsInline
          preload="auto"
        />
      )}

      {activeMedia === 'html' && (
        <iframe className="bg-html" src={activeUrl} sandbox="allow-scripts" title="界面皮肤" />
      )}

      <div className="bg-scrim" style={{ opacity: activeDim / 100 }} />

      {skinActive && activeMedia === 'video' &&
        createPortal(
          <div className={`bg-controls${autoplayBlocked ? ' warn' : ''}`}>
            <button onClick={() => skin.setVideo({ paused: !skin.paused })} title={skin.paused ? '播放' : '暂停'}>
              {skin.paused ? '播放' : '暂停'}
            </button>
            <button onClick={() => skin.setVideo({ muted: !skin.muted })} title={skin.muted ? '取消静音' : '静音'}>
              {skin.muted ? '取消静音' : '静音'}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={skin.volume}
              onChange={(e) => skin.setVideo({ volume: Number(e.target.value) })}
              aria-label="背景音量"
            />
            {autoplayBlocked && <span className="hint">浏览器拦截了自动播放，点播放继续</span>}
          </div>,
          document.body
        )}
    </div>
  );
};
