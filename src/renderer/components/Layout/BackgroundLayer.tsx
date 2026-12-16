import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useSkin } from '../../skin';

/**
 * 背景皮肤层，垫在所有面板下面。
 *
 * 图片走一层 CSS 背景，HTML 塞 iframe（不吃鼠标），视频交给 <video>。
 * 三者同一时刻只有一个可见；上面再压一层可调浓度的黑，保证面板上的字看得清。
 */
export const BackgroundLayer: React.FC = () => {
  const { media, url, fit, dim, muted, volume, paused, setVideo } = useSkin();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);

  // 静音起播一定放行，起来之后再按用户上次设的音量试一次；
  // 被策略挡回来就退回静音继续播，别在墙上挂一块黑屏。
  useEffect(() => {
    const node = videoRef.current;
    if (!node || media !== 'video') return;

    node.volume = Math.max(0, Math.min(100, volume)) / 100;
    if (paused) {
      node.pause();
      return;
    }

    node.muted = true;
    setAutoplayBlocked(false);
    const attempt = node.play();
    if (attempt && attempt.then) {
      attempt
        .then(() => {
          if (!muted) {
            node.muted = false;
            if (node.paused) {
              node.muted = true;
              setVideo({ muted: true });
              setAutoplayBlocked(true);
              void node.play().catch(() => {});
            }
          }
        })
        .catch(() => setAutoplayBlocked(true));
    }
  }, [media, url, muted, volume, paused, setVideo]);

  if (!media || !url) return null;

  return (
    <div className="bg-layer" aria-hidden>
      {media === 'image' && (
        <div
          className={`bg-photo fit-${fit}`}
          style={{ backgroundImage: `url("${url}")` }}
        />
      )}

      {media === 'video' && (
        <video
          ref={videoRef}
          className={`bg-video fit-${fit === 'contain' ? 'contain' : 'cover'}`}
          src={url}
          muted={muted}
          loop
          playsInline
          preload="auto"
        />
      )}

      {media === 'html' && (
        <iframe className="bg-html" src={url} sandbox="allow-scripts" title="界面皮肤" />
      )}

      <div className="bg-scrim" style={{ opacity: dim / 100 }} />

      {media === 'video' &&
        createPortal(
          <div className={`bg-controls${autoplayBlocked ? ' warn' : ''}`}>
            <button onClick={() => setVideo({ paused: !paused })} title={paused ? '播放' : '暂停'}>
              {paused ? '播放' : '暂停'}
            </button>
            <button onClick={() => setVideo({ muted: !muted })} title={muted ? '取消静音' : '静音'}>
              {muted ? '取消静音' : '静音'}
            </button>
            <input
              type="range"
              min={0}
              max={100}
              step={1}
              value={volume}
              onChange={(e) => setVideo({ volume: Number(e.target.value) })}
              aria-label="背景音量"
            />
            {autoplayBlocked && <span className="hint">浏览器拦截了自动播放，点播放继续</span>}
          </div>,
          document.body
        )}
    </div>
  );
};
