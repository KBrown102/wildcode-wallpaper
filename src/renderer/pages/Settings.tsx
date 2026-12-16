import React, { useEffect, useState } from 'react';
import { Form, Input, Select, Switch, Card, Divider, message, Button } from 'antd';
import {
  GlobalOutlined,
  FolderOutlined,
  BgColorsOutlined,
  CheckOutlined,
  PictureOutlined,
  CodeOutlined,
  SoundOutlined,
  AudioMutedOutlined,
} from '@ant-design/icons';
import type { AppSettings } from '../../main/services/settings-service';
import type { Wallpaper } from '../../shared/types';
import { THEMES, useTheme, resolveAccent } from '../theme';
import { useSkin } from '../skin';

const C = {
  text: 'var(--color-text-primary)',
  text2: 'var(--color-text-secondary)',
  text3: 'var(--color-text-tertiary)',
  card: 'var(--surface-06)',
  border: 'var(--surface-08)',
  brand: 'var(--color-brand)',
  brandLight: 'var(--color-brand-light)',
};

const Settings: React.FC = () => {
  const [form] = Form.useForm();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [currentDataDir, setCurrentDataDir] = useState('');
  const { themeId, accent, setTheme } = useTheme();

  // 背景皮肤
  const skin = useSkin();
  const [skinList, setSkinList] = useState<Wallpaper[]>([]);
  const [skinThumbs, setSkinThumbs] = useState<Record<string, string>>({});

  useEffect(() => {
    (async () => {
      try {
        const list = await window.api.library.list({});
        setSkinList(list);
        const urls: Record<string, string> = {};
        for (const wp of list) {
          if (!wp.thumbnailPath) continue;
          try {
            const url = await window.api.system.getFileAsDataURL(wp.thumbnailPath);
            if (url) urls[wp.id] = url;
          } catch {
            /* 单张缩略图读不到就留空 */
          }
        }
        setSkinThumbs(urls);
      } catch (err) {
        console.error('Failed to load skins:', err);
      }
    })();
  }, []);

  const skinActive = !!skin.skinId && !!skin.media;

  /** 换主题：清掉自定义强调色，回到该主题的预设色 */
  const handleTheme = async (id: string) => {
    setTheme(id, '');
    await window.api.settings.set('theme', id);
    await window.api.settings.set('accent', '');
  };

  /** 自定强调色，即时落盘 */
  const handleAccent = async (color: string) => {
    setTheme(themeId, color);
    await window.api.settings.set('accent', color);
  };

  /** 强调色回到当前主题预设 */
  const handleAccentReset = async () => {
    setTheme(themeId, '');
    await window.api.settings.set('accent', '');
  };

  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const settings = await window.api.settings.getAll();
      form.setFieldsValue(settings);
      const dataDir = await window.api.settings.getDataDir();
      setCurrentDataDir(dataDir);
    } catch (err) {
      console.error('Failed to load settings:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    try {
      const values = await form.validateFields();
      setSaving(true);
      let needRestart = false;
      for (const [key, value] of Object.entries(values)) {
        if (key === 'dataDir') {
          await window.api.settings.setDataDir(value as string);
          needRestart = true;
        } else {
          await window.api.settings.set(key, value);
        }
      }
      message.success(needRestart ? '设置已保存，修改数据存储位置需重启应用生效' : '设置已保存');
    } catch (err) {
      message.error('保存失败');
    } finally {
      setSaving(false);
    }
  };

  const dataDir = Form.useWatch('dataDir', form);

  /** 选择数据存储目录 */
  const handleSelectDataDir = async () => {
    const dir = await window.api.system.selectDirectory();
    if (dir) {
      form.setFieldsValue({ dataDir: dir });
    }
  };

  /** 重置为默认目录 */
  const handleResetDataDir = () => {
    form.setFieldsValue({ dataDir: '' });
    message.info('已重置为默认路径，保存后重启生效');
  };

  return (
    <div style={{ padding: '24px 32px', maxWidth: 640 }}>
      <h2 style={{ color: C.text, fontSize: 22, fontWeight: 600, margin: '0 0 24px' }}>
        设置
      </h2>

      {/* 外观 */}
      <Card
        size="small"
        style={{ background: C.card, borderColor: C.border, marginBottom: 24 }}
        styles={{ body: { padding: '20px 24px' } }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <BgColorsOutlined style={{ color: C.brand, fontSize: 17 }} />
          <span style={{ color: C.text, fontSize: 15, fontWeight: 500 }}>外观</span>
        </div>
        <div style={{ color: C.text3, fontSize: 12, marginBottom: 16 }}>
          换主题只动底色和强调色，版式不变。改完立即生效，不用重启。
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {THEMES.map((t) => {
            const on = t.id === themeId;
            const shownAccent = on && accent ? accent : t.accent;
            return (
              <button
                key={t.id}
                onClick={() => handleTheme(t.id)}
                title={t.label}
                style={{
                  width: 96,
                  padding: 6,
                  borderRadius: 10,
                  cursor: 'pointer',
                  background: on ? 'var(--surface-08)' : 'transparent',
                  border: `1px solid ${on ? shownAccent : 'var(--color-border-light)'}`,
                  textAlign: 'left',
                  transition: 'border-color 160ms, background 160ms',
                }}
              >
                <div
                  style={{
                    height: 40,
                    borderRadius: 6,
                    background: t.base,
                    border: '1px solid rgba(255,255,255,0.07)',
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  <span style={{ position: 'absolute', left: 8, top: 9, width: 20, height: 3, borderRadius: 2, background: shownAccent }} />
                  <span style={{ position: 'absolute', left: 8, top: 17, width: 32, height: 3, borderRadius: 2, background: 'rgba(255,255,255,0.22)' }} />
                  <span style={{ position: 'absolute', right: 8, bottom: 8, width: 9, height: 9, borderRadius: '50%', background: shownAccent }} />
                </div>
                <div style={{ marginTop: 6, fontSize: 12, display: 'flex', alignItems: 'center', justifyContent: 'space-between', color: on ? 'var(--color-text-primary)' : 'var(--color-text-secondary)' }}>
                  <span>{t.label}</span>
                  {on && <CheckOutlined style={{ fontSize: 10, color: shownAccent }} />}
                </div>
              </button>
            );
          })}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 16 }}>
          <span style={{ fontSize: 12, color: C.text2, minWidth: 48 }}>强调色</span>
          <input
            type="color"
            value={resolveAccent(themeId, accent)}
            onChange={(e) => handleAccent(e.target.value)}
            style={{
              width: 40,
              height: 28,
              padding: 0,
              border: '1px solid var(--color-border)',
              borderRadius: 6,
              background: 'none',
              cursor: 'pointer',
            }}
          />
          {accent ? (
            <Button size="small" onClick={handleAccentReset} style={{ background: 'var(--surface-04)', color: C.text2, borderColor: C.border, fontSize: 12 }}>
              跟随主题
            </Button>
          ) : (
            <span style={{ fontSize: 11.5, color: C.text3 }}>当前跟随主题预设，点色块可自定</span>
          )}
        </div>
      </Card>

      {/* 背景皮肤 */}
      <Card
        size="small"
        style={{ background: C.card, borderColor: C.border, marginBottom: 24 }}
        styles={{ body: { padding: '20px 24px' } }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <PictureOutlined style={{ color: C.brand, fontSize: 17 }} />
          <span style={{ color: C.text, fontSize: 15, fontWeight: 500 }}>背景皮肤</span>
        </div>
        <div style={{ color: C.text3, fontSize: 12, marginBottom: 16 }}>
          把壁纸铺在软件窗口背面，面板自动变半透明。和设置桌面壁纸互不影响，可以各用各的。
        </div>

        {/* 选择：横向缩略图条 */}
        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 6 }}>
          <button
            onClick={() => skin.pick('')}
            title="不使用皮肤"
            style={{
              flex: 'none',
              width: 84,
              height: 54,
              borderRadius: 8,
              cursor: 'pointer',
              background: 'transparent',
              border: `1px dashed ${!skin.skinId ? C.brand : 'var(--color-border)'}`,
              color: !skin.skinId ? C.brandLight : C.text3,
              fontSize: 11.5,
            }}
          >
            无
          </button>
          {skinList.map((wp) => {
            const on = wp.id === skin.skinId;
            return (
              <button
                key={wp.id}
                onClick={() => skin.pick(wp.id)}
                title={wp.name}
                style={{
                  flex: 'none',
                  position: 'relative',
                  width: 84,
                  height: 54,
                  padding: 0,
                  borderRadius: 8,
                  overflow: 'hidden',
                  cursor: 'pointer',
                  background: 'var(--surface-04)',
                  border: `${on ? 2 : 1}px solid ${on ? C.brand : 'var(--color-border-light)'}`,
                  boxSizing: 'border-box',
                }}
              >
                {skinThumbs[wp.id] ? (
                  <img
                    src={skinThumbs[wp.id]}
                    alt={wp.name}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                      opacity: on ? 1 : 0.82,
                    }}
                  />
                ) : (
                  <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%' }}>
                    <CodeOutlined style={{ fontSize: 14, color: C.text3 }} />
                  </span>
                )}
                {on && (
                  <span
                    style={{
                      position: 'absolute',
                      right: 4,
                      top: 4,
                      width: 16,
                      height: 16,
                      borderRadius: '50%',
                      background: C.brand,
                      color: 'var(--color-on-brand)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <CheckOutlined style={{ fontSize: 9 }} />
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {skinList.length === 0 && (
          <div style={{ marginTop: 8, fontSize: 12, color: C.text3 }}>
            壁纸库还是空的，先去「壁纸库」导入或生成一张。
          </div>
        )}

        {skinActive && (
          <>
            {/* 适配方式 */}
            {skin.media !== 'html' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 16 }}>
                <span style={{ fontSize: 12, color: C.text2, minWidth: 48 }}>适配</span>
                <div style={{ display: 'flex', gap: 2, padding: 2, borderRadius: 8, background: 'var(--surface-04)' }}>
                  {([
                    { v: 'cover', label: '填满' },
                    { v: 'contain', label: '完整' },
                    { v: 'tile', label: '平铺' },
                    { v: 'center', label: '居中' },
                  ] as const).map((o) => {
                    const on = skin.fit === o.v;
                    return (
                      <button
                        key={o.v}
                        onClick={() => skin.setFit(o.v)}
                        style={{
                          padding: '4px 12px',
                          borderRadius: 6,
                          border: 'none',
                          cursor: 'pointer',
                          fontSize: 12,
                          background: on ? 'var(--surface-08)' : 'transparent',
                          color: on ? C.text : C.text2,
                          transition: 'background 160ms, color 160ms',
                        }}
                      >
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* 暗化 */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12 }}>
              <span style={{ fontSize: 12, color: C.text2, minWidth: 48 }}>暗化</span>
              <input
                type="range"
                min={0}
                max={80}
                step={2}
                value={skin.dim}
                onChange={(e) => skin.setDim(Number(e.target.value))}
                style={{ flex: 1, maxWidth: 240, accentColor: 'var(--color-brand)' }}
              />
              <span style={{ fontSize: 11.5, color: C.text3, width: 34, fontVariantNumeric: 'tabular-nums' }}>
                {skin.dim}%
              </span>
            </div>

            {/* 视频：这里只放长期生效的偏好，暂停这类临时操作走右下角控制条 */}
            {skin.media === 'video' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 12, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: C.text2, minWidth: 48 }}>声音</span>
                <button
                  onClick={() => skin.setVideo({ muted: !skin.muted })}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    padding: '4px 10px',
                    borderRadius: 6,
                    border: `1px solid ${C.border}`,
                    background: 'var(--surface-04)',
                    color: skin.muted ? C.text3 : C.text2,
                    fontSize: 12,
                    cursor: 'pointer',
                  }}
                >
                  {skin.muted ? <AudioMutedOutlined /> : <SoundOutlined />}
                  {skin.muted ? '静音播放' : '带声音播放'}
                </button>
                {!skin.muted && (
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={skin.volume}
                    onChange={(e) => skin.setVideo({ volume: Number(e.target.value) })}
                    style={{ width: 96, accentColor: 'var(--color-brand)' }}
                  />
                )}
                <span style={{ fontSize: 11.5, color: C.text3 }}>视频皮肤的暂停、音量可以随时在右下角调</span>
              </div>
            )}

            <div style={{ marginTop: 12, fontSize: 11.5, color: C.text3 }}>
              当前：{skin.name || '已选皮肤'}
              {skin.media === 'html' && ' · HTML 皮肤里的鼠标交互会被拦截，只用来做背景'}
            </div>
          </>
        )}
      </Card>

      {/* 应用设置 */}
      <Card
        size="small"
        style={{ background: C.card, borderColor: C.border, marginBottom: 24 }}
        styles={{ body: { padding: '20px 24px' } }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <GlobalOutlined style={{ color: C.brand, fontSize: 18 }} />
          <span style={{ color: C.text, fontSize: 15, fontWeight: 500 }}>应用设置</span>
        </div>
        <div style={{ color: C.text3, fontSize: 12, marginBottom: 16 }}>
          语言、启动、数据存储等应用偏好。AI 接口配置已移至「AI 生成」页面。
        </div>

        <Form form={form} layout="vertical" style={{ maxWidth: 480 }}>
          <Form.Item label="语言" name="language">
            <Select
              options={[
                { value: 'zh', label: '简体中文' },
                { value: 'en', label: 'English' },
              ]}
              style={{ background: 'var(--surface-04)', color: C.text }}
            />
          </Form.Item>

          <Form.Item label="开机自启" name="autoStart" valuePropName="checked">
            <Switch />
          </Form.Item>

          <Form.Item
            label="关闭窗口行为"
            name="closeBehavior"
            tooltip="点击关闭按钮时的行为"
          >
            <Select
              options={[
                { value: 'ask', label: '每次询问' },
                { value: 'tray', label: '最小化到托盘' },
                { value: 'quit', label: '退出程序' },
              ]}
              style={{ background: 'var(--surface-04)', color: C.text }}
            />
          </Form.Item>

          <Form.Item
            label="数据存储位置"
            name="dataDir"
            tooltip="留空则使用默认路径。修改后需重启应用生效。"
          >
            <div style={{ display: 'flex', gap: 8 }}>
              <Input
                readOnly
                value={dataDir || currentDataDir}
                style={{
                  flex: 1, background: 'var(--surface-04)',
                  color: C.text, fontSize: 12,
                }}
              />
              <Button
                onClick={handleSelectDataDir}
                icon={<FolderOutlined />}
                size="small"
                style={{ background: 'var(--brand-a20)', color: C.brandLight, borderColor: C.border }}
              >浏览</Button>
              {dataDir && (
                <Button
                  onClick={handleResetDataDir}
                  size="small"
                  style={{ background: 'var(--surface-04)', color: C.text2, borderColor: C.border }}
                >重置</Button>
              )}
            </div>
          </Form.Item>
        </Form>
      </Card>

      <Divider style={{ borderColor: C.border, margin: '0 0 16px' }} />

      <div style={{ display: 'flex', gap: 12, justifyContent: 'flex-end' }}>
        <Button
          onClick={handleSave}
          type="primary"
          loading={saving}
          style={{ background: C.brand, borderColor: C.brand }}
        >
          保存设置
        </Button>
      </div>
    </div>
  );
};

export default Settings;
