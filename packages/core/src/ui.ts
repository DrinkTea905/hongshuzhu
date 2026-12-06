import pkg from '../package.json';
import { detectActiveTab, isNoteModalOpen, navigateToTab, type NavTabId } from './navigation';
import {
  DEFAULT_SETTINGS,
  type HszSettings,
  type LineHeightPreset,
  type ResolvedTheme,
  type ThemeMode,
} from './types';

export const UI_HOST_ID = 'hsz-ui-root';

export interface HszUiController {
  updateSettings: (settings: HszSettings, resolvedTheme: ResolvedTheme) => void;
  updateRouteState: () => void;
  openDrawer: () => void;
  closeDrawer: () => void;
  isDrawerOpen: () => boolean;
  showToast: (message: string) => void;
}

const ICONS: Record<NavTabId | 'appearance', string> = {
  explore: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>`,
  search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
  notification: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,
  me: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>`,
  appearance: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19 9.5 5 15 19"/><path d="M6.2 14h6.6"/><path d="M18.5 11.5c1.4 0 2.5.9 2.5 2.4V19"/><path d="M21 15.5h-2.4c-1.3 0-2.1.7-2.1 1.7s.8 1.8 2.1 1.8c1.1 0 2-.6 2.4-1.5"/></svg>`,
};

function buildShadowCss(): string {
  return /* css */ `
:host {
  all: initial;
  font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "HarmonyOS Sans SC", "MiSans", sans-serif;
}

.hsz-root {
  --bg: #ffffff;
  --surface: #f4f4f6;
  --text: #1a1a1f;
  --text-muted: #6e6e7a;
  --border: rgba(0, 0, 0, 0.08);
  --accent: #ff2442;
  --accent-soft: rgba(255, 36, 66, 0.12);
  --shadow: 0 8px 28px rgba(0, 0, 0, 0.16);
}

.hsz-root[data-theme="dark"] {
  --bg: #18191d;
  --surface: #23252c;
  --text: #eff1f5;
  --text-muted: #989da8;
  --border: rgba(255, 255, 255, 0.1);
  --accent: #ff4d67;
  --accent-soft: rgba(255, 77, 103, 0.18);
  --shadow: 0 8px 28px rgba(0, 0, 0, 0.45);
}

.hsz-root[data-theme="sepia"] {
  --bg: #f8f2e6;
  --surface: #ece2cf;
  --text: #2e261d;
  --text-muted: #6d5d48;
  --border: rgba(94, 74, 46, 0.15);
  --accent: #d9384a;
  --accent-soft: rgba(217, 56, 74, 0.13);
  --shadow: 0 8px 28px rgba(56, 40, 18, 0.18);
}

/* Compact translucent bottom-right "Aa" button — shown ONLY inside full-screen note view when bottom bar hides */
.hsz-note-aa-btn {
  position: fixed;
  right: 14px;
  bottom: calc(68px + env(safe-area-inset-bottom, 0px));
  z-index: 10500;
  width: 40px;
  height: 40px;
  border-radius: 999px;
  border: 1px solid var(--border);
  background: var(--bg);
  color: var(--text);
  font-size: 13.5px;
  font-weight: 700;
  letter-spacing: -0.02em;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  box-shadow: 0 3px 14px rgba(0, 0, 0, 0.16);
  opacity: 0;
  pointer-events: none;
  transform: scale(0.9);
  backdrop-filter: blur(10px);
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
  transition: opacity 0.18s ease, transform 0.18s ease, background-color 0.2s ease;
}

.hsz-note-aa-btn.visible {
  opacity: 0.86;
  pointer-events: auto;
  transform: scale(1);
}

.hsz-note-aa-btn:active {
  transform: scale(0.92);
  opacity: 1;
}

/* Bottom 5-Tab Native-like Navigation Bar */
.hsz-bottom-nav {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 10400;
  height: 58px;
  padding-bottom: env(safe-area-inset-bottom, 0px);
  background: var(--bg);
  border-top: 1px solid var(--border);
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  align-items: center;
  backdrop-filter: blur(12px);
  transition: transform 0.2s ease, opacity 0.2s ease;
}

.hsz-bottom-nav.hidden {
  transform: translateY(100%);
  opacity: 0;
  pointer-events: none;
}

.hsz-nav-item {
  border: none;
  background: transparent;
  color: var(--text-muted);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 6px 0;
  font-size: 11px;
  font-weight: 500;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}

.hsz-nav-item svg {
  width: 22px;
  height: 22px;
}

.hsz-nav-item.active {
  color: var(--accent);
  font-weight: 700;
}

/* Half-Screen Live Appearance Bottom Sheet */
.hsz-backdrop {
  position: fixed;
  inset: 0;
  z-index: 11000;
  background: rgba(0, 0, 0, 0.26);
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.2s ease;
}

.hsz-backdrop.open {
  opacity: 1;
  pointer-events: auto;
}

.hsz-sheet {
  position: fixed;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 11001;
  max-height: 76dvh;
  overflow-y: auto;
  background: var(--bg);
  color: var(--text);
  border-radius: 20px 20px 0 0;
  border-top: 1px solid var(--border);
  box-shadow: var(--shadow);
  padding: 10px 18px calc(18px + env(safe-area-inset-bottom, 0px));
  transform: translateY(105%);
  transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1);
}

.hsz-sheet.open {
  transform: translateY(0);
}

.hsz-handle {
  width: 38px;
  height: 4px;
  border-radius: 999px;
  background: var(--border);
  margin: 0 auto 12px;
}

.hsz-sheet-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 14px;
}

.hsz-sheet-title {
  font-size: 16px;
  font-weight: 700;
  display: flex;
  align-items: center;
  gap: 8px;
}

.hsz-badge {
  font-size: 11px;
  font-weight: 600;
  color: var(--accent);
  background: var(--accent-soft);
  padding: 2px 8px;
  border-radius: 999px;
}

.hsz-close-btn {
  border: none;
  background: var(--surface);
  color: var(--text);
  border-radius: 999px;
  padding: 5px 12px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.hsz-section {
  margin-bottom: 16px;
}

.hsz-label-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  font-weight: 600;
  color: var(--text-muted);
  margin-bottom: 8px;
}

.hsz-value-pill {
  color: var(--accent);
  font-weight: 700;
}

.hsz-slider-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.hsz-slider {
  flex: 1;
  accent-color: var(--accent);
  height: 6px;
}

.hsz-presets {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
  margin-top: 8px;
}

.hsz-chip {
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  border-radius: 10px;
  padding: 7px 6px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  text-align: center;
}

.hsz-chip.active {
  border-color: var(--accent);
  background: var(--accent-soft);
  color: var(--accent);
}

.hsz-themes {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 8px;
}

.hsz-theme-card {
  border: 1.5px solid var(--border);
  background: var(--surface);
  color: var(--text);
  border-radius: 12px;
  padding: 9px 4px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}

.hsz-theme-card.active {
  border-color: var(--accent);
  color: var(--accent);
}

.hsz-swatch {
  width: 22px;
  height: 22px;
  border-radius: 999px;
  border: 1px solid rgba(0, 0, 0, 0.14);
}

.hsz-swatch-system { background: linear-gradient(135deg, #ffffff 50%, #18191d 50%); }
.hsz-swatch-light { background: #ffffff; }
.hsz-swatch-sepia { background: #f3e8d2; }
.hsz-swatch-dark { background: #18191d; }

.hsz-toggles {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.hsz-toggle-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  background: var(--surface);
  border-radius: 12px;
  padding: 10px 12px;
  font-size: 13.5px;
  font-weight: 500;
}

.hsz-switch {
  position: relative;
  width: 44px;
  height: 24px;
  appearance: none;
  background: rgba(128, 128, 136, 0.35);
  border-radius: 999px;
  outline: none;
  cursor: pointer;
  transition: background-color 0.2s ease;
}

.hsz-switch::after {
  content: "";
  position: absolute;
  top: 2px;
  left: 2px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: #ffffff;
  transition: transform 0.2s ease;
}

.hsz-switch:checked {
  background: var(--accent);
}

.hsz-switch:checked::after {
  transform: translateX(20px);
}

.hsz-footer-actions {
  display: flex;
  gap: 10px;
  margin-top: 6px;
}

.hsz-footer-btn {
  flex: 1;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  border-radius: 10px;
  padding: 9px 12px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.hsz-update-box {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--border);
}

.hsz-update-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: var(--surface);
  border-radius: 12px;
  padding: 10px 12px;
  margin-bottom: 8px;
}

.hsz-version-meta {
  font-size: 12.5px;
  color: var(--text-muted);
  line-height: 1.4;
}

.hsz-version-meta strong {
  color: var(--text);
  font-weight: 600;
}

.hsz-check-btn {
  border: none;
  background: var(--accent);
  color: #ffffff;
  border-radius: 999px;
  padding: 6px 14px;
  font-size: 12.5px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.hsz-advanced {
  font-size: 12.5px;
  color: var(--text-muted);
}

.hsz-advanced summary {
  cursor: pointer;
  padding: 4px 2px;
  user-select: none;
}

.hsz-advanced-body {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.hsz-mirror-row {
  display: flex;
  gap: 6px;
}

.hsz-mirror-input {
  flex: 1;
  min-width: 0;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  border-radius: 8px;
  padding: 7px 10px;
  font-size: 12px;
  outline: none;
}

.hsz-mini-btn {
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  border-radius: 8px;
  padding: 6px 10px;
  font-size: 12px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

/* Toast */
.hsz-toast {
  position: fixed;
  left: 50%;
  bottom: calc(74px + env(safe-area-inset-bottom, 0px));
  transform: translateX(-50%) translateY(10px);
  z-index: 12500;
  background: rgba(20, 20, 26, 0.88);
  color: #ffffff;
  padding: 8px 16px;
  border-radius: 999px;
  font-size: 13px;
  font-weight: 500;
  opacity: 0;
  pointer-events: none;
  transition: opacity 0.18s ease, transform 0.18s ease;
  white-space: nowrap;
}

.hsz-toast.show {
  opacity: 1;
  transform: translateX(-50%) translateY(0);
}
`;
}

export function mountHongShuZhuUi(
  initialSettings: HszSettings,
  initialTheme: ResolvedTheme,
  onChange: (next: HszSettings) => void
): HszUiController {
  const existing = document.getElementById(UI_HOST_ID);
  if (existing) {
    existing.remove();
  }

  let currentSettings: HszSettings = { ...initialSettings };
  let drawerOpen = false;
  let toastTimer: number | null = null;

  const host = document.createElement('div');
  host.id = UI_HOST_ID;
  const shadow = host.attachShadow({ mode: 'open' });

  const styleEl = document.createElement('style');
  styleEl.textContent = buildShadowCss();

  const root = document.createElement('div');
  root.className = 'hsz-root';
  root.dataset.theme = initialTheme;

  root.innerHTML = `
    <button type="button" class="hsz-note-aa-btn" aria-label="外观与阅读设置" title="小红猪外观设置">Aa</button>

    <nav class="hsz-bottom-nav" aria-label="小红猪导航栏">
      <button type="button" class="hsz-nav-item" data-tab="explore">${ICONS.explore}<span>发现</span></button>
      <button type="button" class="hsz-nav-item" data-tab="search">${ICONS.search}<span>搜索</span></button>
      <button type="button" class="hsz-nav-item" data-tab="notification">${ICONS.notification}<span>通知</span></button>
      <button type="button" class="hsz-nav-item" data-tab="me">${ICONS.me}<span>我的</span></button>
      <button type="button" class="hsz-nav-item" data-tab="appearance">${ICONS.appearance}<span>外观</span></button>
    </nav>

    <div class="hsz-backdrop"></div>
    <section class="hsz-sheet" role="dialog" aria-modal="true" aria-label="小红猪阅读设置">
      <div class="hsz-handle"></div>
      <div class="hsz-sheet-header">
        <div class="hsz-sheet-title">🐷 小红猪阅读设置 <span class="hsz-badge">实时预览</span></div>
        <button type="button" class="hsz-close-btn">完成</button>
      </div>

      <div class="hsz-section">
        <div class="hsz-label-row">
          <span>字体大小</span>
          <span class="hsz-value-pill" data-role="font-label">120%</span>
        </div>
        <div class="hsz-slider-row">
          <span style="font-size:12px;">A-</span>
          <input type="range" class="hsz-slider" data-role="font-slider" min="100" max="150" step="5" value="120" />
          <span style="font-size:17px;font-weight:700;">A+</span>
        </div>
        <div class="hsz-presets">
          <button type="button" class="hsz-chip" data-font-preset="105">标准 105%</button>
          <button type="button" class="hsz-chip" data-font-preset="120">舒适 120%</button>
          <button type="button" class="hsz-chip" data-font-preset="135">大字 135%</button>
        </div>
      </div>

      <div class="hsz-section">
        <div class="hsz-label-row"><span>行高间距</span></div>
        <div class="hsz-presets">
          <button type="button" class="hsz-chip" data-lh="compact">紧凑</button>
          <button type="button" class="hsz-chip" data-lh="comfortable">舒适</button>
          <button type="button" class="hsz-chip" data-lh="relaxed">宽松</button>
        </div>
      </div>

      <div class="hsz-section">
        <div class="hsz-label-row"><span>护眼主题</span></div>
        <div class="hsz-themes">
          <button type="button" class="hsz-theme-card" data-theme-opt="system">
            <span class="hsz-swatch hsz-swatch-system"></span><span>跟随系统</span>
          </button>
          <button type="button" class="hsz-theme-card" data-theme-opt="light">
            <span class="hsz-swatch hsz-swatch-light"></span><span>浅色</span>
          </button>
          <button type="button" class="hsz-theme-card" data-theme-opt="sepia">
            <span class="hsz-swatch hsz-swatch-sepia"></span><span>护眼米黄</span>
          </button>
          <button type="button" class="hsz-theme-card" data-theme-opt="dark">
            <span class="hsz-swatch hsz-swatch-dark"></span><span>深色</span>
          </button>
        </div>
      </div>

      <div class="hsz-section">
        <div class="hsz-label-row"><span>界面净化（长按笔记大图可保存原图）</span></div>
        <div class="hsz-toggles">
          <label class="hsz-toggle-row">
            <span>隐藏直播入口</span>
            <input type="checkbox" class="hsz-switch" data-toggle="hideLive" />
          </label>
          <label class="hsz-toggle-row">
            <span>隐藏短视频入口</span>
            <input type="checkbox" class="hsz-switch" data-toggle="hideShortVideo" />
          </label>
          <label class="hsz-toggle-row">
            <span>隐藏通知小红点</span>
            <input type="checkbox" class="hsz-switch" data-toggle="hideRedDots" />
          </label>
          <label class="hsz-toggle-row">
            <span>隐藏「猜你想搜」</span>
            <input type="checkbox" class="hsz-switch" data-toggle="hideSearchSuggestions" />
          </label>
        </div>
      </div>

      <div class="hsz-footer-actions">
        <button type="button" class="hsz-footer-btn" data-action="reset">恢复默认</button>
        <button type="button" class="hsz-footer-btn" data-action="reload">刷新页面</button>
      </div>

      <div class="hsz-update-box">
        <div class="hsz-update-row">
          <div class="hsz-version-meta" data-role="version-meta">
            <strong>小红猪</strong> · 规则 v${pkg.version}
          </div>
          <button type="button" class="hsz-check-btn" data-action="check-update">检查更新</button>
        </div>
        <details class="hsz-advanced" data-role="update-advanced">
          <summary>高级更新选项（自定义镜像 / 回退内置规则）</summary>
          <div class="hsz-advanced-body">
            <div class="hsz-mirror-row">
              <input type="url" class="hsz-mirror-input" data-role="mirror-input" placeholder="自定义镜像前缀，如 https://gh-proxy.com/" />
              <button type="button" class="hsz-mini-btn" data-action="save-mirror">保存</button>
            </div>
            <button type="button" class="hsz-mini-btn" data-action="reset-ota">恢复内置规则并刷新</button>
          </div>
        </details>
      </div>
    </section>

    <div class="hsz-toast" role="status" aria-live="polite"></div>
  `;

  shadow.append(styleEl, root);
  (document.body || document.documentElement).appendChild(host);

  const noteAaBtn = root.querySelector<HTMLButtonElement>('.hsz-note-aa-btn')!;
  const bottomNav = root.querySelector<HTMLElement>('.hsz-bottom-nav')!;
  const appearanceTabBtn = root.querySelector<HTMLButtonElement>('[data-tab="appearance"]')!;
  const backdrop = root.querySelector<HTMLElement>('.hsz-backdrop')!;
  const sheet = root.querySelector<HTMLElement>('.hsz-sheet')!;
  const closeBtn = root.querySelector<HTMLButtonElement>('.hsz-close-btn')!;
  const fontSlider = root.querySelector<HTMLInputElement>('[data-role="font-slider"]')!;
  const fontLabel = root.querySelector<HTMLElement>('[data-role="font-label"]')!;
  const toastEl = root.querySelector<HTMLElement>('[data-role="toast"], .hsz-toast')!;
  const versionMetaEl = root.querySelector<HTMLElement>('[data-role="version-meta"]')!;
  const checkUpdateBtn = root.querySelector<HTMLButtonElement>('[data-action="check-update"]')!;
  const advancedDetails = root.querySelector<HTMLElement>('[data-role="update-advanced"]')!;
  const mirrorInput = root.querySelector<HTMLInputElement>('[data-role="mirror-input"]')!;

  const syncUpdateMeta = () => {
    const bridge = window.HszBridge;
    if (bridge && typeof bridge.getUpdateInfo === 'function') {
      try {
        const info = JSON.parse(bridge.getUpdateInfo()) as {
          appVersionName?: string;
          coreVersion?: string;
          coreSource?: string;
          mirrorPrefix?: string;
        };
        const sourceTag = info.coreSource === 'ota' ? '热更新' : '内置';
        versionMetaEl.innerHTML = `<strong>App v${info.appVersionName || pkg.version}</strong><br/>规则 v${info.coreVersion || pkg.version}（${sourceTag}）`;
        mirrorInput.value = info.mirrorPrefix || '';
        checkUpdateBtn.style.display = '';
        advancedDetails.style.display = '';
        return;
      } catch {
        // Fall through to browser userscript presentation
      }
    }
    versionMetaEl.innerHTML = `<strong>小红猪脚本</strong> · v${pkg.version}`;
    checkUpdateBtn.style.display = 'none';
    advancedDetails.style.display = 'none';
  };

  const syncControls = (settings: HszSettings, resolvedTheme: ResolvedTheme) => {
    currentSettings = { ...settings };
    root.dataset.theme = resolvedTheme;
    fontSlider.value = String(settings.fontScale);
    fontLabel.textContent = `${settings.fontScale}%`;

    root.querySelectorAll<HTMLButtonElement>('[data-font-preset]').forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.fontPreset) === settings.fontScale);
    });

    root.querySelectorAll<HTMLButtonElement>('[data-lh]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lh === settings.lineHeight);
    });

    root.querySelectorAll<HTMLButtonElement>('[data-theme-opt]').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.themeOpt === settings.theme);
    });

    const toggleKeys = [
      'hideLive',
      'hideShortVideo',
      'hideRedDots',
      'hideSearchSuggestions',
    ] as const;
    for (const key of toggleKeys) {
      const input = root.querySelector<HTMLInputElement>(`[data-toggle="${key}"]`);
      if (input) {
        input.checked = Boolean(settings[key]);
      }
    }
  };

  const syncPullRefreshState = () => {
    const canPull = !drawerOpen && !isNoteModalOpen();
    window.HszBridge?.setPullRefreshEnabled?.(canPull);
  };

  const openDrawer = () => {
    drawerOpen = true;
    syncUpdateMeta();
    backdrop.classList.add('open');
    sheet.classList.add('open');
    appearanceTabBtn.classList.add('active');
    syncPullRefreshState();
  };

  const closeDrawer = () => {
    drawerOpen = false;
    backdrop.classList.remove('open');
    sheet.classList.remove('open');
    appearanceTabBtn.classList.remove('active');
    syncPullRefreshState();
  };

  const showToast = (message: string) => {
    toastEl.textContent = message;
    toastEl.classList.add('show');
    if (toastTimer !== null) {
      window.clearTimeout(toastTimer);
    }
    toastTimer = window.setTimeout(() => {
      toastEl.classList.remove('show');
      toastTimer = null;
    }, 2200);
  };

  const updateRouteState = () => {
    const activeTab = detectActiveTab();
    root.querySelectorAll<HTMLButtonElement>('.hsz-nav-item').forEach((btn) => {
      if (btn.dataset.tab === 'appearance') {
        btn.classList.toggle('active', drawerOpen);
      } else {
        btn.classList.toggle('active', btn.dataset.tab === activeTab);
      }
    });
    const noteOpen = isNoteModalOpen();
    bottomNav.classList.toggle('hidden', noteOpen);
    noteAaBtn.classList.toggle('visible', noteOpen);
    syncPullRefreshState();
  };

  // Wire events
  const toggleDrawer = () => {
    if (drawerOpen) {
      closeDrawer();
    } else {
      openDrawer();
    }
  };

  noteAaBtn.addEventListener('click', toggleDrawer);

  backdrop.addEventListener('click', closeDrawer);
  closeBtn.addEventListener('click', closeDrawer);

  root.querySelectorAll<HTMLButtonElement>('.hsz-nav-item').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.tab;
      if (tab === 'appearance') {
        toggleDrawer();
        return;
      }
      if (tab) {
        if (drawerOpen) {
          closeDrawer();
        }
        navigateToTab(tab as NavTabId);
        window.setTimeout(updateRouteState, 120);
      }
    });
  });

  fontSlider.addEventListener('input', () => {
    const next = { ...currentSettings, fontScale: Number(fontSlider.value) };
    onChange(next);
  });

  root.querySelectorAll<HTMLButtonElement>('[data-font-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const next = { ...currentSettings, fontScale: Number(btn.dataset.fontPreset) };
      onChange(next);
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-lh]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const lh = btn.dataset.lh as LineHeightPreset | undefined;
      if (lh) {
        onChange({ ...currentSettings, lineHeight: lh });
      }
    });
  });

  root.querySelectorAll<HTMLButtonElement>('[data-theme-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const theme = btn.dataset.themeOpt as ThemeMode | undefined;
      if (theme) {
        onChange({ ...currentSettings, theme });
      }
    });
  });

  root.querySelectorAll<HTMLInputElement>('[data-toggle]').forEach((input) => {
    input.addEventListener('change', () => {
      const key = input.dataset.toggle as keyof HszSettings | undefined;
      if (key) {
        onChange({ ...currentSettings, [key]: input.checked });
      }
    });
  });

  root.querySelector<HTMLButtonElement>('[data-action="reset"]')?.addEventListener('click', () => {
    onChange({ ...DEFAULT_SETTINGS });
    showToast('已恢复默认阅读设置');
  });

  root.querySelector<HTMLButtonElement>('[data-action="reload"]')?.addEventListener('click', () => {
    closeDrawer();
    if (window.HszBridge?.reloadPage) {
      window.HszBridge.reloadPage();
    } else {
      window.location.reload();
    }
  });

  checkUpdateBtn.addEventListener('click', () => {
    window.HszBridge?.checkForUpdates?.(true);
  });

  root.querySelector<HTMLButtonElement>('[data-action="save-mirror"]')?.addEventListener('click', () => {
    window.HszBridge?.setUpdateMirror?.(mirrorInput.value.trim());
  });

  root.querySelector<HTMLButtonElement>('[data-action="reset-ota"]')?.addEventListener('click', () => {
    closeDrawer();
    window.HszBridge?.resetOtaCore?.();
  });

  syncControls(initialSettings, initialTheme);
  syncUpdateMeta();
  updateRouteState();

  return {
    updateSettings: syncControls,
    updateRouteState,
    openDrawer,
    closeDrawer,
    isDrawerOpen: () => drawerOpen,
    showToast,
  };
}
