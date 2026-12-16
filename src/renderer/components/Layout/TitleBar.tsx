import React, { useEffect, useState } from 'react';
import { Minus, X } from 'lucide-react';
import logo from '../../assets/logo.png';

/**
 * 顶栏：品牌、版本、窗口按钮。
 * 窗口是 frame:false、固定尺寸（不能拖边缩放），最大化 / 还原走自绘按钮 + IPC。
 * 拖拽区靠 CSS 的 -webkit-app-region。
 */

/** Windows 风格的最大化图标：一个方框 */
const MaximizeIcon: React.FC = () => (
  <svg width="11" height="11" viewBox="0 0 11 11" fill="none" stroke="currentColor" strokeWidth="1.1">
    <rect x="1.2" y="1.2" width="8.6" height="8.6" rx="1" />
  </svg>
);

/** Windows 风格的还原图标：两个叠起来的小方框 */
const RestoreIcon: React.FC = () => (
  <svg width="11" height="11" viewBox="0 0 11 11" fill="none" stroke="currentColor" strokeWidth="1.1">
    <rect x="1.2" y="3.2" width="6.6" height="6.6" rx="1" />
    <path d="M3.6 3.2V1.9a.7.7 0 0 1 .7-.7h4.6a.7.7 0 0 1 .7.7v4.6a.7.7 0 0 1-.7.7H8" />
  </svg>
);

export const TitleBar: React.FC = () => {
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    let alive = true;
    window.api.system.isMaximized().then((v) => {
      if (alive) setMaximized(v);
    });
    const off = window.api.system.onMaximizeChange(setMaximized);
    return () => {
      alive = false;
      off?.();
    };
  }, []);

  return (
    <header className="app-head panel">
      <div className="head-brand">
        <img className="head-logo" src={logo} alt="WildCode" draggable={false} />
        <div className="head-title-box">
          <span className="head-title">WildCode</span>
          <span className="head-sub">桌面壁纸</span>
        </div>
        <span className="head-ver">v{__APP_VERSION__}</span>
      </div>

      <div className="head-right">
        <div className="head-controls">
          <button className="head-btn" onClick={() => window.api.system.minimize()} title="最小化">
            <Minus size={13} />
          </button>
          <button
            className="head-btn"
            onClick={() => window.api.system.maximize()}
            title={maximized ? '向下还原' : '最大化'}
          >
            {maximized ? <RestoreIcon /> : <MaximizeIcon />}
          </button>
          <button
            className="head-btn head-btn-close"
            onClick={() => window.api.system.close()}
            title="关闭"
          >
            <X size={13} />
          </button>
        </div>
      </div>
    </header>
  );
};
