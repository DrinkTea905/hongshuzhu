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

export function isLoginModalOpen(doc: Document = document): boolean {
  const modal = doc.querySelector<HTMLElement>('.login-container, .login-modal');
  if (!modal) return false;
  const style = window.getComputedStyle(modal);
  return style.display !== 'none' && style.visibility !== 'hidden';
}

export function closeLoginModal(doc: Document = document): boolean {
  const closeBtn = doc.querySelector<HTMLElement>(
    '.login-container .icon-btn-wrapper, .login-container .close-button, .login-modal .close-button, .login-container [class*="close"]'
  );
  if (closeBtn) {
    closeBtn.click();
    return true;
  }
  const mask = doc.querySelector<HTMLElement>('.login-modal, .reds-modal');
  if (mask) {
    mask.click();
    return true;
  }
  return false;
}

export function isNoteModalOpen(doc: Document = document): boolean {
  const mask = doc.querySelector<HTMLElement>('.note-detail-mask');
  if (mask) {
    const style = window.getComputedStyle(mask);
    if (style.display !== 'none' && style.visibility !== 'hidden') {
      return true;
    }
  }
  const container = doc.querySelector<HTMLElement>('.note-detail-mask #noteContainer');
  return Boolean(container);
}

export function closeNoteModal(doc: Document = document): boolean {
  const closeBtn = doc.querySelector<HTMLElement>(
    '.note-detail-mask .close-circle, .note-detail-mask .close-box, .note-detail-mask .close-icon, .note-detail-mask [class*="close"]'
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
      // On compact <695px viewports, Xiaohongshu collapses the search input behind a magnifying-glass button
      const searchTrigger = doc.querySelector<HTMLElement>(
        '.min-width-search-icon, .header-container .search-icon, #headerContainer .search-icon'
      );
      const input = doc.querySelector<HTMLInputElement>(
        '#search-input, #search-input-in-feeds, input[type="search"]'
      );
      if (input && input.offsetParent !== null) {
        input.scrollIntoView({ block: 'center', behavior: 'smooth' });
        input.focus();
      } else if (searchTrigger) {
        searchTrigger.click();
        window.setTimeout(() => {
          const revealed = doc.querySelector<HTMLInputElement>(
            '#search-input, #search-input-in-feeds, input[type="search"]'
          );
          revealed?.focus();
        }, 120);
      } else if (input) {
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
      const profileLink = doc.querySelector<HTMLAnchorElement>(
        '.side-bar .user a.link-wrapper[href*="/user/profile"], a[href^="/user/profile/"]'
      );
      if (profileLink) {
        profileLink.click();
        return;
      }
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
 * preventing Android SwipeRefreshLayout from hijacking upward scrolls inside note/login modals.
 */
export function canPullToRefresh(doc: Document = document): boolean {
  if (isLoginModalOpen(doc) || isNoteModalOpen(doc)) {
    return false;
  }
  const scrollTop =
    window.scrollY || doc.documentElement?.scrollTop || doc.body?.scrollTop || 0;
  return scrollTop <= 2;
}
