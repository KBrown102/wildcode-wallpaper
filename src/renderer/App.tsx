import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { ConfigProvider, theme, message } from 'antd';
import zhCN from 'antd/locale/zh_CN';
import { Sidebar } from './components/Layout/Sidebar';
import { TitleBar } from './components/Layout/TitleBar';
import { BackgroundLayer } from './components/Layout/BackgroundLayer';
import CloseDialog from './components/CloseDialog';
import Gallery from './pages/Gallery';
import Generate from './pages/Generate';
import Favorites from './pages/Favorites';
import History from './pages/History';
import Settings from './pages/Settings';
import Detail from './pages/Detail';
import { useTheme, resolveAccent, findTheme, getThemeBackdrop } from './theme';
import { useSkin } from './skin';
import { onAccentText } from '../shared/theme';
import './styles/global.css';

// 消息提示需要在标题栏（36px）下方显示，避免被遮挡
message.config({ top: 44 });

export default function App() {
  const [showCloseDialog, setShowCloseDialog] = useState(false);
  const { themeId, accent, hydrate } = useTheme();
  const skinMedia = useSkin((s) => s.media);
  const hydrateSkin = useSkin((s) => s.hydrate);

  useEffect(() => {
    hydrate();
    void hydrateSkin();
  }, [hydrate, hydrateSkin]);

  // 有用户皮肤或当前主题自带背景时，面板才半透明透出底层
  const themeBackdrop = getThemeBackdrop(themeId);
  const hasBg = !!skinMedia || !!themeBackdrop;

  useEffect(() => {
    const handler = () => setShowCloseDialog(true);
    window.api.system.onCloseDialog?.(handler);
    return () => window.api.system.offCloseDialog?.(handler);
  }, []);

  const handleCloseResponse = useCallback(async (action: 'tray' | 'quit' | 'cancel', remember: boolean) => {
    setShowCloseDialog(false);
    await window.api.system.sendCloseResponse?.(action, remember);
  }, []);

  // antd 的 token 跟着主题走，否则按钮、输入框还是旧牌子色
  const antdConfig = useMemo(() => {
    const primary = resolveAccent(themeId, accent);
    const spec = findTheme(themeId);
    return {
      algorithm: theme.darkAlgorithm,
      token: {
        colorPrimary: primary,
        colorBgBase: spec.base,
        colorBgContainer: 'rgba(255, 255, 255, 0.05)',
        colorBgElevated: spec.panel,
        colorBorder: 'rgba(255, 255, 255, 0.10)',
        colorBorderSecondary: 'rgba(255, 255, 255, 0.07)',
        // 主按钮上的字色跟着强调色明暗走，浅绿/砂色底上用白字会糊
        colorTextLightSolid: onAccentText(primary),
        borderRadius: 10,
        fontFamily: "'PingFang SC', 'Microsoft YaHei', 'Noto Sans SC', sans-serif",
      },
    };
  }, [themeId, accent]);

  return (
    <ConfigProvider locale={zhCN} theme={antdConfig}>
      <div className={`app-shell${hasBg ? ' has-skin' : ''}`}>
        <BackgroundLayer />
        <TitleBar />
        <div className="app-body">
          <Sidebar />
          <main className="app-content">
            <div className="app-content-scroll">
              <Routes>
                {/* 根路径没有对应菜单项，直接落到壁纸库，避免侧边栏无高亮 */}
                <Route path="/" element={<Navigate to="/gallery" replace />} />
                <Route path="/gallery" element={<Gallery />} />
                <Route path="/generate" element={<Generate />} />
                <Route path="/favorites" element={<Favorites />} />
                <Route path="/history" element={<History />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/detail/:id" element={<Detail />} />
              </Routes>
            </div>
          </main>
        </div>
        <CloseDialog open={showCloseDialog} onResponse={handleCloseResponse} />
      </div>
    </ConfigProvider>
  );
}


