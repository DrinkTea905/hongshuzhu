<div align="center">

# 🐷 XiaoHongZhu (小红猪)

**A comfortable, large-font mobile reader wrapper for Xiaohongshu Web — Native Android WebView APK + Dual-Output Userscript**

[![Build & Release](https://github.com/DrinkTea905/hongshuzhu/actions/workflows/build-release.yml/badge.svg)](https://github.com/DrinkTea905/hongshuzhu/actions/workflows/build-release.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-ff2442.svg)](LICENSE)

[简体中文](README.md) · [English](README.en.md)

</div>

---

## Features (v1.1.0)

* **Mobile-First Layout Refactor**: Clean Desktop Chrome UA (no `; wv)` or `X-Requested-With` leaks) + forced 1:1 mobile viewport, **5-Tab Bottom Navigation (`Discover / Search / Notifications / Me / Appearance`)**, 2-column large-font feed, and full-screen vertical note reading view.
* **Bottom Appearance & Eye-Care Sheet**: Open from the 5th bottom tab on feeds, or from the compact translucent bottom-right `Aa` button while reading a note — live font scale (`100%–150%`), line-height presets, and `System / Light / Warm Sepia / Dark` themes synced to Android system bars.
* **Signed Dual-Layer Auto-Updater**: Fixed release signing for seamless in-place APK upgrades (preserving login cookies), ECDSA P-256 + SHA-256 verified JS OTA hot updates with 5-second readiness rollback, and multi-CDN/mirror fallbacks.
* **Comment Image Lightbox & Media Controls**: Tap any comment image for full-screen pinch/double-tap zoom and one-tap HD save; long-press note images to save originals; built-in `1.0x–2.0x` video speed pill & fullscreen playback.
* **Zero Risk-Control Footprint**: No reverse-engineered signatures (`x-s`/`x-t`) or private IM APIs (official Xiaohongshu Web does not provide personal 1-on-1 DM chat). Pure frontend DOM/CSS enhancement only.

---

## License

[MIT](LICENSE)
