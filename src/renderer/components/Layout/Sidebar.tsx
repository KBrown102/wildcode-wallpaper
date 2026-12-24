import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { LayoutGrid, Sparkles, Heart, History, Settings } from 'lucide-react';
import logo from '../../assets/logo.png';

const menuItems = [
  { path: '/gallery', label: '壁纸库', icon: LayoutGrid, group: '壁纸' },
  { path: '/generate', label: 'AI 生成', icon: Sparkles, group: '壁纸' },
  { path: '/favorites', label: '收藏', icon: Heart, group: '壁纸' },
  { path: '/history', label: '生成历史', icon: History, group: '壁纸' },
  { path: '/settings', label: '设置', icon: Settings, group: '系统' },
];

export const Sidebar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const groups = ['壁纸', '系统'];

  return (
    <aside className="sidebar">
      <div className="sidebar-inner">
        {/* 品牌区放在侧栏顶部，顶栏只留窗口按钮 */}
        <div className="side-brand">
          <img src={logo} alt="WildCode" draggable={false} />
          <div>
            <b>WildCode</b>
            <small>Wallpaper v{__APP_VERSION__}</small>
          </div>
        </div>

        {groups.map((group) => (
          <div className="sidebar-group" key={group}>
            <div className="sidebar-label">{group}</div>
            <nav className="sidebar-nav">
              {menuItems
                .filter((item) => item.group === group)
                .map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    location.pathname === item.path ||
                    (item.path === '/gallery' && location.pathname === '/');
                  return (
                    <button
                      key={item.path}
                      className={`sidebar-item${isActive ? ' active' : ''}`}
                      onClick={() => navigate(item.path)}
                    >
                      <Icon size={15} strokeWidth={1.7} />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
            </nav>
          </div>
        ))}

        <div className="side-note">全部在本机处理，不上传服务器。</div>
        <a
          className="side-site"
          href="https://wallpaper.wildcode.cn"
          target="_blank"
          rel="noopener noreferrer"
        >
          官网 · wallpaper.wildcode.cn ↗
        </a>
      </div>
    </aside>
  );
};


