import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const coreDir = path.resolve(__dirname, '..');
const repoRoot = path.resolve(coreDir, '..', '..');

const pkgJson = JSON.parse(fs.readFileSync(path.join(coreDir, 'package.json'), 'utf8'));
const version = pkgJson.version || '1.0.0';
const bundlePath = path.join(coreDir, 'dist', 'hongshuzhu-core.js');

if (!fs.existsSync(bundlePath)) {
  console.error(`[emit-targets] Missing core bundle: ${bundlePath}`);
  process.exit(1);
}

const coreCode = fs.readFileSync(bundlePath, 'utf8');
const args = new Set(process.argv.slice(2));
const emitAll = args.has('--all') || args.size === 0;
const emitUserscript = emitAll || args.has('--userscript');
const emitAndroid = emitAll || args.has('--android');

const USERSCRIPT_HEADER = `// ==UserScript==
// @name         小红猪 (XiaoHongZhu) - 小红书移动大字护眼阅读版
// @name:en      XiaoHongZhu - Comfortable Mobile Reader for Xiaohongshu Web
// @namespace    https://github.com/DrinkTea905/hongshuzhu
// @version      ${version}
// @description  将小红书网页版深度重构为类原生手机 App 体验：1:1 移动大字排版、底部 5 Tab 导航（含外观设置）、全屏笔记阅读与右下角半透明 Aa 调字号、评论区全屏缩放看图、禁止唤起 App、解除复制限制、长按保存原图、视频倍速。纯前端增强，零额外接口请求，不触碰风控红线。
// @description:en Transform Xiaohongshu Web into a native-like comfortable mobile reader with large typography, 5-tab bottom navigation, full-screen note view with bottom-right Aa button, comment image lightbox, app-launch blocker, copy unlock, image saver, and video speed controls.
// @author       XiaoHongZhu Contributors
// @license      MIT
// @match        https://www.xiaohongshu.com/*
// @match        https://xiaohongshu.com/*
// @homepageURL  https://github.com/DrinkTea905/hongshuzhu
// @supportURL   https://github.com/DrinkTea905/hongshuzhu/issues
// @downloadURL  https://github.com/DrinkTea905/hongshuzhu/releases/latest/download/hongshuzhu.user.js
// @updateURL    https://github.com/DrinkTea905/hongshuzhu/releases/latest/download/hongshuzhu.user.js
// @run-at       document-start
// @grant        none
// ==/UserScript==

`;

if (emitUserscript) {
  const rootDistDir = path.join(repoRoot, 'dist');
  fs.mkdirSync(rootDistDir, { recursive: true });
  const userscriptContent = USERSCRIPT_HEADER + coreCode;
  const outCoreDist = path.join(coreDir, 'dist', 'hongshuzhu.user.js');
  const outRootDist = path.join(rootDistDir, 'hongshuzhu.user.js');
  fs.writeFileSync(outCoreDist, userscriptContent, 'utf8');
  fs.writeFileSync(outRootDist, userscriptContent, 'utf8');
  console.log(`[emit-targets] Wrote Userscript -> ${outRootDist} (${userscriptContent.length} bytes)`);
}

if (emitAndroid) {
  const androidInjectDir = path.join(repoRoot, 'android', 'app', 'src', 'main', 'assets', 'inject');
  fs.mkdirSync(androidInjectDir, { recursive: true });
  const outAndroidJs = path.join(androidInjectDir, 'hongshuzhu-core.js');
  fs.writeFileSync(outAndroidJs, coreCode, 'utf8');
  console.log(`[emit-targets] Synced Android WebView asset -> ${outAndroidJs} (${coreCode.length} bytes)`);
}
