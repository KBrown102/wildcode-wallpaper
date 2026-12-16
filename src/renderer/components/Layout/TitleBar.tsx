import React from 'react';
import { Minus, X } from 'lucide-react';
import logo from '../../assets/logo.png';

/**
 * 顶栏：品牌、版本、窗口按钮。
 * 窗口是 frame:false 且固定尺寸（不可拉伸），所以只有最小化和关闭两个按钮。
 * 拖拽区靠 CSS 的 -webkit-app-region。
 */
export const TitleBar: React.FC = () => (
  <header className="app-head panel">
    <div className="head-brand">
      <img className="head-logo" src={logo} alt="WildCode" draggable={false} />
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
