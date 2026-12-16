import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { LayoutGrid, Sparkles, Heart, Settings } from 'lucide-react';

const menuItems = [
  { path: '/gallery', label: '壁纸库', icon: LayoutGrid, group: '内容' },
  { path: '/generate', label: 'AI 生成', icon: Sparkles, group: '内容' },
  { path: '/favorites', label: '收藏', icon: Heart, group: '内容' },
  { path: '/settings', label: '设置', icon: Settings, group: '应用' },
];

export const Sidebar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const groups = ['内容', '应用'];

  return (
    <aside className="sidebar panel">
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
                    <Icon size={16} strokeWidth={1.8} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
          </nav>
        </div>
      ))}
    </aside>
  );
};
