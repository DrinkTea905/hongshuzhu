const SPEED_STEPS = [1, 1.25, 1.5, 2] as const;

export const LIGHTBOX_HOST_ID = 'hsz-lightbox-root';

/**
 * Normalizes a Xiaohongshu CDN image URL to fetch the cleanest, highest-resolution version
 * without watermark suffixes or aggressive thumbnail transforms.
 */
export function extractCleanImageUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  let url = rawUrl.trim();
  if (url.startsWith('//')) {
    url = `https:${url}`;
  }

  try {
    const parsed = new URL(url);
    const isXhsCdn =
      parsed.hostname.includes('xhscdn.com') || parsed.hostname.includes('xiaohongshu.com');
    if (!isXhsCdn) {
      return url;
    }

    // Strip query-based imageView2 / watermark / resize parameters
    if (
      parsed.search.includes('imageView2') ||
      parsed.search.includes('imageMogr2') ||
      parsed.search.includes('watermark')
    ) {
      parsed.search = '';
    }

    // Strip Xiaohongshu style suffix after '!' (e.g., !nd_dft_wlteh_webp_3 or !nd_prv_wlteh_jpg_3)
    const bangIndex = parsed.pathname.indexOf('!');
    if (bangIndex !== -1) {
      parsed.pathname = parsed.pathname.slice(0, bangIndex);
    }

    return parsed.toString();
  } catch {
    return url;
  }
}

export function triggerImageSave(imageUrl: string, showToast: (msg: string) => void): void {
  const cleanUrl = extractCleanImageUrl(imageUrl);
  if (!cleanUrl) return;

  if (window.HszBridge && typeof window.HszBridge.saveImage === 'function') {
    window.HszBridge.saveImage(cleanUrl);
    return;
  }

  // Fallback for Userscript / Mobile browser: download or open original image
  const link = document.createElement('a');
  link.href = cleanUrl;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.download = `hongshuzhu-${Date.now()}.jpg`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  showToast('已触发原图保存 / 新窗口打开');
}

/**
 * Finds a previewable image inside a comment item when the user taps a comment image thumbnail,
 * strictly excluding user avatars and small inline emojis.
 */
export function findCommentPreviewImage(target: HTMLElement | null): {
  rawUrl: string;
  cleanUrl: string;
} | null {
  if (!target) return null;

  const commentRoot = target.closest(
    '.comments-container, .comment-item, .parent-comment, .sub-comment, .list-container'
  );
  if (!commentRoot) return null;

  // Exclude avatars, profile links, and inline emoji images
  if (
    target.closest(
      '.avatar, .avatar-item, .reds-avatar, .author-avatar, .author, a[href*="/user/profile"], [class*="emoji"], .like-wrapper, .reply'
    )
  ) {
    return null;
  }

  let img: HTMLImageElement | null = null;
  if (target.tagName === 'IMG') {
    img = target as HTMLImageElement;
  } else {
    const picWrapper = target.closest(
      '.comment-picture, .pictures, .picture, .comment-img, .img-container, .image-box, [class*="picture"]'
    );
    if (picWrapper) {
      img = picWrapper.querySelector('img');
    }
  }

  if (!img) return null;

  // Double-check the resolved <img> itself isn't an avatar or emoji
  if (
    img.closest('.avatar, .avatar-item, .reds-avatar, .author, a[href*="/user/profile"]') ||
    /emoji|avatar/i.test(img.className || '') ||
    /emoji/i.test(img.src || '')
  ) {
    return null;
  }

  // Ignore tiny decorative icons (when layout dimensions are available)
  const rect = img.getBoundingClientRect();
  if (rect.width > 0 && rect.height > 0 && (rect.width < 44 || rect.height < 44)) {
    return null;
  }

  const rawUrl = img.currentSrc || img.src || img.getAttribute('data-src') || '';
  if (!rawUrl || rawUrl.startsWith('data:image/svg')) {
    return null;
  }

  return {
    rawUrl,
    cleanUrl: extractCleanImageUrl(rawUrl) || rawUrl,
  };
}

export interface ImageLightboxController {
  open: (rawUrl: string, cleanUrl?: string) => void;
  close: () => void;
  isOpen: () => boolean;
}

export function createImageLightbox(
  showToast: (msg: string) => void,
  onVisibilityChange?: (open: boolean) => void
): ImageLightboxController {
  let host: HTMLDivElement | null = null;
  let openState = false;
  let currentRawUrl = '';
  let currentCleanUrl = '';
  let scale = 1;
  let translateX = 0;
  let translateY = 0;

  // Touch gesture state
  let pinchStartDist = 0;
  let pinchStartScale = 1;
  let panStartX = 0;
  let panStartY = 0;
  let panOriginX = 0;
  let panOriginY = 0;
  let isPanning = false;
  let lastTapAt = 0;

  let imgEl: HTMLImageElement | null = null;
  let zoomBtnEl: HTMLButtonElement | null = null;
  let overlayEl: HTMLDivElement | null = null;

  const applyTransform = () => {
    if (!imgEl) return;
    if (scale <= 1.01) {
      scale = 1;
      translateX = 0;
      translateY = 0;
    }
    imgEl.style.transform = `translate3d(${translateX}px, ${translateY}px, 0) scale(${scale.toFixed(3)})`;
    if (zoomBtnEl) {
      zoomBtnEl.textContent = scale > 1.1 ? '还原' : '放大';
    }
  };

  const ensureMounted = () => {
    if (host && document.getElementById(LIGHTBOX_HOST_ID)) {
      return;
    }
    document.getElementById(LIGHTBOX_HOST_ID)?.remove();

    host = document.createElement('div');
    host.id = LIGHTBOX_HOST_ID;
    const shadow = host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = /* css */ `
      :host { all: initial; font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif; }
      .lb-overlay {
        position: fixed;
        inset: 0;
        z-index: 13000;
        background: rgba(0, 0, 0, 0.94);
        display: none;
        align-items: center;
        justify-content: center;
        overflow: hidden;
        touch-action: none;
        user-select: none;
        -webkit-user-select: none;
      }
      .lb-overlay.open {
        display: flex;
      }
      .lb-img {
        max-width: 96vw;
        max-height: 86dvh;
        object-fit: contain;
        border-radius: 4px;
        will-change: transform;
        transition: transform 0.14s ease-out;
        touch-action: none;
      }
      .lb-img.dragging {
        transition: none;
      }
      .lb-close {
        position: fixed;
        top: calc(14px + env(safe-area-inset-top, 0px));
        left: 14px;
        width: 38px;
        height: 38px;
        border-radius: 999px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(30, 30, 36, 0.72);
        color: #fff;
        font-size: 20px;
        line-height: 1;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        cursor: pointer;
        backdrop-filter: blur(8px);
      }
      .lb-toolbar {
        position: fixed;
        left: 16px;
        right: 16px;
        bottom: calc(18px + env(safe-area-inset-bottom, 0px));
        display: flex;
        align-items: center;
        justify-content: space-between;
        pointer-events: none;
      }
      .lb-hint {
        color: rgba(255, 255, 255, 0.72);
        font-size: 12px;
      }
      .lb-actions {
        display: flex;
        gap: 10px;
        pointer-events: auto;
      }
      .lb-btn {
        border: 1px solid rgba(255, 255, 255, 0.22);
        background: rgba(30, 30, 36, 0.76);
        color: #fff;
        border-radius: 999px;
        padding: 7px 14px;
        font-size: 13px;
        font-weight: 600;
        cursor: pointer;
        backdrop-filter: blur(8px);
      }
      .lb-btn-primary {
        background: #ff2442;
        border-color: #ff2442;
      }
    `;

    overlayEl = document.createElement('div');
    overlayEl.className = 'lb-overlay';
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.setAttribute('aria-modal', 'true');
    overlayEl.setAttribute('aria-label', '评论大图预览');

    overlayEl.innerHTML = `
      <img class="lb-img" alt="评论图片预览" />
      <button type="button" class="lb-close" aria-label="关闭预览">×</button>
      <div class="lb-toolbar">
        <span class="lb-hint">双指或双击缩放</span>
        <div class="lb-actions">
          <button type="button" class="lb-btn" data-role="zoom">放大</button>
          <button type="button" class="lb-btn lb-btn-primary" data-role="save">保存原图</button>
        </div>
      </div>
    `;

    shadow.append(style, overlayEl);
    (document.body || document.documentElement).appendChild(host);

    imgEl = overlayEl.querySelector<HTMLImageElement>('.lb-img')!;
    zoomBtnEl = overlayEl.querySelector<HTMLButtonElement>('[data-role="zoom"]')!;
    const closeBtn = overlayEl.querySelector<HTMLButtonElement>('.lb-close')!;
    const saveBtn = overlayEl.querySelector<HTMLButtonElement>('[data-role="save"]')!;

    // Automatic fallback if cleaned CDN URL without style suffix fails to load
    imgEl.addEventListener('error', () => {
      if (imgEl && currentRawUrl && imgEl.src !== currentRawUrl) {
        imgEl.src = currentRawUrl;
      }
    });

    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      close();
    });

    zoomBtnEl.addEventListener('click', (e) => {
      e.stopPropagation();
      if (scale > 1.1) {
        scale = 1;
        translateX = 0;
        translateY = 0;
      } else {
        scale = 2.2;
        translateX = 0;
        translateY = 0;
      }
      applyTransform();
    });

    saveBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const targetUrl = imgEl?.currentSrc || currentCleanUrl || currentRawUrl;
      if (targetUrl) {
        showToast('正在保存高清原图…');
        triggerImageSave(targetUrl, showToast);
      }
    });

    overlayEl.addEventListener('click', (e) => {
      if (e.target === overlayEl) {
        close();
      }
    });

    // Double-tap to zoom on image
    imgEl.addEventListener('click', (e) => {
      e.stopPropagation();
      const now = Date.now();
      if (now - lastTapAt < 280) {
        scale = scale > 1.1 ? 1 : 2.2;
        translateX = 0;
        translateY = 0;
        applyTransform();
        lastTapAt = 0;
      } else {
        lastTapAt = now;
      }
    });

    // Pinch-to-zoom & pan gestures
    overlayEl.addEventListener(
      'touchstart',
      (e) => {
        if (!imgEl) return;
        if (e.touches.length === 2) {
          isPanning = false;
          imgEl.classList.add('dragging');
          pinchStartDist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          pinchStartScale = scale;
        } else if (e.touches.length === 1 && scale > 1.05) {
          isPanning = true;
          imgEl.classList.add('dragging');
          panStartX = e.touches[0].clientX;
          panStartY = e.touches[0].clientY;
          panOriginX = translateX;
          panOriginY = translateY;
        }
      },
      { passive: true }
    );

    overlayEl.addEventListener(
      'touchmove',
      (e) => {
        if (!imgEl) return;
        if (e.touches.length === 2 && pinchStartDist > 0) {
          const dist = Math.hypot(
            e.touches[0].clientX - e.touches[1].clientX,
            e.touches[0].clientY - e.touches[1].clientY
          );
          scale = Math.min(4, Math.max(1, pinchStartScale * (dist / pinchStartDist)));
          applyTransform();
        } else if (e.touches.length === 1 && isPanning && scale > 1.05) {
          translateX = panOriginX + (e.touches[0].clientX - panStartX);
          translateY = panOriginY + (e.touches[0].clientY - panStartY);
          applyTransform();
        }
      },
      { passive: true }
    );

    const endGesture = () => {
      pinchStartDist = 0;
      isPanning = false;
      imgEl?.classList.remove('dragging');
    };
    overlayEl.addEventListener('touchend', endGesture, { passive: true });
    overlayEl.addEventListener('touchcancel', endGesture, { passive: true });
  };

  const open = (rawUrl: string, cleanUrl?: string) => {
    if (!rawUrl) return;
    ensureMounted();
    currentRawUrl = rawUrl;
    currentCleanUrl = cleanUrl || extractCleanImageUrl(rawUrl) || rawUrl;
    scale = 1;
    translateX = 0;
    translateY = 0;
    if (imgEl) {
      imgEl.src = currentCleanUrl;
      applyTransform();
    }
    overlayEl?.classList.add('open');
    openState = true;
    onVisibilityChange?.(true);
  };

  const close = () => {
    if (!openState) return;
    overlayEl?.classList.remove('open');
    openState = false;
    scale = 1;
    translateX = 0;
    translateY = 0;
    applyTransform();
    onVisibilityChange?.(false);
  };

  return {
    open,
    close,
    isOpen: () => openState,
  };
}

/**
 * Installs:
 * 1) Full-screen zoomable lightbox on comment image tap (with HD original + save + pinch/double-tap zoom)
 * 2) Long-press (550ms) detection on images inside note detail views to save original images
 * 3) Discreet playback speed pill & fullscreen trigger on HTML5 <video> elements
 */
export function installMediaEnhancements(
  showToast: (msg: string) => void,
  onLightboxChange?: (open: boolean) => void
): {
  scanVideos: () => void;
  lightbox: ImageLightboxController;
} {
  const lightbox = createImageLightbox(showToast, onLightboxChange);

  // Tap comment image -> open full-screen zoomable HD lightbox
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target as HTMLElement | null;
      const found = findCommentPreviewImage(target);
      if (!found) return;

      event.preventDefault();
      event.stopPropagation();
      event.stopImmediatePropagation();
      lightbox.open(found.rawUrl, found.cleanUrl);
    },
    true
  );

  let pressTimer: number | null = null;
  let startX = 0;
  let startY = 0;
  let activeImg: HTMLImageElement | null = null;

  const clearPress = () => {
    if (pressTimer !== null) {
      window.clearTimeout(pressTimer);
      pressTimer = null;
    }
    activeImg = null;
  };

  document.addEventListener(
    'touchstart',
    (event) => {
      if (event.touches.length !== 1 || lightbox.isOpen()) {
        clearPress();
        return;
      }
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const img = target.closest(
        '.note-detail-mask img, #noteContainer img, .media-container img, .swiper-slide img'
      ) as HTMLImageElement | null;
      if (!img) return;
      const rect = img.getBoundingClientRect();
      if (rect.width < 120 || rect.height < 120) return;

      const touch = event.touches[0];
      startX = touch.clientX;
      startY = touch.clientY;
      activeImg = img;

      pressTimer = window.setTimeout(() => {
        if (!activeImg) return;
        const src = activeImg.currentSrc || activeImg.src;
        if (src) {
          showToast('正在保存高清原图…');
          triggerImageSave(src, showToast);
        }
        clearPress();
      }, 550);
    },
    { passive: true }
  );

  document.addEventListener(
    'touchmove',
    (event) => {
      if (pressTimer === null || event.touches.length !== 1) return;
      const touch = event.touches[0];
      if (Math.hypot(touch.clientX - startX, touch.clientY - startY) > 12) {
        clearPress();
      }
    },
    { passive: true }
  );

  document.addEventListener('touchend', clearPress, { passive: true });
  document.addEventListener('touchcancel', clearPress, { passive: true });

  const attachVideoControls = (video: HTMLVideoElement) => {
    if (video.dataset.hszVideoEnhanced === '1') return;
    video.dataset.hszVideoEnhanced = '1';
    video.setAttribute('playsinline', '');
    video.setAttribute('webkit-playsinline', '');

    const parent = video.parentElement;
    if (!parent) return;
    if (window.getComputedStyle(parent).position === 'static') {
      parent.style.position = 'relative';
    }

    const bar = document.createElement('div');
    bar.className = 'hsz-video-tools';
    bar.style.cssText =
      'position:absolute;right:12px;top:12px;z-index:20;display:flex;gap:8px;align-items:center;';

    const speedBtn = document.createElement('button');
    speedBtn.type = 'button';
    speedBtn.className = 'hsz-video-pill';
    speedBtn.textContent = '1.0x';
    speedBtn.style.cssText =
      'border:none;border-radius:999px;padding:4px 10px;font-size:12px;font-weight:600;' +
      'background:rgba(15,15,18,0.68);color:#fff;backdrop-filter:blur(6px);cursor:pointer;';

    let speedIdx = 0;
    speedBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      speedIdx = (speedIdx + 1) % SPEED_STEPS.length;
      const rate = SPEED_STEPS[speedIdx];
      video.playbackRate = rate;
      speedBtn.textContent = `${rate.toFixed(rate % 1 === 0 ? 1 : 2).replace(/0$/, '')}x`;
      showToast(`视频倍速 ${speedBtn.textContent}`);
    });

    const fsBtn = document.createElement('button');
    fsBtn.type = 'button';
    fsBtn.className = 'hsz-video-pill';
    fsBtn.textContent = '全屏';
    fsBtn.style.cssText = speedBtn.style.cssText;
    fsBtn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (document.fullscreenElement) {
        void document.exitFullscreen?.();
      } else if (typeof video.requestFullscreen === 'function') {
        void video.requestFullscreen();
      } else {
        const webkitVideo = video as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
        webkitVideo.webkitEnterFullscreen?.();
      }
    });

    bar.append(speedBtn, fsBtn);
    parent.appendChild(bar);
  };

  const scanVideos = () => {
    const videos = document.querySelectorAll<HTMLVideoElement>('video');
    videos.forEach(attachVideoControls);
  };

  return { scanVideos, lightbox };
}
