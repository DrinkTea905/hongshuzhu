import { beforeEach, describe, expect, it, vi } from 'vitest';
import { initHongShuZhu } from '../src/index';
import { isBlockedAppUrl } from '../src/interceptors';
import {
  extractCleanImageUrl,
  findCommentPreviewImage,
  LIGHTBOX_HOST_ID,
} from '../src/media';
import { canPullToRefresh, detectActiveTab } from '../src/navigation';
import { clampFontScale, loadSettings, sanitizeSettings, saveSettings } from '../src/storage';
import { applySettingsToDocument, CORE_STYLE_ID, injectCoreStyles } from '../src/styles';
import { DEFAULT_SETTINGS } from '../src/types';
import { mountHongShuZhuUi, UI_HOST_ID } from '../src/ui';
import { ensureMobileViewport } from '../src/viewport';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
}

describe('HongShuZhu Core Engine', () => {
  beforeEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
    document.documentElement.removeAttribute('style');
    document.documentElement.removeAttribute('data-hsz-theme');
    Object.defineProperty(window, 'localStorage', {
      value: createMemoryStorage(),
      configurable: true,
      writable: true,
    });
  });

  it('clamps and sanitizes user settings safely', () => {
    expect(clampFontScale(80)).toBe(100);
    expect(clampFontScale(180)).toBe(150);
    expect(clampFontScale(123)).toBe(125);
    expect(clampFontScale('invalid')).toBe(DEFAULT_SETTINGS.fontScale);

    const sanitized = sanitizeSettings({
      fontScale: 137,
      theme: 'sepia',
      lineHeight: 'relaxed',
      hideLive: false,
      hideRedDots: true,
    });
    expect(sanitized.fontScale).toBe(135);
    expect(sanitized.theme).toBe('sepia');
    expect(sanitized.lineHeight).toBe('relaxed');
    expect(sanitized.hideLive).toBe(false);
    expect(sanitized.hideRedDots).toBe(true);

    saveSettings(sanitized);
    expect(loadSettings()).toEqual(sanitized);
  });

  it('forces a single clean 1:1 mobile viewport meta tag', () => {
    document.head.innerHTML =
      '<meta name="viewport" content="width=1200"><meta name="viewport" content="width=980">';
    ensureMobileViewport(document);
    const metas = document.querySelectorAll<HTMLMetaElement>('meta[name="viewport"]');
    expect(metas.length).toBe(1);
    expect(metas[0].content).toContain('width=device-width');
    expect(metas[0].content).toContain('initial-scale=1.0');
  });

  it('blocks Xiaohongshu app-launch schemes while allowing normal web URLs', () => {
    expect(isBlockedAppUrl('xhsdiscover://item/12345')).toBe(true);
    expect(isBlockedAppUrl('xhs://home')).toBe(true);
    expect(isBlockedAppUrl('intent://open#Intent;end')).toBe(true);
    expect(isBlockedAppUrl('https://www.xiaohongshu.com/download')).toBe(true);
    expect(isBlockedAppUrl('https://www.xiaohongshu.com/explore')).toBe(false);
    expect(isBlockedAppUrl('/search_result?keyword=test')).toBe(false);
  });

  it('extracts watermark-free high-res image URLs from Xiaohongshu CDN', () => {
    expect(
      extractCleanImageUrl(
        'https://sns-webpic-qc.xhscdn.com/20260101/abc123!nd_dft_wlteh_webp_3'
      )
    ).toBe('https://sns-webpic-qc.xhscdn.com/20260101/abc123');

    expect(
      extractCleanImageUrl(
        'https://sns-img-hw.xhscdn.com/1000g008/photo?imageView2/2/w/1080/format/jpg'
      )
    ).toBe('https://sns-img-hw.xhscdn.com/1000g008/photo');

    expect(extractCleanImageUrl('https://example.com/pic.jpg?foo=1')).toBe(
      'https://example.com/pic.jpg?foo=1'
    );
  });

  it('detects active bottom navigation tab and pull-to-refresh safety', () => {
    expect(detectActiveTab('/explore')).toBe('explore');
    expect(detectActiveTab('/search_result')).toBe('search');
    expect(detectActiveTab('/notification')).toBe('notification');
    expect(detectActiveTab('/user/profile/123')).toBe('me');

    expect(canPullToRefresh(document)).toBe(true);
    document.body.innerHTML = '<div class="note-detail-mask"></div>';
    expect(canPullToRefresh(document)).toBe(false);
  });

  it('injects core styles, applies document attributes, and mounts interactive Aa drawer', () => {
    injectCoreStyles(document);
    expect(document.getElementById(CORE_STYLE_ID)).not.toBeNull();

    applySettingsToDocument(
      { ...DEFAULT_SETTINGS, fontScale: 135, hideRedDots: true },
      'sepia',
      document
    );
    expect(document.documentElement.style.getPropertyValue('--hsz-font-scale')).toBe('1.35');
    expect(document.documentElement.dataset.hszTheme).toBe('sepia');
    expect(document.documentElement.dataset.hszHideRedDots).toBe('1');

    const onChange = vi.fn();
    const ui = mountHongShuZhuUi(DEFAULT_SETTINGS, 'light', onChange);
    const host = document.getElementById(UI_HOST_ID);
    expect(host).not.toBeNull();
    expect(ui.isDrawerOpen()).toBe(false);

    const appearanceTab = host!.shadowRoot!.querySelector<HTMLButtonElement>('[data-tab="appearance"]')!;
    const noteAaBtn = host!.shadowRoot!.querySelector<HTMLButtonElement>('.hsz-note-aa-btn')!;

    // On feed page: bottom 5th tab opens drawer; note-view floating Aa button stays hidden
    expect(noteAaBtn.classList.contains('visible')).toBe(false);
    appearanceTab.click();
    expect(ui.isDrawerOpen()).toBe(true);

    const sepiaBtn = host!.shadowRoot!.querySelector<HTMLButtonElement>('[data-theme-opt="sepia"]')!;
    sepiaBtn.click();
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ theme: 'sepia' }));

    ui.closeDrawer();
    expect(ui.isDrawerOpen()).toBe(false);

    // When a note modal opens: bottom nav hides and bottom-right translucent Aa button appears
    document.body.insertAdjacentHTML('beforeend', '<div class="note-detail-mask"><div id="noteContainer"></div></div>');
    ui.updateRouteState();
    expect(noteAaBtn.classList.contains('visible')).toBe(true);
    noteAaBtn.click();
    expect(ui.isDrawerOpen()).toBe(true);
    ui.closeDrawer();
  });

  it('handles native back button hierarchy (Aa drawer -> login modal -> note modal -> fallback)', () => {
    window.__HSZ_INITIALIZED__ = false;
    window.__HSZ_RUNTIME__ = undefined;
    initHongShuZhu();
    // Simulate repeated WebView evaluateJavascript re-invocation (must NOT desync drawer state)
    initHongShuZhu();

    expect(typeof window.__HSZ_HANDLE_BACK__).toBe('function');
    expect(typeof window.__HSZ_CAN_PULL_REFRESH__).toBe('function');

    // Open Aa drawer -> Back closes drawer first
    window.__HSZ_OPEN_SETTINGS__?.();
    expect(window.__HSZ_CAN_PULL_REFRESH__?.()).toBe(false);
    expect(window.__HSZ_HANDLE_BACK__?.()).toBe(true);

    // Simulate open login modal -> Back clicks close icon
    const loginContainer = document.createElement('div');
    loginContainer.className = 'login-container';
    const loginClose = document.createElement('button');
    loginClose.className = 'icon-btn-wrapper';
    let loginClosed = false;
    loginClose.addEventListener('click', () => {
      loginClosed = true;
      loginContainer.remove();
    });
    loginContainer.appendChild(loginClose);
    document.body.appendChild(loginContainer);

    expect(window.__HSZ_CAN_PULL_REFRESH__?.()).toBe(false);
    expect(window.__HSZ_HANDLE_BACK__?.()).toBe(true);
    expect(loginClosed).toBe(true);

    // Simulate open note modal -> Back clicks close button
    const mask = document.createElement('div');
    mask.className = 'note-detail-mask';
    const noteContainer = document.createElement('div');
    noteContainer.id = 'noteContainer';
    const closeBtn = document.createElement('button');
    closeBtn.className = 'close-circle';
    let closed = false;
    closeBtn.addEventListener('click', () => {
      closed = true;
      mask.remove();
    });
    mask.append(noteContainer, closeBtn);
    document.body.appendChild(mask);

    expect(window.__HSZ_CAN_PULL_REFRESH__?.()).toBe(false);
    expect(window.__HSZ_HANDLE_BACK__?.()).toBe(true);
    expect(closed).toBe(true);

    // Nothing left open -> returns false so Android handles WebView back/exit
    expect(window.__HSZ_HANDLE_BACK__?.()).toBe(false);
    expect(window.__HSZ_CAN_PULL_REFRESH__?.()).toBe(true);
  });

  it('opens zoomable full-screen lightbox for comment images while ignoring avatars and emojis', () => {
    window.__HSZ_INITIALIZED__ = false;
    window.__HSZ_RUNTIME__ = undefined;
    initHongShuZhu();

    document.body.innerHTML = `
      <div class="comments-container">
        <div class="comment-item">
          <div class="avatar">
            <img class="avatar-img" src="https://sns-avatar-qc.xhscdn.com/avatar/u1.jpg" />
          </div>
          <div class="content">
            很好看 <img class="note-content-emoji" src="https://fe-static.xhscdn.com/emoji/smile.png" />
          </div>
          <div class="comment-picture">
            <img class="pic" src="https://sns-webpic-qc.xhscdn.com/comment/pic1!nd_prv_wlteh_webp_3" />
          </div>
        </div>
      </div>
    `;

    const avatarImg = document.querySelector<HTMLImageElement>('.avatar-img')!;
    const emojiImg = document.querySelector<HTMLImageElement>('.note-content-emoji')!;
    const commentPic = document.querySelector<HTMLImageElement>('.comment-picture .pic')!;

    expect(findCommentPreviewImage(avatarImg)).toBeNull();
    expect(findCommentPreviewImage(emojiImg)).toBeNull();

    const matched = findCommentPreviewImage(commentPic);
    expect(matched).not.toBeNull();
    expect(matched!.cleanUrl).toBe('https://sns-webpic-qc.xhscdn.com/comment/pic1');

    // Simulate tapping comment image -> lightbox opens and Back button closes lightbox first
    commentPic.click();
    const lbHost = document.getElementById(LIGHTBOX_HOST_ID);
    expect(lbHost).not.toBeNull();
    const overlay = lbHost!.shadowRoot!.querySelector('.lb-overlay')!;
    expect(overlay.classList.contains('open')).toBe(true);
    expect(window.__HSZ_CAN_PULL_REFRESH__?.()).toBe(false);

    expect(window.__HSZ_HANDLE_BACK__?.()).toBe(true);
    expect(overlay.classList.contains('open')).toBe(false);
  });
});
