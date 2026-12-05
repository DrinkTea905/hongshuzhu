const SPEED_STEPS = [1, 1.25, 1.5, 2] as const;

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
 * Installs long-press (550ms) detection on images inside note detail views to save original images,
 * and enhances HTML5 <video> elements with a discreet playback speed pill & fullscreen support.
 */
export function installMediaEnhancements(showToast: (msg: string) => void): {
  scanVideos: () => void;
} {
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
      if (event.touches.length !== 1) {
        clearPress();
        return;
      }
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const img = target.closest(
        '.note-detail-mask img, #noteContainer img, .media-container img, .swiper-slide img'
      ) as HTMLImageElement | null;
      if (!img) return;
      // Ignore tiny avatars and icons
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

  return { scanVideos };
}
