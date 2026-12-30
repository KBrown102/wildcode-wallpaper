import React, { useEffect, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, MoreHorizontal } from 'lucide-react';
import type { Wallpaper } from '../../shared/types';

/** 预制标签 */
const PRESET_TAGS = ['风景', '动漫', '抽象', '科技', '自然', '城市', '简约', '暗色', '明亮', 'AI生成'];

const TYPE_LABEL: Record<string, string> = { image: '图片', html: 'HTML', video: '视频' };

const Gallery: React.FC = () => {
  const navigate = useNavigate();
  const [wallpapers, setWallpapers] = useState<Wallpaper[]>([]);
  const [builtins, setBuiltins] = useState<Wallpaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<'all' | 'image' | 'html' | 'video'>('all');
  const [search, setSearch] = useState('');
  const [applyingId, setApplyingId] = useState<string | null>(null);
  const [activeWallpaperId, setActiveWallpaperId] = useState<string | null>(null);
  const [thumbUrls, setThumbUrls] = useState<Record<string, string>>({});
  // 卡片更多菜单 / 导入菜单
  const [menuId, setMenuId] = useState<string | null>(null);
  /** 菜单靠窗口底部时改成向上展开，免得被切掉 */
  const [menuUp, setMenuUp] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  // 标签编辑
  const [editingTagId, setEditingTagId] = useState<string | null>(null);
  const [customTagInput, setCustomTagInput] = useState('');
  const customTagRef = useRef<HTMLInputElement>(null);
  // 拖拽排序
  const [dragId, setDragId] = useState<string | null>(null);
  const didDragRef = useRef(false);

  /** 点空白处收起所有浮层 */
  useEffect(() => {
    const close = () => {
      setMenuId(null);
      setImportOpen(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  /** 加载壁纸列表和缩略图（一次拉全量，筛选和搜索都在前端做） */
  const loadWallpapers = async () => {
    setLoading(true);
    try {
      const list = await window.api.library.list({});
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
      setThumbUrls(prev => ({ ...prev, ...urls }));
    } catch (err) {
      console.error('Failed to load wallpapers:', err);
    } finally {
      setLoading(false);
    }
  };

  /** 加载软件自带的只读内置壁纸（不写库，只取清单和预览图） */
  const loadBuiltins = async () => {
    try {
      const list = await window.api.library.listBuiltin();
      setBuiltins(list);
      const urls: Record<string, string> = {};
      for (const wp of list) {
        try {
          const url = await window.api.system.getFileAsDataURL(wp.filePath);
          if (url) urls[wp.id] = url;
        } catch { /* ignore */ }
      }
      setThumbUrls(prev => ({ ...prev, ...urls }));
    } catch (err) {
      console.error('Failed to load builtin wallpapers:', err);
    }
  };

  /** 检测当前正在使用的壁纸 */
  const detectActiveWallpaper = async () => {
    try {
      const id = await window.api.wallpaper.getCurrentId();
      setActiveWallpaperId(id);
    } catch {
      setActiveWallpaperId(null);
    }
  };

  useEffect(() => {
    loadWallpapers();
    loadBuiltins();
    detectActiveWallpaper();
  }, []);

  /** 内置在前、我的在后，按类型和关键词过滤 */
  const items = React.useMemo(() => {
    const kw = search.trim().toLowerCase();
    const match = (w: Wallpaper) => {
      if (filter !== 'all' && w.type !== filter) return false;
      if (!kw) return true;
      return (
        w.name.toLowerCase().includes(kw) ||
        (w.tags || []).some(t => t.toLowerCase().includes(kw))
      );
    };
    return [
      ...builtins.filter(match).map(wp => ({ wp, builtin: true })),
      ...wallpapers.filter(match).map(wp => ({ wp, builtin: false })),
    ];
  }, [builtins, wallpapers, filter, search]);

  /** 当前壁纸名字，放副标题里 */
  const currentName = React.useMemo(() => {
    const cur = [...builtins, ...wallpapers].find(w => w.id === activeWallpaperId);
    return cur?.name || null;
  }, [builtins, wallpapers, activeWallpaperId]);

  const handleImportImage = async () => {
    const filePath = await window.api.system.selectFile({
      filters: [{ name: '图片文件', extensions: ['png', 'jpg', 'jpeg', 'webp', 'bmp'] }],
    });
    if (!filePath) return;
    const result = await window.api.library.add(filePath);
    if (result.success) { await loadWallpapers(); await detectActiveWallpaper(); }
    else alert(`导入失败: ${result.error}`);
  };

  const handleImportHTML = async () => {
    const dirPath = await window.api.system.selectDirectory();
    if (!dirPath) return;
    const result = await window.api.library.importHTML(dirPath);
    if (result.success) { await loadWallpapers(); await detectActiveWallpaper(); }
    else alert(`导入失败: ${result.error}`);
  };

  const handleImportHTMLFile = async () => {
    const filePath = await window.api.system.selectFile({
      filters: [{ name: 'HTML 文件', extensions: ['html', 'htm'] }],
    });
    if (!filePath) return;
    const result = await window.api.library.add(filePath);
    if (result.success) { await loadWallpapers(); await detectActiveWallpaper(); }
    else alert(`导入失败: ${result.error}`);
  };

  const handleImportVideo = async () => {
    const filePath = await window.api.system.selectFile({
      filters: [{ name: '视频文件', extensions: ['mp4', 'webm', 'avi', 'mov', 'mkv'] }],
    });
    if (!filePath) return;
    const result = await window.api.library.importVideo(filePath);
    if (result.success) { await loadWallpapers(); await detectActiveWallpaper(); }
    else alert(`导入失败: ${result.error}`);
  };

  /** 设为壁纸 / 取消壁纸 */
  const handleApply = async (wp: Wallpaper) => {
    if (editingTagId) return;
    if (didDragRef.current) { didDragRef.current = false; return; }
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
        : wp.type === 'video'
          ? await window.api.wallpaper.setVideo(wp.id)
          : await window.api.wallpaper.setHTML(wp.id);
      if (result.success) {
        setActiveWallpaperId(wp.id);
      } else {
        alert(`设置壁纸失败: ${result.error}`);
      }
    } catch (err) {
      alert(`设置壁纸失败: ${String(err)}`);
    } finally {
      setApplyingId(null);
    }
  };

  const handleToggleFavorite = async (id: string) => {
    const result = await window.api.library.toggleFavorite(id);
    setWallpapers(prev => prev.map(wp =>
      wp.id === id ? { ...wp, isFavorite: result.isFavorite } : wp
    ));
  };

  // ─── 拖拽调整顺序（内置壁纸固定在前，不参与） ──

  const handleDragStart = (e: React.DragEvent, id: string) => {
    setDragId(id);
    didDragRef.current = true;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
  };

  /** 拖到某张卡片上时实时挪位：落点在卡片上半就插到它前面，下半就插到它后面 */
  const handleDragOverCard = (e: React.DragEvent, targetId: string) => {
    if (!dragId || dragId === targetId) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
    const dropAfter = e.clientY > rect.top + rect.height / 2;

    setWallpapers(prev => {
      const from = prev.findIndex(w => w.id === dragId);
      if (from < 0 || !prev.some(w => w.id === targetId)) return prev;

      const next = [...prev];
      const [moved] = next.splice(from, 1);
      const to = next.findIndex(w => w.id === targetId);
      next.splice(dropAfter ? to + 1 : to, 0, moved);

      const before = prev.map(w => w.id).join(',');
      const after = next.map(w => w.id).join(',');
      return before === after ? prev : next;
    });
  };

  const handleDragEnd = async () => {
    setDragId(null);
    if (wallpapers.length === 0) return;
    const ids = wallpapers.map(w => w.id);
    const result = await window.api.library.reorder(ids);
    if (result && !result.success) {
      console.error('保存壁纸顺序失败:', result.error);
      await loadWallpapers();
    }
  };

  const handleDelete = async (id: string) => {
    if (activeWallpaperId === id) {
      await window.api.wallpaper.cancel();
      setActiveWallpaperId(null);
    }
    if (!confirm('确定要删除这个壁纸吗？')) return;
    const result = await window.api.library.remove(id);
    if (result && !result.success) {
      alert(`删除失败: ${result.error}`);
      return;
    }
    await loadWallpapers();
  };

  const handleShowInFolder = async (wp: Wallpaper) => {
    await window.api.system.showInFolder(wp.filePath);
  };

  // ─── 标签编辑 ──

  const handleStartEditTags = (id: string) => {
    setEditingTagId(id);
    setCustomTagInput('');
    setTimeout(() => customTagRef.current?.focus(), 50);
  };

  const handleToggleTag = async (wp: Wallpaper, tag: string) => {
    const hasTag = wp.tags?.includes(tag);
    const newTags = hasTag
      ? wp.tags.filter(t => t !== tag)
      : [...(wp.tags || []), tag];
    const updated = await window.api.library.update(wp.id, { tags: newTags });
    if (updated) {
      setWallpapers(prev => prev.map(w => w.id === wp.id ? { ...w, tags: newTags } : w));
    }
  };

  const handleAddCustomTag = async (wp: Wallpaper) => {
    const tag = customTagInput.trim();
    if (!tag) return;
    if (wp.tags?.includes(tag)) { setCustomTagInput(''); return; }
    const newTags = [...(wp.tags || []), tag];
    const updated = await window.api.library.update(wp.id, { tags: newTags });
    if (updated) {
      setWallpapers(prev => prev.map(w => w.id === wp.id ? { ...w, tags: newTags } : w));
      setCustomTagInput('');
    }
  };

  const tabs = [
    { v: 'all' as const, label: '全部' },
    { v: 'image' as const, label: '图片' },
    { v: 'html' as const, label: 'HTML' },
    { v: 'video' as const, label: '视频' },
  ];

  return (
    <div>
      {/* 标题 + 搜索 */}
      <div className="lib-head">
        <div>
          <h1>壁纸库</h1>
          <p>
            {items.length} 张{currentName ? ` · 当前壁纸：${currentName}` : ' · 还没套用壁纸'}
          </p>
        </div>
        <div className="lib-search">
          <Search />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="搜索壁纸、标签"
          />
        </div>
      </div>

      {/* 类型筛选 */}
      <div className="lib-toolbar">
        {tabs.map(t => (
          <button
            key={t.v}
            className={`lib-tab${filter === t.v ? ' on' : ''}`}
            onClick={() => setFilter(t.v)}
          >
            {t.label}
          </button>
        ))}
        <span className="lib-count">共 {items.length} 张</span>
      </div>

      {/* 网格：卡片 + 末尾导入位 */}
      <div className="lib-grid">
        {items.map(({ wp, builtin }) => {
          const isActive = activeWallpaperId === wp.id;
          const isApplying = applyingId === wp.id;
          const thumb = thumbUrls[wp.id];
          return (
            <div
              key={wp.id}
              className={`lib-card${isActive ? ' selected' : ''}${dragId === wp.id ? ' dragging' : ''}`}
              onClick={() => handleApply(wp)}
              draggable={!builtin}
              onDragStart={builtin ? undefined : (e) => handleDragStart(e, wp.id)}
              onDragOver={builtin ? undefined : (e) => handleDragOverCard(e, wp.id)}
              onDragEnd={builtin ? undefined : handleDragEnd}
              style={builtin ? undefined : { cursor: dragId ? 'grabbing' : 'grab', opacity: dragId === wp.id ? 0.45 : 1 }}
              title={builtin ? `${wp.name}（内置，只读）` : `${wp.name} · 点击设为壁纸，拖动可调整顺序`}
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

              {!builtin && (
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
                      <button onClick={e => { e.stopPropagation(); setMenuId(null); handleToggleFavorite(wp.id); }}>
                        {wp.isFavorite ? '取消收藏' : '收藏'}
                      </button>
                      <button onClick={e => { e.stopPropagation(); setMenuId(null); handleShowInFolder(wp); }}>
                        打开所在目录
                      </button>
                      <button onClick={e => { e.stopPropagation(); setMenuId(null); handleStartEditTags(wp.id); }}>
                        编辑标签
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
              )}

              {editingTagId === wp.id && (
                <div
                  className="lib-tag-editor"
                  onMouseDown={e => e.stopPropagation()}
                  onClick={e => e.stopPropagation()}
                >
                  <div className="row">
                    {PRESET_TAGS.map(tag => (
                      <button
                        key={tag}
                        className={`tag-btn${wp.tags?.includes(tag) ? ' on' : ''}`}
                        onClick={() => handleToggleTag(wp, tag)}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                  <div className="custom">
                    <input
                      ref={customTagRef}
                      value={customTagInput}
                      placeholder="自定义标签"
                      onChange={e => setCustomTagInput(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') handleAddCustomTag(wp); }}
                    />
                    <button className="tag-btn" onClick={() => handleAddCustomTag(wp)}>加</button>
                  </div>
                  <button className="done" onClick={() => setEditingTagId(null)}>完成</button>
                </div>
              )}
            </div>
          );
        })}

        {/* 导入位：网格最后一位 */}
        <div
          className={`lib-card lib-add${importOpen ? ' open' : ''}`}
          onMouseDown={e => e.stopPropagation()}
          onClick={() => setImportOpen(v => !v)}
          title="导入壁纸"
        >
          {!importOpen && (
            <>
              <span className="plus">+</span>
              <span>导入壁纸</span>
            </>
          )}
          {importOpen && (
            <div className="lib-add-menu">
              <button onClick={e => { e.stopPropagation(); setImportOpen(false); handleImportImage(); }}>导入图片</button>
              <button onClick={e => { e.stopPropagation(); setImportOpen(false); handleImportHTMLFile(); }}>导入 HTML 文件</button>
              <button onClick={e => { e.stopPropagation(); setImportOpen(false); handleImportHTML(); }}>导入 HTML 文件夹</button>
              <button onClick={e => { e.stopPropagation(); setImportOpen(false); handleImportVideo(); }}>导入视频</button>
            </div>
          )}
        </div>
      </div>

      {!loading && items.length === 0 && (
        <div style={{ marginTop: 14, textAlign: 'center', fontSize: 11.5, color: 'rgba(236,242,250,0.42)' }}>
          {search ? `没有匹配「${search}」的壁纸` : '这个分类下还没有壁纸，点最后那张卡导入'}
        </div>
      )}
    </div>
  );
};

export default Gallery;
