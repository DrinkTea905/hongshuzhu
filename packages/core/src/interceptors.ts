const BLOCKED_SCHEMES = ['xhsdiscover:', 'xhs:', 'intent:', 'market:', 'snssdk:'];

export function isBlockedAppUrl(url: string | null | undefined): boolean {
  if (!url) return false;
  const trimmed = url.trim().toLowerCase();
  if (BLOCKED_SCHEMES.some((scheme) => trimmed.startsWith(scheme))) {
    return true;
  }
  // Intercept Xiaohongshu download / app-deeplink redirect landing pages
  if (
    trimmed.includes('xiaohongshu.com/download') ||
    trimmed.includes('xiaohongshu.com/app') ||
    trimmed.includes('xhslink.com/openapp')
  ) {
    return true;
  }
  return false;
}

export function installInterceptors(onBlockedAppLaunch?: () => void): void {
  // 1. Block anchor clicks attempting to invoke the native Xiaohongshu App or app stores
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const anchor = target.closest('a[href]') as HTMLAnchorElement | null;
      if (anchor && isBlockedAppUrl(anchor.getAttribute('href'))) {
        event.preventDefault();
        event.stopImmediatePropagation();
        onBlockedAppLaunch?.();
        return;
      }

      // Block known "打开App / 下载小红书" CTA buttons without interfering with real nav/login
      const button = target.closest('button, [role="button"], .open-app-btn, .download-btn') as HTMLElement | null;
      if (button) {
        const text = (button.textContent || '').trim();
        if (
          text === '打开App' ||
          text === '打开小红书' ||
          text === '打开 App' ||
          text === '去App内打开' ||
          text === '下载小红书'
        ) {
          event.preventDefault();
          event.stopImmediatePropagation();
          onBlockedAppLaunch?.();
        }
      }
    },
    true
  );

  // 2. Patch window.open to reject blocked app schemes
  const originalOpen = window.open;
  if (typeof originalOpen === 'function') {
    window.open = function patchedOpen(
      url?: string | URL,
      target?: string,
      features?: string
    ): Window | null {
      const urlStr = url ? String(url) : '';
      if (isBlockedAppUrl(urlStr)) {
        onBlockedAppLaunch?.();
        return null;
      }
      return originalOpen.call(window, url, target, features);
    };
  }

  // 3. Unlock copy & text selection on note content and comments
  const unlockEvents = ['copy', 'selectstart'] as const;
  for (const evtName of unlockEvents) {
    document.addEventListener(
      evtName,
      (event) => {
        const target = event.target as HTMLElement | null;
        if (!target) return;
        if (
          target.closest(
            '#detail-title, #detail-desc, .note-content, .comments-container, .comment-item, .desc, .note-text'
          )
        ) {
          event.stopPropagation();
        }
      },
      true
    );
  }
}
