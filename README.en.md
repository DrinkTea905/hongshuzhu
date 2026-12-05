<div align="center">

# 🍠 HongShuZhu (红薯猪)

**A comfortable, large-font mobile reader wrapper for Xiaohongshu Web — Native Android WebView APK + Dual-Output Userscript**

[![Build & Release](https://github.com/DrinkTea905/hongshuzhu/actions/workflows/build-release.yml/badge.svg)](https://github.com/DrinkTea905/hongshuzhu/actions/workflows/build-release.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-ff2442.svg)](LICENSE)

[简体中文](README.md) · [English](README.en.md)

</div>

---

## Why HongShuZhu?

If your Xiaohongshu mobile app is unavailable/restricted on your phone while the web version still works—or if you simply prefer a lightweight, comfortable reading experience—browsing `www.xiaohongshu.com` in a mobile browser is painful:
* Mobile UA triggers constant app-launch popups and strips comments/browsing features;
* Desktop Site mode renders a tiny zoomed-out 980px viewport with microscopic fonts.

**HongShuZhu** combines a **clean Desktop Chrome User-Agent** (no `; wv)` or `X-Requested-With` header leaks) with a **forced 1:1 mobile viewport and pure CSS/DOM mobile layout refactor**, delivering full desktop-web capabilities inside an eye-friendly, native-feeling mobile reader.

> **Zero Risk-Control Footprint**: No reverse-engineered signatures (`x-s`/`x-t`), no automated scraping/requests, and zero native Xiaohongshu device-fingerprinting SDKs. Everything operates purely on the official web DOM.

---

## Features (v1.0)

* **Mobile-First Layout Refactor**: 1:1 mobile viewport, native-like **4-Tab Bottom Navigation (`Discover / Search / Notifications / Me`)**, clean 2-column large-font feed cards, and a **full-screen vertical note reading view** (media on top, large legible body text and full comments below).
* **Live `Aa` Appearance Bottom Sheet**: Always accessible from the top-right pill (even while reading a note) with live preview:
  * Font scale slider (`100% – 150%`) + quick presets (`105% / 120% / 135%`);
  * Line-height presets (`Compact / Comfortable / Relaxed`);
  * Themes: `System / Light / Warm Sepia / Dark` (automatically syncs Android status & navigation bars).
* **Native Android UX**:
  * Layered hardware Back handling (`Aa` drawer → Note modal → Fullscreen video → WebView back → Double-back exit);
  * Smart pull-to-refresh (automatically pauses when viewing a note or adjusting settings);
  * Long-press note images (~0.5s) to save clean, high-res originals to `Pictures/HongShuZhu`;
  * HTML5 video speed pill (`1.0x / 1.25x / 1.5x / 2.0x`) + fullscreen playback.
* **Clean-Mode & Protections**:
  * Blocks `xhsdiscover://`, `xhs://`, `intent://` app-launch redirects & download banners;
  * Unlocks text selection & copy on note content and comments;
  * Optional toggles to hide Live, Short Video, notification red dots, and search suggestions;
  * Preserves SMS verification login modals & slider captchas intact, with persistent `CookieManager` storage.

---

## Installation

1. **Android APK (Recommended)**: Download `hongshuzhu-android.apk` from [Releases](https://github.com/DrinkTea905/hongshuzhu/releases) (or the latest [GitHub Actions run](https://github.com/DrinkTea905/hongshuzhu/actions)).
2. **Userscript**: Install `hongshuzhu.user.js` in Via / Edge / Firefox (with Tampermonkey) or desktop Tampermonkey/Violentmonkey. Enable Desktop UA on mobile browsers for full web functionality.

---

## Development

```bash
npm install
npm run typecheck
npm test
npm run build
```

Builds both `dist/hongshuzhu.user.js` and `android/app/src/main/assets/inject/hongshuzhu-core.js`.
To compile the Android APK locally (requires JDK 17 & Android SDK 35):

```bash
cd android
gradle assembleRelease
```

---

## License

[MIT](LICENSE)
