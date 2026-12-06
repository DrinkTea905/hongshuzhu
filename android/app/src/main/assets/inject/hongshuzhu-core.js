"use strict";
(() => {
  // package.json
  var package_default = {
    name: "@hongshuzhu/core",
    version: "1.1.1",
    private: true,
    type: "module",
    description: "Core mobile layout refactor, typography, themes, and UX enhancements for HongShuZhu (Android WebView + Userscript).",
    scripts: {
      "build:bundle": "esbuild src/index.ts --bundle --format=iife --target=es2020 --charset=utf8 --outfile=dist/hongshuzhu-core.js",
      "build:userscript": "npm run build:bundle && node scripts/emit-targets.mjs --userscript",
      "build:android-assets": "npm run build:bundle && node scripts/emit-targets.mjs --android",
      build: "npm run build:bundle && node scripts/emit-targets.mjs --all",
      typecheck: "tsc --noEmit",
      test: "vitest run"
    },
    devDependencies: {
      esbuild: "^0.25.1",
      jsdom: "^26.0.0",
      typescript: "^5.8.2",
      vitest: "^3.1.1"
    }
  };

  // src/interceptors.ts
  var BLOCKED_SCHEMES = ["xhsdiscover:", "xhs:", "intent:", "market:", "snssdk:"];
  function isBlockedAppUrl(url) {
    if (!url) return false;
    const trimmed = url.trim().toLowerCase();
    if (BLOCKED_SCHEMES.some((scheme) => trimmed.startsWith(scheme))) {
      return true;
    }
    if (trimmed.includes("xiaohongshu.com/download") || trimmed.includes("xiaohongshu.com/app") || trimmed.includes("xhslink.com/openapp")) {
      return true;
    }
    return false;
  }
  function installInterceptors(onBlockedAppLaunch) {
    document.addEventListener(
      "click",
      (event) => {
        const target = event.target;
        if (!target) return;
        const anchor = target.closest("a[href]");
        if (anchor && isBlockedAppUrl(anchor.getAttribute("href"))) {
          event.preventDefault();
          event.stopImmediatePropagation();
          onBlockedAppLaunch?.();
          return;
        }
        const button = target.closest('button, [role="button"], .open-app-btn, .download-btn');
        if (button) {
          const text = (button.textContent || "").trim();
          if (text === "打开App" || text === "打开小红书" || text === "打开 App" || text === "去App内打开" || text === "下载小红书") {
            event.preventDefault();
            event.stopImmediatePropagation();
            onBlockedAppLaunch?.();
          }
        }
      },
      true
    );
    const originalOpen = window.open;
    if (typeof originalOpen === "function") {
      window.open = function patchedOpen(url, target, features) {
        const urlStr = url ? String(url) : "";
        if (isBlockedAppUrl(urlStr)) {
          onBlockedAppLaunch?.();
          return null;
        }
        return originalOpen.call(window, url, target, features);
      };
    }
    const unlockEvents = ["copy", "selectstart"];
    for (const evtName of unlockEvents) {
      document.addEventListener(
        evtName,
        (event) => {
          const target = event.target;
          if (!target) return;
          if (target.closest(
            "#detail-title, #detail-desc, .note-content, .comments-container, .comment-item, .desc, .note-text"
          )) {
            event.stopPropagation();
          }
        },
        true
      );
    }
  }

  // src/media.ts
  var SPEED_STEPS = [1, 1.25, 1.5, 2];
  var LIGHTBOX_HOST_ID = "hsz-lightbox-root";
  function extractCleanImageUrl(rawUrl) {
    if (!rawUrl) return "";
    let url = rawUrl.trim();
    if (url.startsWith("//")) {
      url = `https:${url}`;
    }
    try {
      const parsed = new URL(url);
      const isXhsCdn = parsed.hostname.includes("xhscdn.com") || parsed.hostname.includes("xiaohongshu.com");
      if (!isXhsCdn) {
        return url;
      }
      if (parsed.search.includes("imageView2") || parsed.search.includes("imageMogr2") || parsed.search.includes("watermark")) {
        parsed.search = "";
      }
      const bangIndex = parsed.pathname.indexOf("!");
      if (bangIndex !== -1) {
        parsed.pathname = parsed.pathname.slice(0, bangIndex);
      }
      return parsed.toString();
    } catch {
      return url;
    }
  }
  function triggerImageSave(imageUrl, showToast2) {
    const cleanUrl = extractCleanImageUrl(imageUrl);
    if (!cleanUrl) return;
    if (window.HszBridge && typeof window.HszBridge.saveImage === "function") {
      window.HszBridge.saveImage(cleanUrl);
      return;
    }
    const link = document.createElement("a");
    link.href = cleanUrl;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.download = `hongshuzhu-${Date.now()}.jpg`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showToast2("已触发原图保存 / 新窗口打开");
  }
  function findCommentPreviewImage(target) {
    if (!target) return null;
    const commentRoot = target.closest(
      ".comments-container, .comment-item, .parent-comment, .sub-comment, .list-container"
    );
    if (!commentRoot) return null;
    if (target.closest(
      '.avatar, .avatar-item, .reds-avatar, .author-avatar, .author, a[href*="/user/profile"], [class*="emoji"], .like-wrapper, .reply'
    )) {
      return null;
    }
    let img = null;
    if (target.tagName === "IMG") {
      img = target;
    } else {
      const picWrapper = target.closest(
        '.comment-picture, .pictures, .picture, .comment-img, .img-container, .image-box, [class*="picture"]'
      );
      if (picWrapper) {
        img = picWrapper.querySelector("img");
      }
    }
    if (!img) return null;
    if (img.closest('.avatar, .avatar-item, .reds-avatar, .author, a[href*="/user/profile"]') || /emoji|avatar/i.test(img.className || "") || /emoji/i.test(img.src || "")) {
      return null;
    }
    const rect = img.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0 && (rect.width < 44 || rect.height < 44)) {
      return null;
    }
    const rawUrl = img.currentSrc || img.src || img.getAttribute("data-src") || "";
    if (!rawUrl || rawUrl.startsWith("data:image/svg")) {
      return null;
    }
    return {
      rawUrl,
      cleanUrl: extractCleanImageUrl(rawUrl) || rawUrl
    };
  }
  function createImageLightbox(showToast2, onVisibilityChange) {
    let host = null;
    let openState = false;
    let currentRawUrl = "";
    let currentCleanUrl = "";
    let scale = 1;
    let translateX = 0;
    let translateY = 0;
    let pinchStartDist = 0;
    let pinchStartScale = 1;
    let panStartX = 0;
    let panStartY = 0;
    let panOriginX = 0;
    let panOriginY = 0;
    let isPanning = false;
    let lastTapAt = 0;
    let imgEl = null;
    let zoomBtnEl = null;
    let overlayEl = null;
    const applyTransform = () => {
      if (!imgEl) return;
      if (scale <= 1.01) {
        scale = 1;
        translateX = 0;
        translateY = 0;
      }
      imgEl.style.transform = `translate3d(${translateX}px, ${translateY}px, 0) scale(${scale.toFixed(3)})`;
      if (zoomBtnEl) {
        zoomBtnEl.textContent = scale > 1.1 ? "还原" : "放大";
      }
    };
    const ensureMounted = () => {
      if (host && document.getElementById(LIGHTBOX_HOST_ID)) {
        return;
      }
      document.getElementById(LIGHTBOX_HOST_ID)?.remove();
      host = document.createElement("div");
      host.id = LIGHTBOX_HOST_ID;
      const shadow = host.attachShadow({ mode: "open" });
      const style = document.createElement("style");
      style.textContent = /* css */
      `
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
      overlayEl = document.createElement("div");
      overlayEl.className = "lb-overlay";
      overlayEl.setAttribute("role", "dialog");
      overlayEl.setAttribute("aria-modal", "true");
      overlayEl.setAttribute("aria-label", "评论大图预览");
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
      imgEl = overlayEl.querySelector(".lb-img");
      zoomBtnEl = overlayEl.querySelector('[data-role="zoom"]');
      const closeBtn = overlayEl.querySelector(".lb-close");
      const saveBtn = overlayEl.querySelector('[data-role="save"]');
      imgEl.addEventListener("error", () => {
        if (imgEl && currentRawUrl && imgEl.src !== currentRawUrl) {
          imgEl.src = currentRawUrl;
        }
      });
      closeBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        close();
      });
      zoomBtnEl.addEventListener("click", (e) => {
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
      saveBtn.addEventListener("click", (e) => {
        e.stopPropagation();
        const targetUrl = imgEl?.currentSrc || currentCleanUrl || currentRawUrl;
        if (targetUrl) {
          showToast2("正在保存高清原图…");
          triggerImageSave(targetUrl, showToast2);
        }
      });
      overlayEl.addEventListener("click", (e) => {
        if (e.target === overlayEl) {
          close();
        }
      });
      imgEl.addEventListener("click", (e) => {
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
      overlayEl.addEventListener(
        "touchstart",
        (e) => {
          if (!imgEl) return;
          if (e.touches.length === 2) {
            isPanning = false;
            imgEl.classList.add("dragging");
            pinchStartDist = Math.hypot(
              e.touches[0].clientX - e.touches[1].clientX,
              e.touches[0].clientY - e.touches[1].clientY
            );
            pinchStartScale = scale;
          } else if (e.touches.length === 1 && scale > 1.05) {
            isPanning = true;
            imgEl.classList.add("dragging");
            panStartX = e.touches[0].clientX;
            panStartY = e.touches[0].clientY;
            panOriginX = translateX;
            panOriginY = translateY;
          }
        },
        { passive: true }
      );
      overlayEl.addEventListener(
        "touchmove",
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
        imgEl?.classList.remove("dragging");
      };
      overlayEl.addEventListener("touchend", endGesture, { passive: true });
      overlayEl.addEventListener("touchcancel", endGesture, { passive: true });
    };
    const open = (rawUrl, cleanUrl) => {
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
      overlayEl?.classList.add("open");
      openState = true;
      onVisibilityChange?.(true);
    };
    const close = () => {
      if (!openState) return;
      overlayEl?.classList.remove("open");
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
      isOpen: () => openState
    };
  }
  function installMediaEnhancements(showToast2, onLightboxChange) {
    const lightbox = createImageLightbox(showToast2, onLightboxChange);
    document.addEventListener(
      "click",
      (event) => {
        const target = event.target;
        const found = findCommentPreviewImage(target);
        if (!found) return;
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        lightbox.open(found.rawUrl, found.cleanUrl);
      },
      true
    );
    let pressTimer = null;
    let startX = 0;
    let startY = 0;
    let activeImg = null;
    const clearPress = () => {
      if (pressTimer !== null) {
        window.clearTimeout(pressTimer);
        pressTimer = null;
      }
      activeImg = null;
    };
    document.addEventListener(
      "touchstart",
      (event) => {
        if (event.touches.length !== 1 || lightbox.isOpen()) {
          clearPress();
          return;
        }
        const target = event.target;
        if (!target) return;
        const img = target.closest(
          ".note-detail-mask img, #noteContainer img, .media-container img, .swiper-slide img"
        );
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
            showToast2("正在保存高清原图…");
            triggerImageSave(src, showToast2);
          }
          clearPress();
        }, 550);
      },
      { passive: true }
    );
    document.addEventListener(
      "touchmove",
      (event) => {
        if (pressTimer === null || event.touches.length !== 1) return;
        const touch = event.touches[0];
        if (Math.hypot(touch.clientX - startX, touch.clientY - startY) > 12) {
          clearPress();
        }
      },
      { passive: true }
    );
    document.addEventListener("touchend", clearPress, { passive: true });
    document.addEventListener("touchcancel", clearPress, { passive: true });
    const attachVideoControls = (video) => {
      if (video.dataset.hszVideoEnhanced === "1") return;
      video.dataset.hszVideoEnhanced = "1";
      video.setAttribute("playsinline", "");
      video.setAttribute("webkit-playsinline", "");
      const parent = video.parentElement;
      if (!parent) return;
      if (window.getComputedStyle(parent).position === "static") {
        parent.style.position = "relative";
      }
      const bar = document.createElement("div");
      bar.className = "hsz-video-tools";
      bar.style.cssText = "position:absolute;right:12px;top:12px;z-index:20;display:flex;gap:8px;align-items:center;";
      const speedBtn = document.createElement("button");
      speedBtn.type = "button";
      speedBtn.className = "hsz-video-pill";
      speedBtn.textContent = "1.0x";
      speedBtn.style.cssText = "border:none;border-radius:999px;padding:4px 10px;font-size:12px;font-weight:600;background:rgba(15,15,18,0.68);color:#fff;backdrop-filter:blur(6px);cursor:pointer;";
      let speedIdx = 0;
      speedBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        speedIdx = (speedIdx + 1) % SPEED_STEPS.length;
        const rate = SPEED_STEPS[speedIdx];
        video.playbackRate = rate;
        speedBtn.textContent = `${rate.toFixed(rate % 1 === 0 ? 1 : 2).replace(/0$/, "")}x`;
        showToast2(`视频倍速 ${speedBtn.textContent}`);
      });
      const fsBtn = document.createElement("button");
      fsBtn.type = "button";
      fsBtn.className = "hsz-video-pill";
      fsBtn.textContent = "全屏";
      fsBtn.style.cssText = speedBtn.style.cssText;
      fsBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (document.fullscreenElement) {
          void document.exitFullscreen?.();
        } else if (typeof video.requestFullscreen === "function") {
          void video.requestFullscreen();
        } else {
          const webkitVideo = video;
          webkitVideo.webkitEnterFullscreen?.();
        }
      });
      bar.append(speedBtn, fsBtn);
      parent.appendChild(bar);
    };
    const scanVideos = () => {
      const videos = document.querySelectorAll("video");
      videos.forEach(attachVideoControls);
    };
    return { scanVideos, lightbox };
  }

  // src/navigation.ts
  function detectActiveTab(pathname = window.location.pathname) {
    if (pathname.startsWith("/search_result")) {
      return "search";
    }
    if (pathname.startsWith("/notification")) {
      return "notification";
    }
    if (pathname.startsWith("/user/profile")) {
      return "me";
    }
    return "explore";
  }
  function isLoginModalOpen(doc = document) {
    const modal = doc.querySelector(".login-container, .login-modal");
    if (!modal) return false;
    const style = window.getComputedStyle(modal);
    return style.display !== "none" && style.visibility !== "hidden";
  }
  function closeLoginModal(doc = document) {
    const closeBtn = doc.querySelector(
      '.login-container .icon-btn-wrapper, .login-container .close-button, .login-modal .close-button, .login-container [class*="close"]'
    );
    if (closeBtn) {
      closeBtn.click();
      return true;
    }
    const mask = doc.querySelector(".login-modal, .reds-modal");
    if (mask) {
      mask.click();
      return true;
    }
    return false;
  }
  function isNoteModalOpen(doc = document) {
    const mask = doc.querySelector(".note-detail-mask");
    if (mask) {
      const style = window.getComputedStyle(mask);
      if (style.display !== "none" && style.visibility !== "hidden") {
        return true;
      }
    }
    const container = doc.querySelector(".note-detail-mask #noteContainer");
    return Boolean(container);
  }
  function closeNoteModal(doc = document) {
    const closeBtn = doc.querySelector(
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
  function navigateToTab(tab, doc = document) {
    if (isNoteModalOpen(doc)) {
      closeNoteModal(doc);
    }
    switch (tab) {
      case "explore": {
        const nativeLink = doc.querySelector(
          '.side-bar a[href="/explore"], a[href="/explore"]'
        );
        if (nativeLink && window.location.pathname !== "/explore") {
          nativeLink.click();
        } else if (window.location.pathname === "/explore") {
          window.scrollTo({ top: 0, behavior: "smooth" });
        } else {
          window.location.href = "/explore";
        }
        break;
      }
      case "search": {
        const searchTrigger = doc.querySelector(
          ".min-width-search-icon, .header-container .search-icon, #headerContainer .search-icon"
        );
        const input = doc.querySelector(
          '#search-input, #search-input-in-feeds, input[type="search"]'
        );
        if (input && input.offsetParent !== null) {
          input.scrollIntoView({ block: "center", behavior: "smooth" });
          input.focus();
        } else if (searchTrigger) {
          searchTrigger.click();
          window.setTimeout(() => {
            const revealed = doc.querySelector(
              '#search-input, #search-input-in-feeds, input[type="search"]'
            );
            revealed?.focus();
          }, 120);
        } else if (input) {
          input.focus();
        } else {
          window.location.href = "/explore";
        }
        break;
      }
      case "notification": {
        const nativeLink = doc.querySelector(
          '.side-bar a[href="/notification"], a[href="/notification"]'
        );
        if (nativeLink) {
          nativeLink.click();
        } else {
          window.location.href = "/notification";
        }
        break;
      }
      case "me": {
        const profileLink = doc.querySelector(
          '.side-bar .user a.link-wrapper[href*="/user/profile"], a[href^="/user/profile/"]'
        );
        if (profileLink) {
          profileLink.click();
          return;
        }
        const loginBtn = doc.querySelector(
          "#login-btn, .side-bar .login-btn, button.login-btn"
        );
        if (loginBtn) {
          loginBtn.click();
          return;
        }
        window.location.href = "/explore";
        break;
      }
    }
  }
  function canPullToRefresh(doc = document) {
    if (isLoginModalOpen(doc) || isNoteModalOpen(doc)) {
      return false;
    }
    const scrollTop = window.scrollY || doc.documentElement?.scrollTop || doc.body?.scrollTop || 0;
    return scrollTop <= 2;
  }

  // src/types.ts
  var LINE_HEIGHT_VALUES = {
    compact: 1.48,
    comfortable: 1.68,
    relaxed: 1.88
  };
  var DEFAULT_SETTINGS = Object.freeze({
    fontScale: 120,
    lineHeight: "comfortable",
    theme: "system",
    hideLive: true,
    hideShortVideo: false,
    hideRedDots: false,
    hideSearchSuggestions: false
  });

  // src/storage.ts
  var STORAGE_KEY = "hsz_settings_v1";
  var VALID_THEMES = /* @__PURE__ */ new Set(["system", "light", "dark", "sepia"]);
  var VALID_LINE_HEIGHTS = /* @__PURE__ */ new Set(["compact", "comfortable", "relaxed"]);
  function clampFontScale(value) {
    const num = typeof value === "number" ? value : Number(value);
    if (!Number.isFinite(num)) {
      return DEFAULT_SETTINGS.fontScale;
    }
    const rounded = Math.round(num / 5) * 5;
    return Math.min(150, Math.max(100, rounded));
  }
  function sanitizeSettings(raw) {
    if (!raw || typeof raw !== "object") {
      return { ...DEFAULT_SETTINGS };
    }
    const theme = VALID_THEMES.has(raw.theme) ? raw.theme : DEFAULT_SETTINGS.theme;
    const lineHeight = VALID_LINE_HEIGHTS.has(raw.lineHeight) ? raw.lineHeight : DEFAULT_SETTINGS.lineHeight;
    return {
      fontScale: clampFontScale(raw.fontScale),
      lineHeight,
      theme,
      hideLive: typeof raw.hideLive === "boolean" ? raw.hideLive : DEFAULT_SETTINGS.hideLive,
      hideShortVideo: typeof raw.hideShortVideo === "boolean" ? raw.hideShortVideo : DEFAULT_SETTINGS.hideShortVideo,
      hideRedDots: typeof raw.hideRedDots === "boolean" ? raw.hideRedDots : DEFAULT_SETTINGS.hideRedDots,
      hideSearchSuggestions: typeof raw.hideSearchSuggestions === "boolean" ? raw.hideSearchSuggestions : DEFAULT_SETTINGS.hideSearchSuggestions
    };
  }
  function loadSettings() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        return { ...DEFAULT_SETTINGS };
      }
      const parsed = JSON.parse(raw);
      return sanitizeSettings(parsed);
    } catch {
      return { ...DEFAULT_SETTINGS };
    }
  }
  function saveSettings(settings) {
    const clean = sanitizeSettings(settings);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
    } catch {
    }
    return clean;
  }
  function resolveTheme(mode) {
    if (mode !== "system") {
      return mode;
    }
    try {
      if (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches) {
        return "dark";
      }
    } catch {
    }
    return "light";
  }

  // src/styles.ts
  var CORE_STYLE_ID = "hsz-core-styles";
  function buildCoreStyles() {
    return (
      /* css */
      `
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
`
    );
  }
  function injectCoreStyles(doc = document) {
    const target = doc.head || doc.documentElement;
    if (!target) {
      return null;
    }
    let styleEl = doc.getElementById(CORE_STYLE_ID);
    if (!styleEl) {
      styleEl = doc.createElement("style");
      styleEl.id = CORE_STYLE_ID;
      styleEl.textContent = buildCoreStyles();
      target.appendChild(styleEl);
    }
    return styleEl;
  }
  function applySettingsToDocument(settings, resolvedTheme, doc = document) {
    const root = doc.documentElement;
    if (!root) return;
    root.style.setProperty("--hsz-font-scale", (settings.fontScale / 100).toFixed(2));
    root.style.setProperty("--hsz-line-height", String(LINE_HEIGHT_VALUES[settings.lineHeight]));
    root.dataset.hszTheme = resolvedTheme;
    root.dataset.hszHideLive = settings.hideLive ? "1" : "0";
    root.dataset.hszHideShortVideo = settings.hideShortVideo ? "1" : "0";
    root.dataset.hszHideRedDots = settings.hideRedDots ? "1" : "0";
    root.dataset.hszHideSearchSuggestions = settings.hideSearchSuggestions ? "1" : "0";
  }

  // src/ui.ts
  var UI_HOST_ID = "hsz-ui-root";
  var ICONS = {
    explore: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V20h14V9.5"/></svg>`,
    search: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>`,
    notification: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/></svg>`,
    me: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0 1 14 0"/></svg>`,
    appearance: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19 9.5 5 15 19"/><path d="M6.2 14h6.6"/><path d="M18.5 11.5c1.4 0 2.5.9 2.5 2.4V19"/><path d="M21 15.5h-2.4c-1.3 0-2.1.7-2.1 1.7s.8 1.8 2.1 1.8c1.1 0 2-.6 2.4-1.5"/></svg>`
  };
  function buildShadowCss() {
    return (
      /* css */
      `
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
`
    );
  }
  function mountHongShuZhuUi(initialSettings, initialTheme, onChange) {
    const existing = document.getElementById(UI_HOST_ID);
    if (existing) {
      existing.remove();
    }
    let currentSettings = { ...initialSettings };
    let drawerOpen = false;
    let toastTimer = null;
    const host = document.createElement("div");
    host.id = UI_HOST_ID;
    const shadow = host.attachShadow({ mode: "open" });
    const styleEl = document.createElement("style");
    styleEl.textContent = buildShadowCss();
    const root = document.createElement("div");
    root.className = "hsz-root";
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
            <strong>小红猪</strong> · 规则 v${package_default.version}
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
    const noteAaBtn = root.querySelector(".hsz-note-aa-btn");
    const bottomNav = root.querySelector(".hsz-bottom-nav");
    const appearanceTabBtn = root.querySelector('[data-tab="appearance"]');
    const backdrop = root.querySelector(".hsz-backdrop");
    const sheet = root.querySelector(".hsz-sheet");
    const closeBtn = root.querySelector(".hsz-close-btn");
    const fontSlider = root.querySelector('[data-role="font-slider"]');
    const fontLabel = root.querySelector('[data-role="font-label"]');
    const toastEl = root.querySelector('[data-role="toast"], .hsz-toast');
    const versionMetaEl = root.querySelector('[data-role="version-meta"]');
    const checkUpdateBtn = root.querySelector('[data-action="check-update"]');
    const advancedDetails = root.querySelector('[data-role="update-advanced"]');
    const mirrorInput = root.querySelector('[data-role="mirror-input"]');
    const syncUpdateMeta = () => {
      const bridge = window.HszBridge;
      if (bridge && typeof bridge.getUpdateInfo === "function") {
        try {
          const info = JSON.parse(bridge.getUpdateInfo());
          const sourceTag = info.coreSource === "ota" ? "热更新" : "内置";
          versionMetaEl.innerHTML = `<strong>App v${info.appVersionName || package_default.version}</strong><br/>规则 v${info.coreVersion || package_default.version}（${sourceTag}）`;
          mirrorInput.value = info.mirrorPrefix || "";
          checkUpdateBtn.style.display = "";
          advancedDetails.style.display = "";
          return;
        } catch {
        }
      }
      versionMetaEl.innerHTML = `<strong>小红猪脚本</strong> · v${package_default.version}`;
      checkUpdateBtn.style.display = "none";
      advancedDetails.style.display = "none";
    };
    const syncControls = (settings, resolvedTheme) => {
      currentSettings = { ...settings };
      root.dataset.theme = resolvedTheme;
      fontSlider.value = String(settings.fontScale);
      fontLabel.textContent = `${settings.fontScale}%`;
      root.querySelectorAll("[data-font-preset]").forEach((btn) => {
        btn.classList.toggle("active", Number(btn.dataset.fontPreset) === settings.fontScale);
      });
      root.querySelectorAll("[data-lh]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.lh === settings.lineHeight);
      });
      root.querySelectorAll("[data-theme-opt]").forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.themeOpt === settings.theme);
      });
      const toggleKeys = [
        "hideLive",
        "hideShortVideo",
        "hideRedDots",
        "hideSearchSuggestions"
      ];
      for (const key of toggleKeys) {
        const input = root.querySelector(`[data-toggle="${key}"]`);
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
      backdrop.classList.add("open");
      sheet.classList.add("open");
      appearanceTabBtn.classList.add("active");
      syncPullRefreshState();
    };
    const closeDrawer = () => {
      drawerOpen = false;
      backdrop.classList.remove("open");
      sheet.classList.remove("open");
      appearanceTabBtn.classList.remove("active");
      syncPullRefreshState();
    };
    const showToast2 = (message) => {
      toastEl.textContent = message;
      toastEl.classList.add("show");
      if (toastTimer !== null) {
        window.clearTimeout(toastTimer);
      }
      toastTimer = window.setTimeout(() => {
        toastEl.classList.remove("show");
        toastTimer = null;
      }, 2200);
    };
    const updateRouteState = () => {
      const activeTab = detectActiveTab();
      root.querySelectorAll(".hsz-nav-item").forEach((btn) => {
        if (btn.dataset.tab === "appearance") {
          btn.classList.toggle("active", drawerOpen);
        } else {
          btn.classList.toggle("active", btn.dataset.tab === activeTab);
        }
      });
      const noteOpen = isNoteModalOpen();
      bottomNav.classList.toggle("hidden", noteOpen);
      noteAaBtn.classList.toggle("visible", noteOpen);
      syncPullRefreshState();
    };
    const toggleDrawer = () => {
      if (drawerOpen) {
        closeDrawer();
      } else {
        openDrawer();
      }
    };
    noteAaBtn.addEventListener("click", toggleDrawer);
    backdrop.addEventListener("click", closeDrawer);
    closeBtn.addEventListener("click", closeDrawer);
    root.querySelectorAll(".hsz-nav-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        const tab = btn.dataset.tab;
        if (tab === "appearance") {
          toggleDrawer();
          return;
        }
        if (tab) {
          if (drawerOpen) {
            closeDrawer();
          }
          navigateToTab(tab);
          window.setTimeout(updateRouteState, 120);
        }
      });
    });
    fontSlider.addEventListener("input", () => {
      const next = { ...currentSettings, fontScale: Number(fontSlider.value) };
      onChange(next);
    });
    root.querySelectorAll("[data-font-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const next = { ...currentSettings, fontScale: Number(btn.dataset.fontPreset) };
        onChange(next);
      });
    });
    root.querySelectorAll("[data-lh]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const lh = btn.dataset.lh;
        if (lh) {
          onChange({ ...currentSettings, lineHeight: lh });
        }
      });
    });
    root.querySelectorAll("[data-theme-opt]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const theme = btn.dataset.themeOpt;
        if (theme) {
          onChange({ ...currentSettings, theme });
        }
      });
    });
    root.querySelectorAll("[data-toggle]").forEach((input) => {
      input.addEventListener("change", () => {
        const key = input.dataset.toggle;
        if (key) {
          onChange({ ...currentSettings, [key]: input.checked });
        }
      });
    });
    root.querySelector('[data-action="reset"]')?.addEventListener("click", () => {
      onChange({ ...DEFAULT_SETTINGS });
      showToast2("已恢复默认阅读设置");
    });
    root.querySelector('[data-action="reload"]')?.addEventListener("click", () => {
      closeDrawer();
      if (window.HszBridge?.reloadPage) {
        window.HszBridge.reloadPage();
      } else {
        window.location.reload();
      }
    });
    checkUpdateBtn.addEventListener("click", () => {
      window.HszBridge?.checkForUpdates?.(true);
    });
    root.querySelector('[data-action="save-mirror"]')?.addEventListener("click", () => {
      window.HszBridge?.setUpdateMirror?.(mirrorInput.value.trim());
    });
    root.querySelector('[data-action="reset-ota"]')?.addEventListener("click", () => {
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
      showToast: showToast2
    };
  }

  // src/viewport.ts
  var MOBILE_VIEWPORT_CONTENT = "width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover";
  function ensureMobileViewport(doc = document) {
    const head = doc.head || doc.documentElement;
    if (!head) return;
    const existingMetas = Array.from(doc.querySelectorAll('meta[name="viewport"]'));
    if (existingMetas.length === 0) {
      const meta = doc.createElement("meta");
      meta.name = "viewport";
      meta.content = MOBILE_VIEWPORT_CONTENT;
      meta.dataset.hszViewport = "1";
      head.prepend(meta);
      return;
    }
    const primary = existingMetas[0];
    if (primary.content !== MOBILE_VIEWPORT_CONTENT) {
      primary.content = MOBILE_VIEWPORT_CONTENT;
      primary.dataset.hszViewport = "1";
    }
    for (let i = 1; i < existingMetas.length; i++) {
      existingMetas[i].remove();
    }
  }

  // src/index.ts
  var cachedSettings = null;
  var uiController = null;
  var listenersInstalled = false;
  var observerStarted = false;
  var mediaController = null;
  function showToast(msg) {
    if (uiController) {
      uiController.showToast(msg);
    } else {
      window.HszBridge?.showToast?.(msg);
    }
  }
  function applyAll(nextSettings, persist) {
    cachedSettings = persist ? saveSettings(nextSettings) : nextSettings;
    const resolvedTheme = resolveTheme(cachedSettings.theme);
    applySettingsToDocument(cachedSettings, resolvedTheme);
    uiController?.updateSettings(cachedSettings, resolvedTheme);
    window.HszBridge?.onThemeChanged?.(resolvedTheme);
  }
  function ensureDomMounted() {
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
    if (!uiController || !document.getElementById(UI_HOST_ID)) {
      uiController = mountHongShuZhuUi(
        cachedSettings,
        resolveTheme(cachedSettings.theme),
        (next) => applyAll(next, true)
      );
      window.HszBridge?.notifyCoreReady?.(package_default.version);
      console.log(`[HSZ] UI mounted (v${package_default.version})`);
    } else {
      window.HszBridge?.notifyCoreReady?.(package_default.version);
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
  function initHongShuZhu() {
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
        showToast("小红猪已拦截跳转官方 App");
      });
      mediaController = installMediaEnhancements(showToast, (isLightboxOpen) => {
        if (isLightboxOpen) {
          window.HszBridge?.setPullRefreshEnabled?.(false);
        } else {
          uiController?.updateRouteState();
        }
      });
      const wrapHistory = (method) => {
        const orig = window.history[method];
        window.history[method] = function wrappedHistory(...args) {
          const result = orig.apply(this, args);
          window.setTimeout(() => uiController?.updateRouteState(), 60);
          return result;
        };
      };
      wrapHistory("pushState");
      wrapHistory("replaceState");
      window.addEventListener("popstate", () => {
        window.setTimeout(() => uiController?.updateRouteState(), 60);
      });
      if (window.matchMedia) {
        const mq = window.matchMedia("(prefers-color-scheme: dark)");
        const onSchemeChange = () => {
          if (cachedSettings && cachedSettings.theme === "system") {
            applyAll(cachedSettings, false);
          }
        };
        if (typeof mq.addEventListener === "function") {
          mq.addEventListener("change", onSchemeChange);
        }
      }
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
    if (!document.documentElement || document.readyState === "loading") {
      document.addEventListener("DOMContentLoaded", ensureDomMounted, { once: true });
      window.addEventListener("load", ensureDomMounted, { once: true });
    }
    ensureDomMounted();
  }
  var isTestEnv = typeof globalThis !== "undefined" && Boolean(globalThis.__vitest_worker__);
  if (!isTestEnv && typeof window !== "undefined" && typeof document !== "undefined" && /(^|\.)xiaohongshu\.com$/i.test(window.location.hostname)) {
    initHongShuZhu();
  }
})();
