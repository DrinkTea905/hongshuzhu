export type NavTabId = 'explore' | 'search' | 'notification' | 'me';

export function detectActiveTab(pathname: string = window.location.pathname): NavTabId {
  if (pathname.startsWith('/search_result')) {
    return 'search';
  }
  if (pathname.startsWith('/notification')) {
    return 'notification';
  }
  if (pathname.startsWith('/user/profile')) {
    return 'me';
  }
  return 'explore';
}

export function isNoteModalOpen(doc: Document = document): boolean {
  const mask = doc.querySelector<HTMLElement>('.note-detail-mask');
  if (mask && mask.offsetParent !== null) {
    return true;
  }
  const container = doc.querySelector<HTMLElement>('.note-detail-mask #noteContainer');
  return Boolean(container);
}

export function closeNoteModal(doc: Document = document): boolean {
  const closeBtn = doc.querySelector<HTMLElement>(
    '.note-detail-mask .close-circle, .note-detail-mask .close-box, .note-detail-mask [class*="close"]'
  );
  if (closeBtn) {
    closeBtn.click();
    return true;
  }
  if (isNoteModalOpen(doc)) {
    window.history.back();
    return true;
  }
  return false;
}

export function navigateToTab(tab: NavTabId, doc: Document = document): void {
  // Always dismiss open note modal first when switching tabs
  if (isNoteModalOpen(doc)) {
    closeNoteModal(doc);
  }

  switch (tab) {
    case 'explore': {
      const nativeLink = doc.querySelector<HTMLAnchorElement>(
        '.side-bar a[href="/explore"], a[href="/explore"]'
      );
      if (nativeLink && window.location.pathname !== '/explore') {
        nativeLink.click();
      } else if (window.location.pathname === '/explore') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        window.location.href = '/explore';
      }
      break;
    }
    case 'search': {
      const input = doc.querySelector<HTMLInputElement>(
        '#search-input, #search-input-in-feeds, input[type="search"]'
      );
      if (input) {
        input.scrollIntoView({ block: 'center', behavior: 'smooth' });
        input.focus();
      } else {
        window.location.href = '/explore';
      }
      break;
    }
    case 'notification': {
      const nativeLink = doc.querySelector<HTMLAnchorElement>(
        '.side-bar a[href="/notification"], a[href="/notification"]'
      );
      if (nativeLink) {
        nativeLink.click();
      } else {
        window.location.href = '/notification';
      }
      break;
    }
    case 'me': {
      // Logged-in profile link inside Xiaohongshu sidebar
      const profileLink = doc.querySelector<HTMLAnchorElement>(
        '.side-bar .user a.link-wrapper[href*="/user/profile"], a[href^="/user/profile/"]'
      );
      if (profileLink) {
        profileLink.click();
        return;
      }
      // If not logged in yet, trigger native login button so SMS login modal opens cleanly
      const loginBtn = doc.querySelector<HTMLElement>(
        '#login-btn, .side-bar .login-btn, button.login-btn'
      );
      if (loginBtn) {
        loginBtn.click();
        return;
      }
      window.location.href = '/explore';
      break;
    }
  }
}

/**
 * Checks whether the current active scroll container is at scrollTop === 0,
 * preventing Android SwipeRefreshLayout from hijacking upward scrolls inside note views.
 */
export function canPullToRefresh(doc: Document = document): boolean {
  const modalMask = doc.querySelector<HTMLElement>('.note-detail-mask');
  if (modalMask) {
    return false;
  }
  const scrollTop =
    window.scrollY || doc.documentElement?.scrollTop || doc.body?.scrollTop || 0;
  return scrollTop <= 2;
}
