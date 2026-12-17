/**
 * AgentBell — DSH Client half.
 *
 * Adds one quiet entry to `conversation.session.header.utilities`. Clicking
 * "手机连接" opens the pairing dialog: a QR code, a link fallback, and the
 * list of bound phones. Everything is served by the Host half on the same
 * origin (`/agentbell/api/*`); the client never reads DSH session content.
 */
window.__ModuleLoader__.load({
  id: '@agentbell/dsh-bundle',
  factory(require) {
    const React = require('react');
    const h = React.createElement;
    let ReactDOM = null;
    try {
      ReactDOM = require('react-dom');
    } catch {
      ReactDOM = null;
    }

    const API = '/agentbell/api';

    const CSS = `
.abx-header-btn{display:inline-flex;align-items:center;gap:5px;height:30px;padding:0 9px;border-radius:8px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary,#5c6470);font:inherit;font-size:12px;line-height:1;cursor:pointer;white-space:nowrap}
.abx-header-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));color:var(--dsw-alias-label-primary,#111)}
.abx-header-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2563eb);outline-offset:2px}
.abx-overlay{position:fixed;inset:0;z-index:10000;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:20px;background:var(--dsw-alias-bg-mask-1,rgba(0,0,0,.45))}
.abx-dialog{display:flex;flex-direction:column;box-sizing:border-box;width:min(560px,100%);max-height:min(88vh,760px);overflow:hidden;border:1px solid var(--dsw-alias-border-l2,#d8dde5);border-radius:14px;background:var(--dsw-alias-bg-layer-1,#fff);color:var(--dsw-alias-label-primary,#161a20);box-shadow:0 24px 64px rgba(0,0,0,.3);font-family:var(--dsw-font-sans,-apple-system,BlinkMacSystemFont,"Segoe UI","PingFang SC","Microsoft YaHei",sans-serif);outline:none}
.abx-head{display:flex;flex:0 0 auto;align-items:flex-start;justify-content:space-between;gap:12px;padding:16px 18px 14px;border-bottom:1px solid var(--dsw-alias-border-l3,#e7eaf0)}
.abx-title-wrap{display:flex;align-items:center;gap:11px;min-width:0}
.abx-mark{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:34px;height:34px;border-radius:9px;background:color-mix(in srgb,var(--dsw-alias-brand-primary,#2563eb) 12%,transparent);color:var(--dsw-alias-brand-primary,#2563eb)}
.abx-title{margin:0;font-size:15px;font-weight:600;line-height:1.3}
.abx-sub{margin:3px 0 0;color:var(--dsw-alias-label-secondary,#626b79);font-size:12px;line-height:1.45}
.abx-close{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:30px;height:30px;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-secondary,#626b79);font:inherit;font-size:20px;line-height:1;cursor:pointer}
.abx-close:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1));color:var(--dsw-alias-label-primary,#161a20)}
.abx-close:focus-visible,.abx-btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#2563eb);outline-offset:2px}
.abx-body{flex:1;min-height:0;box-sizing:border-box;padding:16px 18px 18px;overflow-y:auto;overscroll-behavior:contain}
.abx-banner{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;padding:9px 11px;border-radius:9px;font-size:12px;line-height:1.5}
.abx-banner.is-error{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#d33) 11%,transparent);color:var(--dsw-alias-state-error-primary,#c53030)}
.abx-banner.is-info{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#b7791f) 12%,transparent);color:var(--dsw-alias-state-warn-primary,#9a6700)}
.abx-section+.abx-section{margin-top:18px;padding-top:16px;border-top:1px solid var(--dsw-alias-border-l3,#e7eaf0)}
.abx-sec-head{display:flex;align-items:baseline;justify-content:space-between;gap:12px;margin-bottom:11px}
.abx-sec-head h3{margin:0;font-size:13px;font-weight:600;line-height:1.4}
.abx-sec-hint{color:var(--dsw-alias-label-secondary,#626b79);font-size:12px;font-variant-numeric:tabular-nums;white-space:nowrap}
.abx-pair-grid{display:grid;grid-template-columns:196px minmax(0,1fr);gap:16px;align-items:start}
.abx-qr-wrap{display:flex;align-items:center;justify-content:center;width:196px;height:196px;box-sizing:border-box;padding:9px;border:1px solid var(--dsw-alias-border-l3,#e2e6ed);border-radius:11px;background:#fff}
.abx-qr-wrap img{display:block;width:100%;height:100%;object-fit:contain;image-rendering:pixelated}
.abx-qr-expired{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;width:100%;height:100%;padding:10px;box-sizing:border-box;color:#3b4252;font-size:12px;line-height:1.5;text-align:center}
.abx-pair-info{min-width:0;padding-top:1px}
.abx-kv{display:flex;align-items:baseline;justify-content:space-between;gap:14px;padding:6px 0;border-bottom:1px solid var(--dsw-alias-border-l3,#edf0f4);font-size:12px;line-height:1.5}
.abx-kv:first-child{padding-top:0}
.abx-kv>span{flex:0 0 auto;color:var(--dsw-alias-label-secondary,#626b79)}
.abx-kv>strong{min-width:0;font-weight:500;overflow-wrap:anywhere;text-align:right}
.abx-mono{font-family:var(--dsw-font-mono,ui-monospace,SFMono-Regular,Menlo,Consolas,monospace);font-size:11px}
.abx-note{margin:11px 0 0;color:var(--dsw-alias-label-secondary,#626b79);font-size:12px;line-height:1.6}
.abx-actions{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}
.abx-btn{display:inline-flex;align-items:center;justify-content:center;box-sizing:border-box;min-height:34px;padding:0 13px;border:1px solid var(--dsw-alias-border-l2,#cfd6e0);border-radius:8px;background:transparent;color:var(--dsw-alias-label-primary,#161a20);font:inherit;font-size:12.5px;font-weight:500;line-height:1;white-space:nowrap;cursor:pointer}
.abx-btn:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(127,127,127,.1))}
.abx-btn:disabled{opacity:.5;cursor:default}
.abx-btn-primary{border-color:transparent;background:var(--dsw-alias-brand-primary,#2563eb);color:#fff}
.abx-btn-primary:hover{background:var(--dsw-alias-brand-primary,#2563eb);filter:brightness(1.07)}
.abx-btn-danger{color:var(--dsw-alias-state-error-primary,#c53030);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#c53030) 36%,transparent)}
.abx-btn-danger:hover{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#c53030) 10%,transparent)}
.abx-empty{padding:22px 0 6px;text-align:center}
.abx-empty p{margin:0 0 12px;color:var(--dsw-alias-label-secondary,#626b79);font-size:13px;line-height:1.6}
.abx-empty-line{margin:0;color:var(--dsw-alias-label-secondary,#626b79);font-size:12.5px;line-height:1.6}
.abx-devices{display:flex;flex-direction:column}
.abx-device{display:flex;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid var(--dsw-alias-border-l3,#edf0f4)}
.abx-device:last-child{border-bottom:0;padding-bottom:2px}
.abx-dot{flex:0 0 auto;width:7px;height:7px;border-radius:50%;background:var(--dsw-alias-state-idle-primary,#a0a8b5)}
.abx-dot.is-online{background:var(--dsw-alias-state-success-primary,#2f9e63);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-state-success-primary,#2f9e63) 16%,transparent)}
.abx-device-main{flex:1;min-width:0}
.abx-device-name{overflow:hidden;font-size:13px;font-weight:500;line-height:1.4;text-overflow:ellipsis;white-space:nowrap}
.abx-device-meta{margin-top:2px;color:var(--dsw-alias-label-secondary,#626b79);font-size:11.5px;line-height:1.45}
.abx-device .abx-btn{flex:0 0 auto;min-height:30px;padding:0 10px;font-size:12px}
.abx-foot{margin:16px 0 0;color:var(--dsw-alias-label-tertiary,#7d8795);font-size:11.5px;line-height:1.55}
.abx-spin{display:inline-block;width:12px;height:12px;margin-right:6px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:abx-spin .8s linear infinite}
@keyframes abx-spin{to{transform:rotate(360deg)}}
@media (max-width:560px){.abx-pair-grid{grid-template-columns:1fr}.abx-qr-wrap{margin:0 auto}.abx-overlay{padding:12px}.abx-dialog{max-height:92vh}}
@media (prefers-reduced-motion:reduce){.abx-spin{animation-duration:1.8s}}
`;

    function BellIcon(props) {
      const size = (props && props.size) || 16;
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.7,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          'aria-hidden': 'true',
        },
        h('path', { d: 'M6 9a6 6 0 0 1 12 0c0 4.8 1.9 5.5 2 6.6H4c.1-1.1 2-1.8 2-6.6Z' }),
        h('path', { d: 'M10 19.2a2.2 2.2 0 0 0 4 0' }),
      );
    }

    function platformName(platform) {
      if (platform === 'ios') return 'iOS';
      if (platform === 'android') return 'Android';
      return platform || '手机';
    }

    function clockText(iso) {
      try {
        return new Date(iso).toLocaleTimeString('zh-CN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
      } catch {
        return iso;
      }
    }

    function shortFingerprint(fingerprint) {
      if (!fingerprint) return '未知';
      const clean = String(fingerprint).replace(/[^a-fA-F0-9]/g, '').toUpperCase();
      if (clean.length <= 16) return clean;
      return clean.slice(0, 8) + '…' + clean.slice(-8);
    }

    function timeAgo(iso) {
      if (!iso) return '';
      const diff = Date.now() - Date.parse(iso);
      if (!Number.isFinite(diff) || diff < 0) return '';
      const mins = Math.floor(diff / 60000);
      if (mins < 1) return '刚刚';
      if (mins < 60) return mins + ' 分钟前';
      const hours = Math.floor(mins / 60);
      if (hours < 24) return hours + ' 小时前';
      return Math.floor(hours / 24) + ' 天前';
    }

    function remainText(seconds) {
      const s = Math.max(0, Math.floor(seconds));
      return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
    }

    function InviteCard(props) {
      const data = props.data;
      const now = props.now;
      const busy = props.busy;
      const copied = props.copied;
      const onRefresh = props.onRefresh;
      const onCopy = props.onCopy;

      if (!data) {
        return h(
          'section',
          { className: 'abx-section' },
          h(
            'div',
            { className: 'abx-empty' },
            h('p', null, '还没拿到这台电脑的连接信息，稍等一下…'),
            h('button', { type: 'button', className: 'abx-btn', onClick: props.onRetry }, '重新读取'),
          ),
        );
      }

      if (data.ok === false) {
        return h(
          'section',
          { className: 'abx-section' },
          h(
            'div',
            { className: 'abx-empty' },
            h('p', null, data.message || '电脑端连接服务还没有就绪'),
            h(
              'p',
              { className: 'abx-note' },
              '打开 DSH 后会自动启动电脑端连接服务。稍等片刻再试一次。',
            ),
            h(
              'button',
              { type: 'button', className: 'abx-btn abx-btn-primary', onClick: props.onRetry },
              busy === 'retry' ? h('span', { className: 'abx-spin' }) : null,
              '重新读取',
            ),
          ),
        );
      }

      const invite = data.invite;
      if (!invite) {
        return h(
          'section',
          { className: 'abx-section' },
          h(
            'div',
            { className: 'abx-sec-head' },
            h('h3', null, '扫码绑定这台电脑'),
            h('span', { className: 'abx-sec-hint' }, '暂无二维码'),
          ),
          h(
            'div',
            { className: 'abx-empty' },
            h('p', null, data.invite_error ? '这次没有生成二维码：' + data.invite_error : '正在生成二维码…'),
            h(
              'button',
              {
                type: 'button',
                className: 'abx-btn abx-btn-primary',
                disabled: busy === 'refresh',
                onClick: onRefresh,
              },
              busy === 'refresh' ? h('span', { className: 'abx-spin' }) : null,
              busy === 'refresh' ? '正在生成…' : '生成二维码',
            ),
          ),
        );
      }

      const remaining = Math.max(0, Math.ceil((Date.parse(invite.expires_at) - now) / 1000));
      const expired = remaining <= 0;
      const address =
        (String(invite.lan_host).includes(':') ? '[' + invite.lan_host + ']' : invite.lan_host) +
        ':' +
        invite.lan_port;

      return h(
        'section',
        { className: 'abx-section' },
        h(
          'div',
          { className: 'abx-sec-head' },
          h('h3', null, '扫码绑定这台电脑'),
          h('span', { className: 'abx-sec-hint' }, expired ? '二维码已过期' : '有效期 ' + remainText(remaining)),
        ),
        h(
          'div',
          { className: 'abx-pair-grid' },
          h(
            'div',
            { className: 'abx-qr-wrap' },
            expired
              ? h(
                  'div',
                  { className: 'abx-qr-expired' },
                  h('strong', null, '二维码已过期'),
                  h('span', null, '换一张新的，再用手机扫'),
                )
              : h('img', { src: invite.qr_image, alt: '手机配对二维码', draggable: false }),
          ),
          h(
            'div',
            { className: 'abx-pair-info' },
            h(
              'div',
              { className: 'abx-kv' },
              h('span', null, '电脑'),
              h('strong', null, invite.host_name || data.host.name),
            ),
            h(
              'div',
              { className: 'abx-kv' },
              h('span', null, '地址'),
              h('strong', { className: 'abx-mono' }, address),
            ),
            h(
              'div',
              { className: 'abx-kv' },
              h('span', null, '证书指纹'),
              h('strong', { className: 'abx-mono' }, shortFingerprint(invite.fingerprint)),
            ),
            h('p', { className: 'abx-note' }, '手机和电脑连接同一个局域网。在 AgentBell 里点「扫码连接」，扫完核对电脑名称再确认。'),
          ),
        ),
        h(
          'div',
          { className: 'abx-actions' },
          h(
            'button',
            {
              type: 'button',
              className: 'abx-btn abx-btn-primary',
              disabled: busy === 'refresh',
              onClick: onRefresh,
            },
            busy === 'refresh' ? h('span', { className: 'abx-spin' }) : null,
            busy === 'refresh' ? '正在刷新…' : expired ? '刷新二维码' : '换一张二维码',
          ),
          h(
            'button',
            { type: 'button', className: 'abx-btn', onClick: onCopy },
            copied === 'ok' ? '已复制配对链接' : copied === 'fail' ? '复制失败，请重试' : '复制配对链接',
          ),
        ),
      );
    }

    function DeviceList(props) {
      const devices = (props.data && props.data.ok && props.data.devices) || [];
      const busy = props.busy;
      const confirmId = props.confirmId;
      return h(
        'section',
        { className: 'abx-section' },
        h(
          'div',
          { className: 'abx-sec-head' },
          h('h3', null, '已绑定的手机'),
          h('span', { className: 'abx-sec-hint' }, devices.length ? devices.length + ' 台' : ''),
        ),
        devices.length === 0
          ? h('p', { className: 'abx-empty-line' }, '还没有绑定的手机。用手机扫上面的二维码。')
          : h(
              'div',
              { className: 'abx-devices' },
              devices.map((device) =>
                h(
                  'div',
                  { className: 'abx-device', key: device.device_id },
                  h('span', {
                    className: 'abx-dot' + (device.online ? ' is-online' : ''),
                    'aria-hidden': 'true',
                  }),
                  h(
                    'div',
                    { className: 'abx-device-main' },
                    h('div', { className: 'abx-device-name' }, device.name),
                    h(
                      'div',
                      { className: 'abx-device-meta' },
                      [
                        platformName(device.platform),
                        device.online ? '在线' : '离线',
                        device.last_seen_at ? timeAgo(device.last_seen_at) : '',
                      ]
                        .filter(Boolean)
                        .join(' · '),
                    ),
                  ),
                  h(
                    'button',
                    {
                      type: 'button',
                      className: 'abx-btn abx-btn-danger',
                      disabled: busy === device.device_id,
                      onClick: () => props.onRevoke(device.device_id),
                    },
                    busy === device.device_id
                      ? '正在解除…'
                      : confirmId === device.device_id
                        ? '再点一次解除'
                        : '解除绑定',
                  ),
                ),
              ),
            ),
      );
    }

    function ConnectDialog(props) {
      const onClose = props.onClose;
      const [data, setData] = React.useState(null);
      const [error, setError] = React.useState(null);
      const [loading, setLoading] = React.useState(true);
      const [busy, setBusy] = React.useState(null);
      const [copied, setCopied] = React.useState(null);
      const [confirmId, setConfirmId] = React.useState(null);
      const [now, setNow] = React.useState(Date.now());
      const busyRef = React.useRef(false);
      const dialogRef = React.useRef(null);
      const copyTimer = React.useRef(null);

      const load = React.useCallback(async (showLoading) => {
        if (busyRef.current) return;
        if (showLoading) setLoading(true);
        try {
          const response = await fetch(API + '/overview', { cache: 'no-store' });
          if (!response.ok) throw new Error('HTTP ' + response.status);
          const payload = await response.json();
          setData(payload);
          setError(null);
        } catch (caught) {
          if (showLoading) setData(null);
          setError('暂时没有读到电脑端连接服务的信息');
        } finally {
          if (showLoading) setLoading(false);
        }
      }, []);

      React.useEffect(() => {
        void load(true);
        const poll = window.setInterval(() => void load(false), 3200);
        return () => window.clearInterval(poll);
      }, [load]);

      React.useEffect(() => {
        const tick = window.setInterval(() => setNow(Date.now()), 500);
        return () => window.clearInterval(tick);
      }, []);

      React.useEffect(() => {
        const previousOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKeyDown = (event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            onClose();
          }
        };
        document.addEventListener('keydown', onKeyDown, true);
        if (dialogRef.current && typeof dialogRef.current.focus === 'function') {
          dialogRef.current.focus();
        }
        return () => {
          document.body.style.overflow = previousOverflow;
          document.removeEventListener('keydown', onKeyDown, true);
          if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
        };
      }, [onClose]);

      const post = React.useCallback(async (path, body, key) => {
        busyRef.current = true;
        setBusy(key);
        try {
          const response = await fetch(API + path, {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(body || {}),
          });
          const payload = await response.json();
          if (!response.ok || !payload.ok) {
            throw new Error((payload && payload.message) || '操作没有完成');
          }
          setData(payload);
          setError(null);
          return true;
        } catch (caught) {
          setError((caught && caught.message) || '操作没有完成，请稍后重试');
          return false;
        } finally {
          busyRef.current = false;
          setBusy(null);
        }
      }, []);

      const onRefresh = React.useCallback(() => {
        void post('/refresh', {}, 'refresh');
      }, [post]);

      const onRetry = React.useCallback(() => {
        setError(null);
        void load(true);
      }, [load]);

      const onCopy = React.useCallback(() => {
        const invite = data && data.invite;
        if (!invite) return;
        const done = (value) => {
          setCopied(value);
          if (copyTimer.current !== null) window.clearTimeout(copyTimer.current);
          copyTimer.current = window.setTimeout(() => setCopied(null), 2200);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(invite.qr_payload).then(() => done('ok'), () => done('fail'));
          return;
        }
        done('fail');
      }, [data]);

      const onRevoke = React.useCallback(
        async (deviceId) => {
          if (confirmId !== deviceId) {
            setConfirmId(deviceId);
            return;
          }
          setConfirmId(null);
          await post('/revoke', { device_id: deviceId }, deviceId);
        },
        [confirmId, post],
      );

      const onBackdrop = (event) => {
        if (event.target === event.currentTarget) onClose();
      };

      const daemonDown = Boolean(data && data.ok === false);

      return h(
        'div',
        { className: 'abx-overlay', onMouseDown: onBackdrop },
        h(
          'div',
          {
            className: 'abx-dialog',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': 'AgentBell 手机连接',
            tabIndex: -1,
            ref: dialogRef,
          },
          h(
            'div',
            { className: 'abx-head' },
            h(
              'div',
              { className: 'abx-title-wrap' },
              h('span', { className: 'abx-mark' }, h(BellIcon, { size: 18 })),
              h(
                'div',
                null,
                h('div', { className: 'abx-title' }, 'AgentBell 手机连接'),
                h('div', { className: 'abx-sub' }, '用手机扫码，关注正在进行的会话'),
              ),
            ),
            h(
              'button',
              { type: 'button', className: 'abx-close', 'aria-label': '关闭', onClick: onClose },
              '×',
            ),
          ),
          h(
            'div',
            { className: 'abx-body' },
            error
              ? h(
                  'div',
                  { className: 'abx-banner is-error', role: 'alert' },
                  h('span', null, error),
                  h(
                    'button',
                    { type: 'button', className: 'abx-btn', onClick: onRetry },
                    '重试',
                  ),
                )
              : null,
            !data && loading
              ? h(
                  'div',
                  { className: 'abx-empty' },
                  h('p', null, '正在读取这台电脑的连接信息…'),
                )
              : null,
            daemonDown && !error
              ? h(
                  'div',
                  { className: 'abx-banner is-info', role: 'status' },
                  h('span', null, data.message || '电脑端连接服务还没有就绪'),
                )
              : null,
            data
              ? h(
                  React.Fragment,
                  null,
                  h(InviteCard, {
                    data,
                    now,
                    busy,
                    copied,
                    onRefresh,
                    onCopy,
                    onRetry,
                  }),
                  h(DeviceList, {
                    data,
                    busy,
                    confirmId,
                    onRevoke,
                  }),
                )
              : null,
            !data && !loading && !error
              ? h(
                  'div',
                  { className: 'abx-empty' },
                  h('p', null, '还没有读取到连接信息'),
                  h(
                    'button',
                    { type: 'button', className: 'abx-btn abx-btn-primary', onClick: onRetry },
                    '重新读取',
                  ),
                )
              : null,
            h(
              'p',
              { className: 'abx-foot' },
              '连接只在你电脑和手机之间；打开 DSH 时，电脑端连接服务会自动启动。',
            ),
          ),
        ),
      );
    }

    function HeaderButton() {
      const [open, setOpen] = React.useState(false);
      const close = React.useCallback(() => setOpen(false), []);
      const dialog =
        open && ReactDOM && typeof ReactDOM.createPortal === 'function'
          ? ReactDOM.createPortal(h(ConnectDialog, { onClose: close }), document.body)
          : null;
      return h(
        React.Fragment,
        null,
        h(
          'button',
          {
            type: 'button',
            className: 'abx-header-btn',
            title: 'AgentBell 手机连接',
            'aria-label': 'AgentBell 手机连接',
            onClick: () => setOpen(true),
          },
          h(BellIcon, { size: 15 }),
          h('span', null, '手机连接'),
        ),
        dialog,
      );
    }

    function apply(ctx) {
      const styleTag = document.createElement('style');
      styleTag.setAttribute('data-agentbell-ui', '1');
      styleTag.textContent = CSS;
      document.head.appendChild(styleTag);
      ctx.effect(() => () => {
        styleTag.remove();
      });
      ctx.slots.inject('conversation.session.header.utilities', () =>
        ctx.slots.register(
          {
            name: 'conversation.session.header.utilities',
            id: 'agentbell-connect',
            order: 35,
            label: 'AgentBell 手机连接',
          },
          HeaderButton,
        ),
      );
    }

    return { inject: ['slots'], apply };
  },
});
