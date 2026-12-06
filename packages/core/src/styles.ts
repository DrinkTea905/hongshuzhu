import { LINE_HEIGHT_VALUES, type HszSettings, type ResolvedTheme } from './types';

export const CORE_STYLE_ID = 'hsz-core-styles';

export function buildCoreStyles(): string {
  return /* css */ `
/* ==========================================================================
   小红猪 (XiaoHongZhu) Core Mobile Reader Styles v1.1.0
   Zero-API-touching pure CSS/DOM mobile layout, typography & eye-care themes
   ========================================================================== */

:root {
  --hsz-font-scale: 1.2;
  --hsz-line-height: 1.68;
  --hsz-nav-height: 58px;
  --hsz-safe-bottom: env(safe-area-inset-bottom, 0px);
  --hsz-safe-top: env(safe-area-inset-top, 0px);
  --hsz-font-sans: -apple-system, BlinkMacSystemFont, "PingFang SC", "HarmonyOS Sans SC",
    "MiSans", "Noto Sans CJK SC", "Microsoft YaHei", sans-serif;

  /* Light theme defaults */
  --hsz-bg: #ffffff;
  --hsz-surface: #f7f7f8;
  --hsz-card: #ffffff;
  --hsz-text: #1a1a1f;
  --hsz-text-secondary: #555560;
  --hsz-text-muted: #8a8a96;
  --hsz-border: rgba(0, 0, 0, 0.08);
  --hsz-accent: #ff2442;
}

html[data-hsz-theme="dark"] {
  --hsz-bg: #111214;
  --hsz-surface: #1a1b1f;
  --hsz-card: #1d1f24;
  --hsz-text: #eceef2;
  --hsz-text-secondary: #b4b8c2;
  --hsz-text-muted: #808592;
  --hsz-border: rgba(255, 255, 255, 0.1);
  --hsz-accent: #ff4d67;
  color-scheme: dark;

  --color-background: #111214 !important;
  --color-card-background: #1d1f24 !important;
  --color-active-background: #25272e !important;
  --color-primary-label: #eceef2 !important;
  --color-secondary-label: #b4b8c2 !important;
  --color-tertiary-label: #808592 !important;
  --color-border: rgba(255, 255, 255, 0.1) !important;
  --elevation-low-background: #1a1b1f !important;
  --elevation-high-background: #22242a !important;
}

html[data-hsz-theme="sepia"] {
  --hsz-bg: #f6efe2;
  --hsz-surface: #ede4d2;
  --hsz-card: #faf5ea;
  --hsz-text: #2e261d;
  --hsz-text-secondary: #5e5140;
  --hsz-text-muted: #8a7b66;
  --hsz-border: rgba(94, 74, 46, 0.14);
  --hsz-accent: #d9384a;
  color-scheme: light;

  --color-background: #f6efe2 !important;
  --color-card-background: #faf5ea !important;
  --color-active-background: #e6dac3 !important;
  --color-primary-label: #2e261d !important;
  --color-secondary-label: #5e5140 !important;
  --color-tertiary-label: #8a7b66 !important;
  --color-border: rgba(94, 74, 46, 0.14) !important;
  --elevation-low-background: #ede4d2 !important;
  --elevation-high-background: #faf5ea !important;
}

/* 1. Base Canvas & Anti-Overflow */
html,
body {
  font-family: var(--hsz-font-sans) !important;
  background-color: var(--hsz-bg) !important;
  color: var(--hsz-text) !important;
  max-width: 100vw !important;
  overflow-x: hidden !important;
  -webkit-text-size-adjust: 100% !important;
  -webkit-font-smoothing: antialiased;
}

html[data-hsz-theme="dark"] body,
html[data-hsz-theme="dark"] #app,
html[data-hsz-theme="dark"] #mfContainer,
html[data-hsz-theme="dark"] .main-container,
html[data-hsz-theme="dark"] .header-container,
html[data-hsz-theme="dark"] #headerContainer,
html[data-hsz-theme="dark"] .channel-container,
html[data-hsz-theme="dark"] .reds-sticky-box,
html[data-hsz-theme="dark"] #noteContainer,
html[data-hsz-theme="dark"] .note-container,
html[data-hsz-theme="dark"] .interaction-container,
html[data-hsz-theme="dark"] .note-scroller,
html[data-hsz-theme="dark"] .comments-container,
html[data-hsz-theme="dark"] .author-container,
html[data-hsz-theme="dark"] .author-wrapper,
html[data-hsz-theme="dark"] .engage-bar-container,
html[data-hsz-theme="dark"] .engage-bar,
html[data-hsz-theme="dark"] .interact-container,
html[data-hsz-theme="dark"] .note-detail-mask .header,
html[data-hsz-theme="dark"] .note-container .header {
  background-color: var(--hsz-bg) !important;
  color: var(--hsz-text) !important;
}

html[data-hsz-theme="sepia"] body,
html[data-hsz-theme="sepia"] #app,
html[data-hsz-theme="sepia"] #mfContainer,
html[data-hsz-theme="sepia"] .main-container,
html[data-hsz-theme="sepia"] .header-container,
html[data-hsz-theme="sepia"] #headerContainer,
html[data-hsz-theme="sepia"] .channel-container,
html[data-hsz-theme="sepia"] .reds-sticky-box,
html[data-hsz-theme="sepia"] #noteContainer,
html[data-hsz-theme="sepia"] .note-container,
html[data-hsz-theme="sepia"] .interaction-container,
html[data-hsz-theme="sepia"] .note-scroller,
html[data-hsz-theme="sepia"] .comments-container,
html[data-hsz-theme="sepia"] .author-container,
html[data-hsz-theme="sepia"] .author-wrapper,
html[data-hsz-theme="sepia"] .engage-bar-container,
html[data-hsz-theme="sepia"] .engage-bar,
html[data-hsz-theme="sepia"] .interact-container,
html[data-hsz-theme="sepia"] .note-detail-mask .header,
html[data-hsz-theme="sepia"] .note-container .header {
  background-color: var(--hsz-bg) !important;
  color: var(--hsz-text) !important;
}

html[data-hsz-theme="dark"] .note-item,
html[data-hsz-theme="dark"] .note-item .footer,
html[data-hsz-theme="dark"] .input-box,
html[data-hsz-theme="dark"] .search-input,
html[data-hsz-theme="dark"] #search-input,
html[data-hsz-theme="dark"] .content-edit {
  background-color: var(--hsz-card) !important;
  color: var(--hsz-text) !important;
}

html[data-hsz-theme="sepia"] .note-item,
html[data-hsz-theme="sepia"] .note-item .footer,
html[data-hsz-theme="sepia"] .input-box,
html[data-hsz-theme="sepia"] .search-input,
html[data-hsz-theme="sepia"] #search-input,
html[data-hsz-theme="sepia"] .content-edit {
  background-color: var(--hsz-card) !important;
  color: var(--hsz-text) !important;
}

/* 2. Remove Desktop Sidebar, Native Cluttered Bottom Bar & App-Download Clutter */
.side-bar,
.sidebar-container,
.bottom-channel,
.bottom-nav,
.open-app-btn,
.download-app-banner,
[class*="open-app-banner"],
[class*="download-banner"],
[class*="launch-app"],
.floating-btn-sets .download-btn {
  display: none !important;
}

/* 3. Compact Sticky Header */
#headerContainer,
.header-container {
  width: 100% !important;
  max-width: 100vw !important;
  box-sizing: border-box !important;
  border-bottom: 1px solid var(--hsz-border) !important;
}

.header-container .input-box,
#search-input,
#search-input-in-feeds {
  font-size: calc(14px * var(--hsz-font-scale)) !important;
}

/* 4. Main Content & 2-Column Mobile Feed */
#mfContainer,
.main-container,
.feeds-page {
  margin-left: 0 !important;
  padding-bottom: calc(var(--hsz-nav-height) + var(--hsz-safe-bottom) + 18px) !important;
  width: 100% !important;
  max-width: 100vw !important;
  box-sizing: border-box !important;
}

.channel-container,
.channel-list {
  max-width: 100vw !important;
  overflow-x: auto !important;
  -webkit-overflow-scrolling: touch;
}

.channel-container .channel {
  font-size: calc(14px * var(--hsz-font-scale)) !important;
  white-space: nowrap !important;
}

/* Lift native floating refresh buttons cleanly above our bottom bar */
.floating-btn-sets {
  bottom: calc(var(--hsz-nav-height) + var(--hsz-safe-bottom) + 14px) !important;
}

/* Feed card typography & card polish */
.note-item {
  border-radius: 12px !important;
  overflow: hidden !important;
}

.note-item .footer {
  padding: 8px 8px 10px !important;
}

.note-item .footer .title,
.note-item .title,
.note-item a.title span {
  font-size: calc(14px * var(--hsz-font-scale)) !important;
  line-height: 1.42 !important;
  color: var(--hsz-text) !important;
  font-weight: 500 !important;
}

.note-item .author-wrapper .name,
.note-item .like-wrapper .count {
  font-size: calc(11.5px * var(--hsz-font-scale)) !important;
  color: var(--hsz-text-secondary) !important;
}

/* 5. Full-Screen Vertical Note Detail Reading View */
.note-detail-mask {
  position: fixed !important;
  inset: 0 !important;
  width: 100vw !important;
  height: 100dvh !important;
  padding: 0 !important;
  margin: 0 !important;
  background-color: var(--hsz-bg) !important;
  overflow-y: auto !important;
  overflow-x: hidden !important;
  -webkit-overflow-scrolling: touch !important;
}

.note-detail-mask #noteContainer,
.note-detail-mask .note-container,
.outer-link-container #noteContainer,
.outer-link-container .note-container {
  display: flex !important;
  flex-direction: column !important;
  width: 100vw !important;
  max-width: 100vw !important;
  min-height: 100dvh !important;
  height: auto !important;
  margin: 0 !important;
  border-radius: 0 !important;
  border: none !important;
  box-shadow: none !important;
  transform: none !important;
  position: relative !important;
  top: 0 !important;
  left: 0 !important;
}

#noteContainer .media-container,
.note-container .media-container {
  width: 100% !important;
  max-width: 100vw !important;
  max-height: 60dvh !important;
  flex-shrink: 0 !important;
  border-radius: 0 !important;
  background-color: var(--hsz-surface) !important;
}

#noteContainer .interaction-container,
.note-container .interaction-container {
  width: 100% !important;
  max-width: 100vw !important;
  flex: 1 0 auto !important;
  height: auto !important;
  border-left: none !important;
  padding-bottom: calc(64px + var(--hsz-safe-bottom)) !important;
}

#noteContainer .note-scroller,
.note-container .note-scroller {
  height: auto !important;
  max-height: none !important;
  overflow: visible !important;
  padding: 14px 16px 24px !important;
}

/* Comfortable Large-Font Note Reading Typography */
#detail-title,
.note-content .title {
  font-size: calc(18px * var(--hsz-font-scale)) !important;
  line-height: 1.45 !important;
  font-weight: 700 !important;
  color: var(--hsz-text) !important;
  margin-bottom: 10px !important;
  letter-spacing: 0.01em;
}

#detail-desc,
.note-content .desc,
.note-content .note-text,
.note-content .note-text span,
.note-content a.tag {
  font-size: calc(15px * var(--hsz-font-scale)) !important;
  line-height: var(--hsz-line-height) !important;
  word-break: break-word !important;
}

#detail-desc,
.note-content .desc,
.note-content .note-text,
.note-content .note-text span {
  color: var(--hsz-text) !important;
}

.note-content .bottom-container,
.note-content .date {
  font-size: calc(12px * var(--hsz-font-scale)) !important;
  color: var(--hsz-text-muted) !important;
}

/* Comments Section Typography */
.comments-container .total {
  font-size: calc(13px * var(--hsz-font-scale)) !important;
  color: var(--hsz-text-secondary) !important;
}

.comments-container .comment-item .author .name,
.comments-container .comment-item .name {
  font-size: calc(13px * var(--hsz-font-scale)) !important;
  color: var(--hsz-text-secondary) !important;
}

.comments-container .comment-item .content,
.comments-container .comment-item .note-text {
  font-size: calc(14.5px * var(--hsz-font-scale)) !important;
  line-height: var(--hsz-line-height) !important;
  color: var(--hsz-text) !important;
}

.comments-container .comment-item .info,
.comments-container .comment-item .date {
  font-size: calc(12px * var(--hsz-font-scale)) !important;
  color: var(--hsz-text-muted) !important;
}

/* Unlock Text Selection & Copying on Notes and Comments */
#detail-title,
#detail-desc,
.note-content,
.note-content *,
.comments-container,
.comments-container * {
  user-select: text !important;
  -webkit-user-select: text !important;
}

/* Sticky bottom engagement bar in note view */
.note-container .interact-container {
  position: sticky !important;
  bottom: 0 !important;
  z-index: 20 !important;
  background-color: var(--hsz-bg) !important;
  border-top: 1px solid var(--hsz-border) !important;
  padding-bottom: calc(10px + var(--hsz-safe-bottom)) !important;
}

/* 6. Mobile-Friendly Login Modal & Slider Captcha Protection (SMS-First!) */
.login-modal,
.reds-modal,
[class*="captcha"],
[class*="verify-modal"],
[class*="sec-verify"] {
  z-index: 12000 !important;
}

.login-container {
  width: calc(100vw - 24px) !important;
  max-width: 360px !important;
  max-height: 86dvh !important;
  height: auto !important;
  overflow-y: auto !important;
  overflow-x: hidden !important;
  -webkit-overflow-scrolling: touch !important;
  border-radius: 18px !important;
  box-sizing: border-box !important;
  padding: 18px 16px 20px !important;
  margin: auto !important;
}

/* Compact QR code area so Phone + SMS Code + Login button fit cleanly on one screen */
.login-container .qrcode,
.login-container .qrcode-img,
.login-container canvas,
.login-container img[src*="qrcode"],
.login-container img[alt*="二维码"] {
  max-width: 120px !important;
  max-height: 120px !important;
  width: 120px !important;
  height: 120px !important;
}

.login-container .left,
.login-container .right,
.login-container .input-container,
.login-container .phone-input,
.login-container form,
.login-container input {
  width: 100% !important;
  max-width: 100% !important;
  min-width: 0 !important;
  box-sizing: border-box !important;
}

.login-container .left {
  padding: 6px 0 10px !important;
  border-right: none !important;
}

.login-container .right {
  padding: 8px 0 4px !important;
}

/* 7. Clean-Mode Optional Toggles */
html[data-hsz-hide-live="1"] a[href^="/livelist"],
html[data-hsz-hide-live="1"] :is(li, .channel, .bottom-channel):has(a[href^="/livelist"]) {
  display: none !important;
}

html[data-hsz-hide-short-video="1"] a[href^="/red_video"],
html[data-hsz-hide-short-video="1"] :is(li, .channel, .bottom-channel):has(a[href^="/red_video"]) {
  display: none !important;
}

html[data-hsz-hide-red-dots="1"] .badge-container .count,
html[data-hsz-hide-red-dots="1"] .reds-badge,
html[data-hsz-hide-red-dots="1"] [class*="red-dot"] {
  display: none !important;
}

html[data-hsz-hide-search-suggestions="1"] .sug-box,
html[data-hsz-hide-search-suggestions="1"] .suggestion-section,
html[data-hsz-hide-search-suggestions="1"] .ai-dropdown-panel .suggestion-section,
html[data-hsz-hide-search-suggestions="1"] .search-position {
  display: none !important;
}
`;
}

export function injectCoreStyles(doc: Document = document): HTMLStyleElement | null {
  const target = doc.head || doc.documentElement;
  if (!target) {
    return null;
  }
  let styleEl = doc.getElementById(CORE_STYLE_ID) as HTMLStyleElement | null;
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = CORE_STYLE_ID;
    styleEl.textContent = buildCoreStyles();
    target.appendChild(styleEl);
  }
  return styleEl;
}

export function applySettingsToDocument(
  settings: HszSettings,
  resolvedTheme: ResolvedTheme,
  doc: Document = document
): void {
  const root = doc.documentElement;
  if (!root) return;

  root.style.setProperty('--hsz-font-scale', (settings.fontScale / 100).toFixed(2));
  root.style.setProperty('--hsz-line-height', String(LINE_HEIGHT_VALUES[settings.lineHeight]));
  root.dataset.hszTheme = resolvedTheme;
  root.dataset.hszHideLive = settings.hideLive ? '1' : '0';
  root.dataset.hszHideShortVideo = settings.hideShortVideo ? '1' : '0';
  root.dataset.hszHideRedDots = settings.hideRedDots ? '1' : '0';
  root.dataset.hszHideSearchSuggestions = settings.hideSearchSuggestions ? '1' : '0';
}
