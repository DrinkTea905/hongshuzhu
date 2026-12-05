import pkg from '../package.json';
import { installInterceptors } from './interceptors';
import { installMediaEnhancements, type ImageLightboxController } from './media';
import {
  canPullToRefresh,
  closeLoginModal,
  closeNoteModal,
  isLoginModalOpen,
  isNoteModalOpen,
} from './navigation';
import { loadSettings, resolveTheme, saveSettings } from './storage';
import { applySettingsToDocument, CORE_STYLE_ID, injectCoreStyles } from './styles';
import type { HszSettings } from './types';
import { mountHongShuZhuUi, UI_HOST_ID, type HszUiController } from './ui';
import { ensureMobileViewport } from './viewport';

let cachedSettings: HszSettings | null = null;
let uiController: HszUiController | null = null;
let listenersInstalled = false;
let observerStarted = false;
let mediaController: { scanVideos: () => void; lightbox: ImageLightboxController } | null = null;

function showToast(msg: string): void {
  if (uiController) {
    uiController.showToast(msg);
  } else {
    window.HszBridge?.showToast?.(msg);
  }
}

function applyAll(nextSettings: HszSettings, persist: boolean): void {
  cachedSettings = persist ? saveSettings(nextSettings) : nextSettings;
  const resolvedTheme = resolveTheme(cachedSettings.theme);
  applySettingsToDocument(cachedSettings, resolvedTheme);
  uiController?.updateSettings(cachedSettings, resolvedTheme);
  window.HszBridge?.onThemeChanged?.(resolvedTheme);
}

function ensureDomMounted(): void {
  if (!document.documentElement) {
    return;
  }

  if (!cachedSettings) {
    cachedSettings = loadSettings();
  }

  ensureMobileViewport();
  injectCoreStyles();
  applyAll(cachedSettings, false);

  if (!document.body) {
    return;
  }

  // Re-mount Shadow DOM UI if Vue SSR hydration wiped or replaced body children
  if (!uiController || !document.getElementById(UI_HOST_ID)) {
    uiController = mountHongShuZhuUi(
      cachedSettings,
      resolveTheme(cachedSettings.theme),
      (next) => applyAll(next, true)
    );
    window.HszBridge?.notifyCoreReady?.(pkg.version);
    // eslint-disable-next-line no-console
    console.log(`[HSZ] UI mounted (v${pkg.version})`);
  } else {
    window.HszBridge?.notifyCoreReady?.(pkg.version);
  }

  mediaController?.scanVideos();
  uiController.updateRouteState();

  if (!observerStarted) {
    observerStarted = true;
    let rafScheduled = false;
    const observer = new MutationObserver(() => {
      if (rafScheduled) return;
      rafScheduled = true;
      window.requestAnimationFrame(() => {
        rafScheduled = false;
        ensureMobileViewport();
        if (!document.getElementById(CORE_STYLE_ID)) {
          injectCoreStyles();
        }
        if (document.body && !document.getElementById(UI_HOST_ID) && cachedSettings) {
          uiController = mountHongShuZhuUi(
            cachedSettings,
            resolveTheme(cachedSettings.theme),
            (next) => applyAll(next, true)
          );
        }
        mediaController?.scanVideos();
        uiController?.updateRouteState();
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
  }
}

export function initHongShuZhu(): void {
  // Reuse the single active runtime across repeated WebView evaluateJavascript calls
  if (window.__HSZ_RUNTIME__) {
    window.__HSZ_RUNTIME__.ensureDomMounted();
    return;
  }

  window.__HSZ_RUNTIME__ = { ensureDomMounted };
  window.__HSZ_INITIALIZED__ = true;

  if (!listenersInstalled) {
    listenersInstalled = true;
    cachedSettings = loadSettings();

    installInterceptors(() => {
      showToast('红薯猪已拦截跳转官方 App');
    });
    mediaController = installMediaEnhancements(showToast, (isLightboxOpen) => {
      if (isLightboxOpen) {
        window.HszBridge?.setPullRefreshEnabled?.(false);
      } else {
        uiController?.updateRouteState();
      }
    });

    const wrapHistory = (method: 'pushState' | 'replaceState') => {
      const orig = window.history[method];
      window.history[method] = function wrappedHistory(...args) {
        const result = orig.apply(this, args);
        window.setTimeout(() => uiController?.updateRouteState(), 60);
        return result;
      };
    };
    wrapHistory('pushState');
    wrapHistory('replaceState');
    window.addEventListener('popstate', () => {
      window.setTimeout(() => uiController?.updateRouteState(), 60);
    });

    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onSchemeChange = () => {
        if (cachedSettings && cachedSettings.theme === 'system') {
          applyAll(cachedSettings, false);
        }
      };
      if (typeof mq.addEventListener === 'function') {
        mq.addEventListener('change', onSchemeChange);
      }
    }

    // Native Android WebView hooks (hardware Back priority & pull-to-refresh safety)
    window.__HSZ_HANDLE_BACK__ = () => {
      if (mediaController?.lightbox.isOpen()) {
        mediaController.lightbox.close();
        return true;
      }
      if (uiController?.isDrawerOpen()) {
        uiController.closeDrawer();
        return true;
      }
      if (isLoginModalOpen()) {
        return closeLoginModal();
      }
      if (isNoteModalOpen()) {
        return closeNoteModal();
      }
      return false;
    };

    window.__HSZ_CAN_PULL_REFRESH__ = () => {
      if (mediaController?.lightbox.isOpen() || uiController?.isDrawerOpen()) {
        return false;
      }
      return canPullToRefresh();
    };

    window.__HSZ_OPEN_SETTINGS__ = () => {
      uiController?.openDrawer();
    };
  }

  // Wait cleanly when Android addDocumentStartJavaScript runs before <html>/<body> exist
  if (!document.documentElement || document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ensureDomMounted, { once: true });
    window.addEventListener('load', ensureDomMounted, { once: true });
  }

  ensureDomMounted();
}

const isTestEnv =
  typeof globalThis !== 'undefined' &&
  Boolean((globalThis as { __vitest_worker__?: unknown }).__vitest_worker__);

if (
  !isTestEnv &&
  typeof window !== 'undefined' &&
  typeof document !== 'undefined' &&
  /(^|\.)xiaohongshu\.com$/i.test(window.location.hostname)
) {
  initHongShuZhu();
}
