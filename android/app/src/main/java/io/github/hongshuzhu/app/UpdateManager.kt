package io.github.hongshuzhu.app

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

data class UpdateManifest(
    val appVersionCode: Int,
    val appVersionName: String,
    val apkUrl: String,
    val apkSha256: String,
    val coreVersion: String,
    val coreSha256: String,
    val minAppVersionCode: Int,
    val changelog: String
)

data class ActiveCoreScript(
    val script: String,
    val version: String,
    val isOta: Boolean
)

sealed class UpdateCheckOutcome {
    data class ApkUpdateAvailable(val manifest: UpdateManifest, val coreUpdatedTo: String?) :
        UpdateCheckOutcome()

    data class CoreUpdatedOnly(val newCoreVersion: String) : UpdateCheckOutcome()
    data object UpToDate : UpdateCheckOutcome()
    data class Failed(val reason: String) : UpdateCheckOutcome()
}

class UpdateManager(private val context: Context) {

    companion object {
        private const val TAG = "HongShuZhuUpdate"
        private const val PREFS_NAME = "hsz_update_prefs"
        private const val KEY_LAST_CHECK_AT = "last_check_at"
        private const val KEY_IGNORED_APP_CODE = "ignored_app_code"
        private const val KEY_MIRROR_PREFIX = "mirror_prefix"
        private const val KEY_OTA_CORE_VERSION = "ota_core_version"
        private const val KEY_OTA_CORE_SHA256 = "ota_core_sha256"
        private const val KEY_BLACKLISTED_CORES = "blacklisted_cores"

        private const val COOLDOWN_MS = 12L * 60L * 60L * 1000L
        private const val REPO = "DrinkTea905/hongshuzhu"
        private const val BUNDLED_ASSET_PATH = "inject/hongshuzhu-core.js"
        private const val OTA_FILE_NAME = "hongshuzhu-core.js"
        private const val MANIFEST_FILE_NAME = "update-manifest.json"

        private val DEFAULT_RELEASE_MIRRORS = listOf(
            "https://gh-proxy.com/",
            "https://ghproxy.net/"
        )
    }

    private val appContext = context.applicationContext
    private val prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    private val ioExecutor = Executors.newSingleThreadExecutor()

    private fun otaDir(): File = File(appContext.filesDir, "ota").apply { mkdirs() }
    private fun otaCoreFile(): File = File(otaDir(), OTA_FILE_NAME)
    private fun updateCacheDir(): File = File(appContext.cacheDir, "updates").apply { mkdirs() }

    fun getMirrorPrefix(): String = prefs.getString(KEY_MIRROR_PREFIX, "")?.trim().orEmpty()

    fun setMirrorPrefix(rawPrefix: String) {
        val cleaned = rawPrefix.trim().let {
            if (it.isEmpty()) "" else if (it.endsWith("/")) it else "$it/"
        }
        prefs.edit().putString(KEY_MIRROR_PREFIX, cleaned).apply()
    }

    fun getIgnoredAppVersionCode(): Int = prefs.getInt(KEY_IGNORED_APP_CODE, 0)

    fun ignoreAppVersion(versionCode: Int) {
        prefs.edit().putInt(KEY_IGNORED_APP_CODE, versionCode).apply()
    }

    fun loadActiveCoreScript(): ActiveCoreScript {
        val bundled = runCatching {
            appContext.assets.open(BUNDLED_ASSET_PATH).bufferedReader(Charsets.UTF_8).use { it.readText() }
        }.getOrDefault("")

        val otaFile = otaCoreFile()
        val otaVersion = prefs.getString(KEY_OTA_CORE_VERSION, null)
        val otaSha = prefs.getString(KEY_OTA_CORE_SHA256, null)
        val blacklisted = prefs.getStringSet(KEY_BLACKLISTED_CORES, emptySet()) ?: emptySet()

        if (otaFile.exists() &&
            !otaVersion.isNullOrBlank() &&
            !otaSha.isNullOrBlank() &&
            !blacklisted.contains(otaVersion) &&
            OtaVerifier.compareSemver(otaVersion, BuildConfig.BUNDLED_CORE_VERSION) > 0
        ) {
            val verified = runCatching {
                val bytes = otaFile.readBytes()
                if (OtaVerifier.sha256Hex(bytes).equals(otaSha, ignoreCase = true)) {
                    String(bytes, Charsets.UTF_8)
                } else {
                    null
                }
            }.getOrNull()

            if (!verified.isNullOrBlank()) {
                return ActiveCoreScript(verified, otaVersion, isOta = true)
            }
            // Corrupt OTA file -> clear it and fall back cleanly
            clearOtaCore()
        }

        return ActiveCoreScript(bundled, BuildConfig.BUNDLED_CORE_VERSION, isOta = false)
    }

    fun rollbackAndBlacklist(badVersion: String) {
        val current = HashSet(prefs.getStringSet(KEY_BLACKLISTED_CORES, emptySet()) ?: emptySet())
        current.add(badVersion)
        prefs.edit().putStringSet(KEY_BLACKLISTED_CORES, current).apply()
        clearOtaCore()
        Log.w(TAG, "Rolled back and blacklisted OTA core version $badVersion")
    }

    fun clearOtaCore() {
        runCatching { otaCoreFile().delete() }
        prefs.edit()
            .remove(KEY_OTA_CORE_VERSION)
            .remove(KEY_OTA_CORE_SHA256)
            .apply()
    }

    fun getUpdateInfoJson(activeCore: ActiveCoreScript): String {
        val obj = JSONObject()
        obj.put("appVersionName", BuildConfig.VERSION_NAME)
        obj.put("appVersionCode", BuildConfig.VERSION_CODE)
        obj.put("coreVersion", activeCore.version)
        obj.put("coreSource", if (activeCore.isOta) "ota" else "bundled")
        obj.put("mirrorPrefix", getMirrorPrefix())
        return obj.toString()
    }

    fun shouldAutoCheckNow(): Boolean {
        val last = prefs.getLong(KEY_LAST_CHECK_AT, 0L)
        if (last == 0L) return true
        return System.currentTimeMillis() - last >= COOLDOWN_MS
    }

    fun checkForUpdates(
        manual: Boolean,
        activeCoreVersion: String,
        onComplete: (UpdateCheckOutcome) -> Unit
    ) {
        if (!manual && !shouldAutoCheckNow()) {
            return
        }
        ioExecutor.execute {
            val outcome = runCatching {
                val manifest = fetchSignedManifest(manual, activeCoreVersion)
                    ?: return@runCatching UpdateCheckOutcome.Failed("无法获取有效签名更新清单")

                prefs.edit().putLong(KEY_LAST_CHECK_AT, System.currentTimeMillis()).apply()

                var updatedCoreVersion: String? = null
                val blacklisted = prefs.getStringSet(KEY_BLACKLISTED_CORES, emptySet()) ?: emptySet()
                val shouldUpdateCore =
                    BuildConfig.VERSION_CODE >= manifest.minAppVersionCode &&
                        !blacklisted.contains(manifest.coreVersion) &&
                        OtaVerifier.compareSemver(manifest.coreVersion, activeCoreVersion) > 0 &&
                        OtaVerifier.compareSemver(manifest.coreVersion, BuildConfig.BUNDLED_CORE_VERSION) > 0

                if (shouldUpdateCore) {
                    val saved = downloadAndStageOtaCore(manifest)
                    if (saved) {
                        updatedCoreVersion = manifest.coreVersion
                    }
                }

                val hasNewerApk = manifest.appVersionCode > BuildConfig.VERSION_CODE
                val isIgnored = !manual && manifest.appVersionCode <= getIgnoredAppVersionCode()

                when {
                    hasNewerApk && !isIgnored ->
                        UpdateCheckOutcome.ApkUpdateAvailable(manifest, updatedCoreVersion)

                    updatedCoreVersion != null ->
                        UpdateCheckOutcome.CoreUpdatedOnly(updatedCoreVersion)

                    else -> UpdateCheckOutcome.UpToDate
                }
            }.getOrElse { err ->
                Log.w(TAG, "Update check failed: ${err.message}")
                UpdateCheckOutcome.Failed(err.message ?: "网络请求失败")
            }

            onComplete(outcome)
        }
    }

    private fun buildOtaCandidateUrls(fileName: String, bustCache: Boolean): List<String> {
        val rawUrl = "https://raw.githubusercontent.com/$REPO/ota/$fileName"
        val latestReleaseFileUrl =
            "https://github.com/$REPO/releases/latest/download/$fileName"
        val custom = getMirrorPrefix()
        val suffix = if (bustCache) "?t=${System.currentTimeMillis() / 10_000}" else ""
        val urls = mutableListOf<String>()
        if (custom.isNotEmpty()) {
            urls.add("$custom$rawUrl$suffix")
            urls.add("$custom$latestReleaseFileUrl")
        }
        // Prefer non-branch-cached sources first to avoid jsDelivr @ota edge cache lag
        for (mirror in DEFAULT_RELEASE_MIRRORS) {
            urls.add("$mirror$rawUrl$suffix")
            urls.add("$mirror$latestReleaseFileUrl")
        }
        urls.add("$rawUrl$suffix")
        urls.add(latestReleaseFileUrl)
        urls.add("https://fastly.jsdelivr.net/gh/$REPO@ota/$fileName$suffix")
        urls.add("https://testingcf.jsdelivr.net/gh/$REPO@ota/$fileName$suffix")
        return urls
    }

    private fun isManifestNewer(candidate: UpdateManifest, current: UpdateManifest): Boolean {
        if (candidate.appVersionCode != current.appVersionCode) {
            return candidate.appVersionCode > current.appVersionCode
        }
        return OtaVerifier.compareSemver(candidate.coreVersion, current.coreVersion) > 0
    }

    private fun fetchSignedManifest(manual: Boolean, activeCoreVersion: String): UpdateManifest? {
        var best: UpdateManifest? = null
        for (url in buildOtaCandidateUrls(MANIFEST_FILE_NAME, bustCache = manual)) {
            val body = httpGetBytes(url, timeoutMs = 8_000)?.toString(Charsets.UTF_8) ?: continue
            val parsed = parseAndVerifyManifest(body)
            if (parsed == null) {
                Log.w(TAG, "Rejected manifest from $url (invalid JSON or ECDSA signature)")
                continue
            }
            if (best == null || isManifestNewer(parsed, best)) {
                best = parsed
            }
            // Only short-circuit early once we actually found a newer APK or newer JS core;
            // if a CDN edge POP serves a stale signed manifest <= current version, keep probing other sources!
            val foundNewerApk = parsed.appVersionCode > BuildConfig.VERSION_CODE
            val foundNewerCore =
                OtaVerifier.compareSemver(parsed.coreVersion, activeCoreVersion) > 0 &&
                    OtaVerifier.compareSemver(parsed.coreVersion, BuildConfig.BUNDLED_CORE_VERSION) > 0
            if (foundNewerApk || foundNewerCore) {
                return best
            }
        }
        return best
    }

    private fun parseAndVerifyManifest(rawJson: String): UpdateManifest? {
        return runCatching {
            val root = JSONObject(rawJson)
            val payloadJson = root.optString("payloadJson", "")
            val signature = root.optString("signature", "")
            if (!OtaVerifier.verifyManifestSignature(payloadJson, signature)) {
                return@runCatching null
            }
            val payload = JSONObject(payloadJson)
            val appCode = payload.getInt("appVersionCode")
            val appName = payload.getString("appVersionName")
            val apkUrl = payload.getString("apkUrl")
            val apkSha = payload.getString("apkSha256")
            val coreVersion = payload.getString("coreVersion")
            val coreSha = payload.getString("coreSha256")
            val minAppCode = payload.optInt("minAppVersionCode", 1)
            val changelog = payload.optString("changelog", "")
            UpdateManifest(
                appVersionCode = appCode,
                appVersionName = appName,
                apkUrl = apkUrl,
                apkSha256 = apkSha,
                coreVersion = coreVersion,
                coreSha256 = coreSha,
                minAppVersionCode = minAppCode,
                changelog = changelog
            )
        }.getOrNull()
    }

    private fun downloadAndStageOtaCore(manifest: UpdateManifest): Boolean {
        for (url in buildOtaCandidateUrls(OTA_FILE_NAME, bustCache = true)) {
            val bytes = httpGetBytes(url, timeoutMs = 12_000) ?: continue
            val actualSha = OtaVerifier.sha256Hex(bytes)
            if (!actualSha.equals(manifest.coreSha256, ignoreCase = true)) {
                Log.w(TAG, "OTA JS SHA-256 mismatch from $url")
                continue
            }
            val tmpFile = File(otaDir(), "$OTA_FILE_NAME.tmp")
            FileOutputStream(tmpFile).use { it.write(bytes) }
            val dest = otaCoreFile()
            if (dest.exists()) dest.delete()
            if (tmpFile.renameTo(dest)) {
                prefs.edit()
                    .putString(KEY_OTA_CORE_VERSION, manifest.coreVersion)
                    .putString(KEY_OTA_CORE_SHA256, manifest.coreSha256)
                    .apply()
                Log.i(TAG, "Staged verified OTA core v${manifest.coreVersion}")
                return true
            }
        }
        return false
    }

    fun downloadAndVerifyApk(
        manifest: UpdateManifest,
        onProgress: (Int) -> Unit,
        onResult: (File?, String?) -> Unit
    ) {
        ioExecutor.execute {
            val urls = mutableListOf<String>()
            val custom = getMirrorPrefix()
            if (custom.isNotEmpty()) {
                urls.add("$custom${manifest.apkUrl}")
            }
            for (mirror in DEFAULT_RELEASE_MIRRORS) {
                urls.add("$mirror${manifest.apkUrl}")
            }
            urls.add(manifest.apkUrl)

            val targetFile = File(updateCacheDir(), "hongshuzhu-v${manifest.appVersionName}.apk")
            var lastError = "下载失败"

            for (url in urls) {
                val ok = downloadFileWithProgress(url, targetFile, onProgress)
                if (!ok) {
                    lastError = "节点不可达，已尝试全部镜像源"
                    continue
                }
                val actualSha = OtaVerifier.sha256Hex(targetFile)
                if (actualSha.equals(manifest.apkSha256, ignoreCase = true)) {
                    onResult(targetFile, null)
                    return@execute
                } else {
                    targetFile.delete()
                    lastError = "APK 校验失败（SHA-256 不匹配），已拦截"
                    Log.w(TAG, "APK SHA-256 mismatch from $url")
                }
            }

            onResult(null, lastError)
        }
    }

    fun buildInstallIntent(apkFile: File): Intent {
        val uri: Uri = FileProvider.getUriForFile(
            appContext,
            "${appContext.packageName}.fileprovider",
            apkFile
        )
        return Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    }

    private fun httpGetBytes(urlStr: String, timeoutMs: Int): ByteArray? {
        return runCatching {
            val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                connectTimeout = timeoutMs
                readTimeout = timeoutMs
                instanceFollowRedirects = true
                useCaches = false
                setRequestProperty("User-Agent", "HongShuZhu/${BuildConfig.VERSION_NAME}")
                setRequestProperty("Cache-Control", "no-cache, no-store")
                setRequestProperty("Pragma", "no-cache")
            }
            try {
                if (conn.responseCode !in 200..299) return@runCatching null
                conn.inputStream.use { it.readBytes() }
            } finally {
                conn.disconnect()
            }
        }.getOrNull()
    }

    private fun downloadFileWithProgress(
        urlStr: String,
        destFile: File,
        onProgress: (Int) -> Unit
    ): Boolean {
        return runCatching {
            val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                connectTimeout = 10_000
                readTimeout = 25_000
                instanceFollowRedirects = true
                setRequestProperty("User-Agent", "HongShuZhu/${BuildConfig.VERSION_NAME}")
            }
            try {
                if (conn.responseCode !in 200..299) return@runCatching false
                val total = conn.contentLengthLong
                val tmp = File(destFile.parentFile, "${destFile.name}.part")
                conn.inputStream.use { input ->
                    FileOutputStream(tmp).use { output ->
                        val buf = ByteArray(16 * 1024)
                        var downloaded = 0L
                        var lastPct = -1
                        while (true) {
                            val read = input.read(buf)
                            if (read <= 0) break
                            output.write(buf, 0, read)
                            downloaded += read
                            if (total > 0) {
                                val pct = ((downloaded * 100) / total).toInt().coerceIn(0, 100)
                                if (pct != lastPct) {
                                    lastPct = pct
                                    onProgress(pct)
                                }
                            }
                        }
                    }
                }
                if (destFile.exists()) destFile.delete()
                tmp.renameTo(destFile)
            } finally {
                conn.disconnect()
            }
        }.getOrDefault(false)
    }
}
