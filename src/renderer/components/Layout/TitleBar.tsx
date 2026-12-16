import React, { useState, useEffect } from 'react';
import { Minus, Square, X, Layers } from 'lucide-react';

/**
 * 顶栏：品牌、版本、窗口按钮。
 * 窗口是 frame:false，按钮自己画；拖拽区靠 CSS 的 -webkit-app-region。
 */
export const TitleBar: React.FC = () => {
  const [isMaximized, setIsMaximized] = useState(false);

  useEffect(() => {
    const handleResize = () => {
      setIsMaximized(window.matchMedia('(display-mode: fullscreen)').matches);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <header className="app-head panel">
      <div className="head-brand">
        <span className="head-logo">
          <Layers size={15} strokeWidth={2} />
        </span>
        <div className="head-title-box">
          <span className="head-title">WildCode</span>
          <span className="head-sub">桌面壁纸工具</span>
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
            title={isMaximized ? '还原' : '最大化'}
          >
            <Square size={11} />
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
