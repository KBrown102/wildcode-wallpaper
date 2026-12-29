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
  CloudDownloadOutlined,
  ReloadOutlined,
} from '@ant-design/icons';
import type { AppSettings } from '../../main/services/settings-service';
import type { Wallpaper } from '../../shared/types';
import type { UpdateState } from '../api';
import { THEMES, useTheme, resolveAccent, getThemeBackdrop } from '../theme';
import { useSkin } from '../skin';

/** 字节数转人话 */
function formatSize(bytes?: number): string {
  if (!bytes || bytes <= 0) return '';
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / 1073741824).toFixed(1)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / 1048576).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** 检查时间转相对说法 */
function formatCheckedAt(iso?: string): string {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  if (!Number.isFinite(diff) || diff < 0) return '';
  const min = Math.floor(diff / 60000);
  if (min < 1) return '刚刚检查';
  if (min < 60) return `${min} 分钟前检查`;
  const hour = Math.floor(min / 60);
  if (hour < 24) return `${hour} 小时前检查`;
  return `${Math.floor(hour / 24)} 天前检查`;
}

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

  // 自动更新
  const [upd, setUpd] = useState<UpdateState | null>(null);

  useEffect(() => {
    let alive = true;
    window.api.update.getState().then((s) => {
      if (alive) setUpd(s);
    });
    const off = window.api.update.onState((s) => {
      if (alive) setUpd(s);
    });
    return () => {
      alive = false;
      off?.();
    };
  }, []);

  const handleCheck = async () => {
    const next = await window.api.update.check();
    setUpd(next);
    if (next.stage === 'up-to-date') message.success('已经是最新版本');
    if (next.stage === 'error') message.error(next.message || '检查失败');
  };

  const handleDownload = async () => {
    const next = await window.api.update.download();
    setUpd(next);
  };

  const handleInstall = async () => {
    await window.api.update.install();
  };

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

  // 托盘菜单也能切开机自启 / 关窗收托盘，这里保持设置页勾选同步
  useEffect(() => {
    const off = window.api.settings.onChanged?.((key, value) => {
      if (key === 'autoStart' || key === 'closeBehavior') {
        form.setFieldsValue({ [key]: value });
      }
    });
    return () => off?.();
  }, [form]);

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
          const res = await window.api.settings.setDataDir(value as string);
          if (!res.success) {
            // 放在安装目录里会在覆盖安装时被清空，主进程拒绝后这里必须给用户看到原因
            message.error(res.error || '数据目录不可用');
            setSaving(false);
            return;
          }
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
    <div style={{ maxWidth: 1040 }}>
      <h2 className="drag-handle" style={{ color: C.text, fontSize: 15, fontWeight: 700, margin: '0 0 20px' }}>
        设置
      </h2>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.15fr) minmax(0, 0.85fr)',
          gap: 16,
          alignItems: 'start',
        }}
      >
      {/* 外观 */}
      <Card
        size="small"
        style={{ background: C.card, borderColor: C.border, gridColumn: '1 / -1' }}
        styles={{ body: { padding: '20px 24px' } }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <BgColorsOutlined style={{ color: C.brand, fontSize: 17 }} />
          <span style={{ color: C.text, fontSize: 15, fontWeight: 500 }}>外观</span>
        </div>
        <div style={{ color: C.text3, fontSize: 12, marginBottom: 16 }}>
          每套主题包含一套配色和一张自带背景素材，选中后同时生效；版式不变，改完立即生效。
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: 8 }}>
          {THEMES.map((t) => {
            const on = t.id === themeId;
            const shownAccent = on && accent ? accent : t.accent;
            const backdrop = getThemeBackdrop(t.id);
            return (
              <button
                key={t.id}
                onClick={() => handleTheme(t.id)}
                title={t.label}
                style={{
                  position: 'relative',
                  padding: 0,
                  aspectRatio: '4 / 3',
                  borderRadius: 10,
                  overflow: 'hidden',
                  cursor: 'pointer',
                  background: backdrop
                    ? `url("${backdrop}") center/cover no-repeat`
                    : t.base,
                  border: `1px solid ${on ? shownAccent : 'var(--color-border-light)'}`,
                  boxShadow: on ? `0 0 0 2px color-mix(in srgb, ${shownAccent} 34%, transparent)` : 'none',
                  boxSizing: 'border-box',
                  transition: 'border-color 160ms, box-shadow 160ms',
                }}
              >
                {on && (
                  <span
                    style={{
                      position: 'absolute',
                      top: 6,
                      right: 6,
                      width: 14,
                      height: 14,
                      borderRadius: '50%',
                      background: shownAccent,
                      boxShadow: '0 0 0 3px rgba(0,0,0,0.35)',
                      zIndex: 2,
                    }}
                  />
                )}
                <span
                  style={{
                    position: 'absolute',
                    left: 0,
                    right: 0,
                    bottom: 0,
                    padding: '14px 6px 5px',
                    background: 'linear-gradient(transparent, rgba(0,0,0,0.78))',
                    fontSize: 10.5,
                    lineHeight: 1.3,
                    color: 'var(--color-text-primary)',
                    textAlign: 'left',
                  }}
                >
                  {t.label}
                </span>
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
        style={{ background: C.card, borderColor: C.border }}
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
        style={{ background: C.card, borderColor: C.border }}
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
            tooltip="留空则使用默认路径。修改后需重启应用生效。不要选程序安装目录——覆盖安装会清空该目录，壁纸和生成记录会一起丢。"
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

      {/* 软件更新 */}
      <Card
        id="updates"
        size="small"
        style={{ background: C.card, borderColor: C.border, gridColumn: '1 / -1' }}
        styles={{ body: { padding: '20px 24px' } }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
          <CloudDownloadOutlined style={{ color: C.brand, fontSize: 17 }} />
          <span style={{ color: C.text, fontSize: 15, fontWeight: 500 }}>软件更新</span>
        </div>
        <div style={{ color: C.text3, fontSize: 12, marginBottom: 14 }}>
          每天自动查一次，有新版本会提示。下载完自己决定什么时候重启换版本。
        </div>

        <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ color: C.text, fontSize: 13 }}>当前版本 v{upd?.current || __APP_VERSION__}</span>
          {upd?.checkedAt && (
            <span style={{ color: C.text3, fontSize: 11.5 }}>{formatCheckedAt(upd.checkedAt)}</span>
          )}
        </div>

        {/* 有新版 */}
        {upd?.stage === 'available' && (
          <div
            style={{
              marginTop: 12,
              padding: '10px 12px',
              borderRadius: 8,
              background: 'var(--brand-a20)',
              border: '1px solid var(--color-border)',
            }}
          >
            <div style={{ color: C.brandLight, fontSize: 13, fontWeight: 500 }}>
              发现新版本 v{upd.latest}
            </div>
            {upd.notes ? (
              <div
                style={{
                  color: C.text2,
                  fontSize: 12,
                  marginTop: 6,
                  maxHeight: 96,
                  overflowY: 'auto',
                  whiteSpace: 'pre-wrap',
                  lineHeight: 1.55,
                }}
              >
                {upd.notes}
              </div>
            ) : (
              <div style={{ color: C.text3, fontSize: 12, marginTop: 4 }}>这个版本没写更新说明</div>
            )}
          </div>
        )}

        {/* 下载中 */}
        {upd?.stage === 'downloading' && (
          <div style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: C.text2 }}>
              <span>正在下载 v{upd.latest}…</span>
              <span>
                {upd.percent ?? 0}%{upd.bytesPerSecond ? ` · ${formatSize(upd.bytesPerSecond)}/s` : ''}
              </span>
            </div>
            <div
              style={{
                height: 4,
                marginTop: 6,
                borderRadius: 2,
                background: 'var(--surface-08)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${upd.percent ?? 0}%`,
                  height: '100%',
                  background: 'var(--color-brand)',
                  transition: 'width 200ms linear',
                }}
              />
            </div>
            {upd.total ? (
              <div style={{ marginTop: 5, fontSize: 11, color: C.text3 }}>
                {formatSize(upd.transferred)} / {formatSize(upd.total)}
              </div>
            ) : null}
          </div>
        )}

        {upd?.stage === 'downloaded' && (
          <div style={{ marginTop: 12, fontSize: 12.5, color: C.brandLight }}>
            v{upd.latest} 已经下载完了，重启后生效。
          </div>
        )}

        {upd?.stage === 'up-to-date' && (
          <div style={{ marginTop: 12, fontSize: 12.5, color: C.text2 }}>已经是最新版本。</div>
        )}

        {upd?.stage === 'error' && (
          <div style={{ marginTop: 12, fontSize: 12.5, color: '#D97A6C' }}>{upd.message}</div>
        )}

        {upd?.stage === 'unsupported' && (
          <div style={{ marginTop: 12, fontSize: 12, color: C.text3 }}>{upd.message}</div>
        )}

        <div style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          {/* 有新版时只留「下载」，避免误点重复检查 */}
          {upd?.stage !== 'available' && upd?.stage !== 'downloading' && upd?.stage !== 'downloaded' && (
            <Button
              size="small"
              icon={<ReloadOutlined />}
              onClick={handleCheck}
              loading={upd?.stage === 'checking'}
              disabled={upd?.stage === 'unsupported'}
              style={{ background: 'var(--surface-04)', color: C.text2, borderColor: C.border }}
            >
              {upd?.stage === 'checking' ? '检查中' : '检查更新'}
            </Button>
          )}

          {upd?.stage === 'available' && (
            <Button
              size="small"
              type="primary"
              icon={<CloudDownloadOutlined />}
              onClick={handleDownload}
              style={{ background: C.brand, borderColor: C.brand }}
            >
              下载 v{upd.latest}
            </Button>
          )}

          {upd?.stage === 'downloaded' && (
            <Button
              size="small"
              type="primary"
              onClick={handleInstall}
              style={{ background: C.brand, borderColor: C.brand }}
            >
              重启并安装
            </Button>
          )}

          <Button
            size="small"
            onClick={() => window.open('https://wallpaper.wildcode.cn', '_blank', 'noopener')}
            style={{ background: 'transparent', color: C.text2, borderColor: C.border }}
          >
            官网
          </Button>

          <Button
            size="small"
            onClick={() => window.api.update.openRelease()}
            style={
              upd?.stage === 'available' || upd?.stage === 'downloaded'
                ? { background: 'transparent', color: C.text3, borderColor: C.border, borderStyle: 'dashed' }
                : { background: 'transparent', color: C.text3, border: 'none', paddingLeft: 2 }
            }
          >
            打开发布页
          </Button>
        </div>
      </Card>

      {/* WildCode 桌面系列 */}
      <Card
        size="small"
        style={{ background: C.card, borderColor: C.border, gridColumn: '1 / -1' }}
        styles={{ body: { padding: '20px 24px' } }}
      >
        <div style={{ color: C.text, fontSize: 15, fontWeight: 500, marginBottom: 4 }}>
          WildCode 桌面系列
        </div>
        <div style={{ color: C.text3, fontSize: 12, marginBottom: 12 }}>
          桌面壁纸 · 工具箱 · 桌面整理 · 获客雷达，各有独立官网与安装包，都收在 wildcode.cn。
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
          {[
            ['桌面壁纸', 'https://wallpaper.wildcode.cn'],
            ['工具箱', 'https://toolbox.wildcode.cn'],
            ['桌面整理', 'https://organizer.wildcode.cn'],
            ['获客雷达', 'https://leadradar.wildcode.cn'],
            ['WildCode 主页', 'https://wildcode.cn'],
            ['GitHub 仓库', 'https://github.com/KBrown102/wildcode-wallpaper'],
          ].map(([label, url]) => (
            <Button
              key={url}
              size="small"
              onClick={() => window.open(url, '_blank', 'noopener')}
              style={{ background: 'var(--surface-04)', color: C.text2, borderColor: C.border }}
            >
              {label}
            </Button>
          ))}
          <span style={{ color: C.text3, fontSize: 11.5, marginLeft: 4 }}>反馈邮箱 835311973@qq.com</span>
        </div>
      </Card>
      </div>

      <Divider style={{ borderColor: C.border, margin: '20px 0 16px' }} />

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



