import React, { useEffect, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Wallpaper } from '../../shared/types';

const TYPE_LABEL: Record<string, string> = { image: '图片', html: 'HTML', video: '视频' };

const Favorites: React.FC = () => {
  const navigate = useNavigate();
  const [wallpapers, setWallpapers] = useState<Wallpaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [activeWallpaperId, setActiveWallpaperId] = useState<string | null>(null);
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  const [menuId, setMenuId] = useState<string | null>(null);
  const [menuUp, setMenuUp] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  const loadFavorites = async () => {
    setLoading(true);
    try {
      const list = await window.api.library.list({ isFavorite: true });
      setWallpapers(list);
      const urls: Record<string, string> = {};
      for (const wp of list) {
        if (wp.thumbnailPath) {
          try {
            const url = await window.api.system.getFileAsDataURL(wp.thumbnailPath);
            if (url) urls[wp.id] = url;
          } catch { /* ignore */ }
        }
      }
      setThumbUrls(urls);
    } catch (err) {
      console.error('Failed to load favorites:', err);
    } finally {
      setLoading(false);
    }
  };

  const detectActive = async () => {
    try {
      const id = await window.api.wallpaper.getCurrentId();
      setActiveWallpaperId(id);
    } catch { /* ignore */ }
  };

  useEffect(() => {
    loadFavorites();
    detectActive();
  }, []);

  // 点空白处收起菜单
  useEffect(() => {
    if (!menuId) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setMenuId(null);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [menuId]);

  const handleApply = async (wp: Wallpaper) => {
    if (activeWallpaperId === wp.id) {
      setApplyingId(wp.id);
      try {
        await window.api.wallpaper.cancel();
        setActiveWallpaperId(null);
      } catch (err) {
        alert(`取消壁纸失败: ${String(err)}`);
      } finally {
        setApplyingId(null);
      }
      return;
    }
    setApplyingId(wp.id);
    try {
      const result = wp.type === 'image'
        ? await window.api.wallpaper.setImage(wp.id, 'fill')
        : await window.api.wallpaper.setHTML(wp.id);
      if (result.success) setActiveWallpaperId(wp.id);
      else alert(`设置壁纸失败: ${result.error}`);
    } catch (err) {
      alert(`设置壁纸失败: ${String(err)}`);
    } finally {
      setApplyingId(null);
    }
  };

  const handleUnfavorite = async (id: string) => {
    await window.api.library.toggleFavorite(id);
    await loadFavorites();
  };

  const handleDelete = async (id: string) => {
    if (activeWallpaperId === id) {
      await window.api.wallpaper.cancel();
      setActiveWallpaperId(null);
    }
    if (!confirm('确定要删除这个壁纸吗？')) return;
    await window.api.library.remove(id);
    await loadFavorites();
  };

  const currentName = wallpapers.find(w => w.id === activeWallpaperId)?.name;

  return (
    <div ref={wrapRef}>
      <div className="lib-head">
        <div>
          <h1>收藏</h1>
          <p>
            {wallpapers.length} 张{currentName ? ` · 当前壁纸：${currentName}` : ' · 还没套用壁纸'}
          </p>
        </div>
      </div>

      {loading ? (
        <div style={{ padding: '28px 0', color: 'var(--color-text-secondary)', fontSize: 12 }}>
          加载中…
        </div>
      ) : wallpapers.length === 0 ? (
        <div style={{ padding: '56px 0', textAlign: 'center', color: 'var(--color-text-secondary)' }}>
          <div style={{ fontSize: 34, marginBottom: 10, opacity: 0.3 }}>♡</div>
          <div style={{ fontSize: 13, color: 'var(--color-text-primary)', marginBottom: 6 }}>还没有收藏</div>
          <div style={{ fontSize: 11 }}>在壁纸库卡片右上角的 ⋯ 里点“收藏”</div>
        </div>
      ) : (
        <div className="lib-grid">
          {wallpapers.map((wp) => {
            const isActive = activeWallpaperId === wp.id;
            const isApplying = applyingId === wp.id;
            const thumb = thumbUrls[wp.id];
            return (
              <div
                key={wp.id}
                className={`lib-card${isActive ? ' selected' : ''}`}
                onClick={() => handleApply(wp)}
                title={`${wp.name} · 点击设为壁纸`}
              >
                <div className="lib-thumb">
                  {thumb ? (
                    <img src={thumb} alt={wp.name} draggable={false} />
                  ) : (
                    <div className="lib-thumb-ph">
                      {wp.type === 'html' ? 'HTML' : wp.type === 'video' ? 'VIDEO' : '无预览'}
                    </div>
                  )}
                  {isApplying && (
                    <div style={{
                      position: 'absolute', inset: 0, display: 'flex',
                      alignItems: 'center', justifyContent: 'center',
                      background: 'rgba(6,10,14,0.55)', fontSize: 11, color: '#EEF4FA',
                    }}>设置中…</div>
                  )}
                </div>

                <div className="lc-body">
                  <b>{wp.name}</b>
                  <span>{TYPE_LABEL[wp.type] || wp.type}</span>
                </div>

                <div className={`lib-more-wrap${menuId === wp.id && menuUp ? ' up' : ''}`} onMouseDown={e => e.stopPropagation()}>
                  <button
                    className={`lib-more${menuId === wp.id ? ' open' : ''}`}
                    title="更多"
                    onClick={e => {
                      e.stopPropagation();
                      const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
                      setMenuUp(window.innerHeight - r.bottom < 200);
                      setMenuId(menuId === wp.id ? null : wp.id);
                    }}
                  >
                    <MoreHorizontal size={13} />
                  </button>
                  {menuId === wp.id && (
                    <div className="lib-menu">
                      <button onClick={e => { e.stopPropagation(); setMenuId(null); handleUnfavorite(wp.id); }}>
                        取消收藏
                      </button>
                      <button onClick={e => { e.stopPropagation(); setMenuId(null); navigate(`/detail/${wp.id}`); }}>
                        详情
                      </button>
                      <button className="danger" onClick={e => { e.stopPropagation(); setMenuId(null); handleDelete(wp.id); }}>
                        删除
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default Favorites;
