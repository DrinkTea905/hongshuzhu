import { installInterceptors } from './interceptors';
import { installMediaEnhancements } from './media';
import { canPullToRefresh, closeNoteModal, isNoteModalOpen } from './navigation';
import { loadSettings, resolveTheme, saveSettings } from './storage';
import { applySettingsToDocument, injectCoreStyles } from './styles';
import type { HszSettings } from './types';
import { mountHongShuZhuUi, type HszUiController } from './ui';
import { ensureMobileViewport } from './viewport';

export function initHongShuZhu(): void {
  if (window.__HSZ_INITIALIZED__) {
    return;
  }
  window.__HSZ_INITIALIZED__ = true;

  let settings: HszSettings = loadSettings();
  let ui: HszUiController | null = null;

  const applyAll = (nextSettings: HszSettings, persist: boolean) => {
    settings = persist ? saveSettings(nextSettings) : nextSettings;
    const resolvedTheme = resolveTheme(settings.theme);
    applySettingsToDocument(settings, resolvedTheme);
    ui?.updateSettings(settings, resolvedTheme);
    window.HszBridge?.onThemeChanged?.(resolvedTheme);
  };

  // Apply viewport & CSS as early as possible (document-start) to prevent FOUC / tiny font flash
  ensureMobileViewport();
  injectCoreStyles();
  applyAll(settings, false);

  const showToast = (msg: string) => {
    if (ui) {
      ui.showToast(msg);
    } else {
      window.HszBridge?.showToast?.(msg);
    }
  };

  installInterceptors(() => {
    showToast('红薯猪已拦截跳转官方 App');
  });

  const media = installMediaEnhancements(showToast);

  const onDomReady = () => {
    ensureMobileViewport();
    injectCoreStyles();

    ui = mountHongShuZhuUi(settings, resolveTheme(settings.theme), (next) => {
      applyAll(next, true);
    });

    media.scanVideos();
    ui.updateRouteState();

    // Debounced MutationObserver for Xiaohongshu Vue SPA transitions (note modals, videos, viewport)
    let rafScheduled = false;
    const observer = new MutationObserver(() => {
      if (rafScheduled) return;
      rafScheduled = true;
      window.requestAnimationFrame(() => {
        rafScheduled = false;
        ensureMobileViewport();
        media.scanVideos();
        ui?.updateRouteState();
      });
    });

    if (document.body) {
      observer.observe(document.body, { childList: true, subtree: true });
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', onDomReady, { once: true });
  } else {
    onDomReady();
  }

  // Listen to SPA history transitions
  const wrapHistory = (method: 'pushState' | 'replaceState') => {
    const orig = window.history[method];
    window.history[method] = function wrappedHistory(...args) {
      const result = orig.apply(this, args);
      window.setTimeout(() => ui?.updateRouteState(), 60);
      return result;
    };
  };
  wrapHistory('pushState');
  wrapHistory('replaceState');
  window.addEventListener('popstate', () => {
    window.setTimeout(() => ui?.updateRouteState(), 60);
  });

  // React to OS dark-mode changes when theme === 'system'
  if (window.matchMedia) {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onSchemeChange = () => {
      if (settings.theme === 'system') {
        applyAll(settings, false);
      }
    };
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onSchemeChange);
    }
  }

  // Expose native Android WebView hooks (hardware back button & pull-to-refresh guard)
  window.__HSZ_HANDLE_BACK__ = () => {
    if (ui?.isDrawerOpen()) {
      ui.closeDrawer();
      return true;
    }
    if (isNoteModalOpen()) {
      return closeNoteModal();
    }
    return false;
  };

  window.__HSZ_CAN_PULL_REFRESH__ = () => {
    if (ui?.isDrawerOpen()) {
      return false;
    }
    return canPullToRefresh();
  };

  window.__HSZ_OPEN_SETTINGS__ = () => {
    ui?.openDrawer();
  };
}

// Auto-bootstrap on Xiaohongshu domains (skipped during Vitest unit tests)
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
