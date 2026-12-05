<div align="center">

# 🍠 红薯猪 (HongShuZhu)

**把小红书网页版改造成大字、护眼、类原生手感的 Android 轻客户端 & 同源油猴脚本**

[![Build & Release](https://github.com/DrinkTea905/hongshuzhu/actions/workflows/build-release.yml/badge.svg)](https://github.com/DrinkTea905/hongshuzhu/actions/workflows/build-release.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-ff2442.svg)](LICENSE)

[简体中文](README.md) · [English](README.en.md)

</div>

---

## 为什么做「红薯猪」？

不少用户遇到过 **手机端小红书 App 被设备禁用，但网页版依然正常可用** 的情况；或者单纯不想在手机上安装臃肿的客户端。
但直接用手机浏览器打开 `www.xiaohongshu.com` 体验非常割裂：
* 用移动 UA 会被反复弹窗强制拉起 App，且评论与翻页残缺；
* 切桌面版网站后，980px 缩放视口会让**字体极小、弹窗挤压、阅读极其费眼**。

**红薯猪** 采用 **「干净桌面 Chrome UA + 强制 1:1 移动视口 + 纯前端 CSS/DOM 深度重构」** 方案：
既完整保留官方桌面网页版的功能，又把界面重排成大字号、护眼、接近原生 App 的手机阅读体验。

> **风控安全承诺**：本项目**绝不逆向签名（`x-s`/`x-t`）、绝不额外发自动化请求、绝不触碰小红书原生设备指纹 SDK**。所有增强均在官方网页渲染层纯前端完成，与正常浏览器访问一致。

---

## 核心特性 (v1.0)

* 📱 **深度移动化重构**
  * 底层发送干净的桌面 Chrome UA（彻底去除 WebView `; wv)` 与 `X-Requested-With` 头泄露），获取完整网页功能；
  * 前端强制 `1:1` 移动视口，隐藏 PC 左侧宽栏 → 替换为**底部 4 Tab 导航栏（发现 / 搜索 / 通知 / 我的）**；
  * 首页双列大字瀑布流，笔记详情消灭 PC 居中窄弹窗，改为**全屏垂直阅读（大图在上、大号正文与完整评论在下）**。
* 🎨 **「Aa」实时外观与护眼抽屉**
  * 顶部右上角常驻 `Aa` 按钮（阅读笔记时也可随时呼出），半屏抽屉支持**实时预览**：
  * **字号缩放滑块**（`100% ~ 150%`，内置 `105% / 120% / 135%` 快捷档位）；
  * **行高档位**：紧凑 / 舒适 / 宽松；
  * **四大主题**：跟随系统 / 浅色 / **护眼米黄 (Sepia)** / 深色（Android 同步切换状态栏与导航栏配色）。
* ✋ **原生级 Android 交互体验**
  * **物理返回键 / 侧滑层级处理**：先关设置抽屉 → 关笔记详情 → 网页后退 → 二次确认退出；
  * **智能下拉刷新**：打开笔记详情或设置抽屉时自动禁用下拉刷新，避免误触；
  * **长按保存高清原图**：在笔记大图上长按约 0.5 秒，自动去除 CDN 水印后缀并保存至系统相册 `Pictures/HongShuZhu`；
  * **视频倍速与全屏**：内置 `1.0x / 1.25x / 1.5x / 2.0x` 倍速胶囊与全屏播放支持。
* 🧹 **基础拦截与界面净化**
  * 彻底拦截 `xhsdiscover://` / `xhs://` / `intent://` 唤起 App 跳转与下载横幅；
  * 解除笔记正文与评论区禁止选中/复制限制；
  * 按需开关：隐藏直播入口、隐藏短视频入口、隐藏通知小红点、隐藏「猜你想搜」；
  * **完整保护登录与验证码**：不遮挡手机号短信验证码登录弹窗与滑块验证，Android 端持久化 `CookieManager` 长期保活登录态。

---

## 安装与使用

### 方式一：安装 Android 独立客户端 APK（最推荐）

1. 前往本仓库 [Releases](https://github.com/DrinkTea905/hongshuzhu/releases)（或最新成功的 [Actions 构建产物](https://github.com/DrinkTea905/hongshuzhu/actions)）下载 **`hongshuzhu-android.apk`**；
2. 安装后打开 **红薯猪**，点击底部「我的」使用**手机号 + 短信验证码**登录（无需被禁用的官方 App 扫码）；
3. 点击右上角 **`Aa`** 调节最适合自己的字号与护眼主题。

### 方式二：安装同源油猴脚本（Via / Edge / Firefox / 桌面浏览器）

1. 下载或安装 Releases 中的 **`hongshuzhu.user.js`**；
2. 在支持用户脚本的浏览器（Android **Via** / **Edge** / **Firefox + Tampermonkey** / 桌面端 **Tampermonkey / Violentmonkey**）中导入脚本；
3. 手机浏览器建议对 `www.xiaohongshu.com` 开启「桌面版网站 / 桌面 UA」，脚本会自动将其重构为 1:1 移动大字排版。

---

## 账号安全与防风控小贴士

如果你是因为手机 App 被设备封禁才转用网页版，请务必注意：
* 尽量使用稳定的本地蜂窝流量或家庭宽带，**避免高频切换机房/海外代理 IP**；
* 避免在同一 App/浏览器内频繁来回切换多个账号；
* 不要在网页版额外挂载自动点赞、批量采集或逆向抓包脚本。

---

## 项目结构与本地开发

```text
hongshuzhu/
├── packages/core/             # TypeScript + CSS 核心增强引擎（双端同源）
│   ├── src/                   # 视口 / 排版样式 / 拦截器 / 原图与视频 / Shadow DOM UI
│   ├── scripts/emit-targets.mjs # 同步产出 dist/hongshuzhu.user.js 与 Android assets
│   └── tests/                 # Vitest + JSDOM 单元测试
├── android/                   # 极简原生 Kotlin + AndroidX WebView 壳工程
│   └── app/src/main/
│       ├── java/io/github/hongshuzhu/app/
│       └── assets/inject/     # 自动同步的前端核心注入包
└── .github/workflows/         # GitHub Actions 自动测试、出包 APK 与油猴脚本
```

### 本地构建前端核心

```bash
npm install
npm run typecheck
npm test
npm run build
```

构建完成后将同时生成：
* `dist/hongshuzhu.user.js`（油猴脚本）
* `android/app/src/main/assets/inject/hongshuzhu-core.js`（Android 内置注入资源）

### 本地构建 Android APK（需 JDK 17 & Android SDK 35）

```bash
cd android
gradle assembleRelease
```

---

## 免责声明与开源协议

* 本项目为纯前端阅读体验优化与通用 WebView 封装工具，与小红书官方无任何关联，不提供任何绕过平台鉴权、采集数据或自动化营销功能。
* 项目以 [MIT License](LICENSE) 开源，欢迎提 Issue 或 PR 一起改进 DOM 适配！
