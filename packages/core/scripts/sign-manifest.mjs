import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const repoRoot = path.resolve(__dirname, '..', '..', '..');

const OTA_PUBLIC_SPKI_B64 =
  'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEDHOBcgZ6Htb5oEJJkM7RCRd/wf1Ydi0Y3g+L8d+J4HcpCFvVI08HD60FJg9rc5gKUkPs0zplQ7Yr3Z0dKGm1+A==';

function sha256File(filePath) {
  const hash = crypto.createHash('sha256');
  hash.update(fs.readFileSync(filePath));
  return hash.digest('hex');
}

function readGradleVersions() {
  const gradlePath = path.join(repoRoot, 'android', 'app', 'build.gradle.kts');
  const text = fs.readFileSync(gradlePath, 'utf8');
  const codeMatch = text.match(/versionCode\s*=\s*(\d+)/);
  const nameMatch = text.match(/versionName\s*=\s*"([^"]+)"/);
  if (!codeMatch || !nameMatch) {
    throw new Error('Could not parse versionCode / versionName from android/app/build.gradle.kts');
  }
  return {
    appVersionCode: Number(codeMatch[1]),
    appVersionName: nameMatch[1],
  };
}

const apkPath = process.env.HSZ_APK_PATH || path.join(repoRoot, 'release-assets', 'hongshuzhu-android.apk');
const coreJsPath =
  process.env.HSZ_CORE_JS_PATH ||
  path.join(repoRoot, 'android', 'app', 'src', 'main', 'assets', 'inject', 'hongshuzhu-core.js');
const outManifestPath =
  process.env.HSZ_MANIFEST_OUT || path.join(repoRoot, 'release-assets', 'update-manifest.json');
const privateKeyPem = process.env.HSZ_OTA_PRIVATE_KEY_PEM || '';
const tag = process.env.HSZ_RELEASE_TAG || '';
const changelog = (process.env.HSZ_CHANGELOG || '').trim();

if (!privateKeyPem) {
  console.error('[sign-manifest] Missing HSZ_OTA_PRIVATE_KEY_PEM environment variable');
  process.exit(1);
}
if (!fs.existsSync(apkPath)) {
  console.error(`[sign-manifest] Missing APK: ${apkPath}`);
  process.exit(1);
}
if (!fs.existsSync(coreJsPath)) {
  console.error(`[sign-manifest] Missing core JS: ${coreJsPath}`);
  process.exit(1);
}

const corePkg = JSON.parse(
  fs.readFileSync(path.join(repoRoot, 'packages', 'core', 'package.json'), 'utf8')
);
const { appVersionCode, appVersionName } = readGradleVersions();
const releaseTag = tag || `v${appVersionName}`;

const payload = {
  appVersionCode,
  appVersionName,
  apkUrl: `https://github.com/DrinkTea905/hongshuzhu/releases/download/${releaseTag}/hongshuzhu-android.apk`,
  apkSha256: sha256File(apkPath),
  coreVersion: corePkg.version,
  coreSha256: sha256File(coreJsPath),
  minAppVersionCode: 5,
  changelog: changelog || `小红猪 ${releaseTag}：支持手机端免梯子自动更新、底栏 5 Tab 外观设置、评论区看图放大与大字护眼优化。`,
  publishedAt: new Date().toISOString(),
};

const payloadJson = JSON.stringify(payload);
const signatureBuf = crypto.sign('sha256', Buffer.from(payloadJson, 'utf8'), privateKeyPem);
const signature = signatureBuf.toString('base64');

// Self-verify against the exact SPKI public key embedded in Android OtaVerifier.kt
const pubKey = crypto.createPublicKey({
  key: Buffer.from(OTA_PUBLIC_SPKI_B64, 'base64'),
  format: 'der',
  type: 'spki',
});
const ok = crypto.verify('sha256', Buffer.from(payloadJson, 'utf8'), pubKey, signatureBuf);
if (!ok) {
  console.error('[sign-manifest] Self-verification against embedded OTA public key FAILED!');
  process.exit(1);
}

const manifest = {
  payload,
  payloadJson,
  signature,
};

fs.mkdirSync(path.dirname(outManifestPath), { recursive: true });
fs.writeFileSync(outManifestPath, JSON.stringify(manifest, null, 2) + '\n', 'utf8');
console.log(
  `[sign-manifest] Signed & verified manifest -> ${outManifestPath} (app v${appVersionName}/${appVersionCode}, core v${corePkg.version})`
);
