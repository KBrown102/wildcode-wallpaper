import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { LayoutGrid, Sparkles, Heart, Settings, Layers } from 'lucide-react';

const menuItems = [
  { path: '/gallery', label: '壁纸库', icon: LayoutGrid },
  { path: '/generate', label: 'AI 生成', icon: Sparkles },
  { path: '/favorites', label: '收藏', icon: Heart },
  { path: '/settings', label: '设置', icon: Settings },
];

export const Sidebar: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <span className="sidebar-logo-mark">
          <Layers size={15} strokeWidth={2} />
        </span>
        <div>
          <div className="sidebar-logo-text">WildCode</div>
          <div className="sidebar-logo-sub">桌面壁纸工具</div>
        </div>
      </div>
      <nav className="sidebar-nav">
        {menuItems.map((item) => {
          const isActive = location.pathname === item.path;
          const Icon = item.icon;
          return (
            <button
              key={item.path}
              className={`sidebar-item ${isActive ? 'active' : ''}`}
              onClick={() => navigate(item.path)}
            >
              <Icon size={17} strokeWidth={1.8} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
      <div className="sidebar-footer">v0.2.0</div>
    </aside>
  );
};
