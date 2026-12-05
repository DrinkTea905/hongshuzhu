package io.github.hongshuzhu.app

import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.ActivityInfo
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.view.View
import android.webkit.ConsoleMessage
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import androidx.webkit.ScriptHandler
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

class MainActivity : AppCompatActivity() {

    companion object {
        private const val START_URL = "https://www.xiaohongshu.com/explore"
        private const val DESKTOP_CHROME_UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
                "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        private const val OTA_WATCHDOG_MS = 5_000L
    }

    private lateinit var rootContainer: FrameLayout
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private lateinit var webView: WebView
    private lateinit var loadingProgress: ProgressBar
    private lateinit var fullscreenContainer: FrameLayout
    private lateinit var updateManager: UpdateManager
    private lateinit var activeCore: ActiveCoreScript

    private val mainHandler = Handler(Looper.getMainLooper())
    private var docStartScriptHandler: ScriptHandler? = null
    private var coreReadyConfirmed = false
    private var otaWatchdogRunnable: Runnable? = null

    private var customView: View? = null
    private var customViewCallback: WebChromeClient.CustomViewCallback? = null
    private var lastBackPressedAt: Long = 0L

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        rootContainer = findViewById(R.id.rootContainer)
        swipeRefresh = findViewById(R.id.swipeRefresh)
        webView = findViewById(R.id.webView)
        loadingProgress = findViewById(R.id.loadingProgress)
        fullscreenContainer = findViewById(R.id.fullscreenContainer)

        updateManager = UpdateManager(this)
        activeCore = updateManager.loadActiveCoreScript()

        applyWindowInsets()
        configureWebView()
        configurePullToRefresh()
        configureBackHandling()

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
        } else {
            webView.loadUrl(START_URL)
        }

        // Background auto-update check (12h cooldown; runs immediately on first launch)
        mainHandler.postDelayed({
            if (!isFinishing && !isDestroyed) {
                triggerUpdateCheck(manual = false)
            }
        }, 2_500L)
    }

    private fun applyWindowInsets() {
        ViewCompat.setOnApplyWindowInsetsListener(rootContainer) { view, insets ->
            val systemBars = insets.getInsets(WindowInsetsCompat.Type.systemBars())
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            val bottomPadding = maxOf(systemBars.bottom, ime.bottom)
            view.setPadding(systemBars.left, systemBars.top, systemBars.right, bottomPadding)
            insets
        }
    }

    private fun registerDocumentStartScript() {
        docStartScriptHandler?.remove()
        docStartScriptHandler = null
        if (activeCore.script.isNotEmpty() &&
            WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
        ) {
            docStartScriptHandler = WebViewCompat.addDocumentStartJavaScript(
                webView,
                activeCore.script,
                setOf("https://www.xiaohongshu.com", "https://xiaohongshu.com")
            )
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val cookieManager = CookieManager.getInstance()
        cookieManager.setAcceptCookie(true)
        cookieManager.setAcceptThirdPartyCookies(webView, true)

        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            useWideViewPort = false
            loadWithOverviewMode = false
            textZoom = 100
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            userAgentString = DESKTOP_CHROME_UA
        }

        if (WebViewFeature.isFeatureSupported(WebViewFeature.REQUESTED_WITH_HEADER_ALLOW_LIST)) {
            WebSettingsCompat.setRequestedWithHeaderOriginAllowList(webView.settings, emptySet())
        }

        registerDocumentStartScript()

        val bridge = HszJsBridge(
            onSaveImage = { url -> handleSaveImage(url) },
            onThemeChange = { theme -> runOnUiThread { applySystemBarTheme(theme) } },
            onPullRefreshEnabled = { enabled -> runOnUiThread { swipeRefresh.isEnabled = enabled } },
            onToast = { msg -> runOnUiThread { showToast(msg) } },
            onReload = { runOnUiThread { webView.reload() } },
            onCoreReady = { _ -> runOnUiThread { markCoreReady() } },
            onCheckUpdates = { manual -> runOnUiThread { triggerUpdateCheck(manual) } },
            onGetUpdateInfo = { updateManager.getUpdateInfoJson(activeCore) },
            onSetUpdateMirror = { prefix ->
                updateManager.setMirrorPrefix(prefix)
                runOnUiThread {
                    showToast(
                        if (prefix.isBlank()) "已恢复默认更新镜像" else "已保存自定义更新镜像"
                    )
                }
            },
            onResetOtaCore = {
                updateManager.clearOtaCore()
                runOnUiThread {
                    activeCore = updateManager.loadActiveCoreScript()
                    registerDocumentStartScript()
                    showToast("已恢复内置规则，正在刷新…")
                    webView.reload()
                }
            }
        )
        webView.addJavascriptInterface(bridge, "HszBridge")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(
                view: WebView?,
                request: WebResourceRequest?
            ): Boolean {
                val uri = request?.url ?: return false
                val scheme = uri.scheme?.lowercase() ?: return false
                val rawUrl = uri.toString().lowercase()

                if (scheme in setOf("xhsdiscover", "xhs", "intent", "market", "snssdk") ||
                    rawUrl.contains("xiaohongshu.com/download") ||
                    rawUrl.contains("xiaohongshu.com/app")
                ) {
                    showToast(getString(R.string.blocked_app_launch))
                    return true
                }

                if (scheme != "http" && scheme != "https") {
                    return true
                }

                val host = uri.host?.lowercase() ?: ""
                val isInternal = host == "xiaohongshu.com" ||
                    host.endsWith(".xiaohongshu.com") ||
                    host.endsWith(".xhscdn.com") ||
                    host.endsWith(".xhslink.com")

                if (!isInternal) {
                    runCatching {
                        startActivity(Intent(Intent.ACTION_VIEW, uri))
                    }
                    return true
                }

                return false
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: Bitmap?) {
                super.onPageStarted(view, url, favicon)
                loadingProgress.visibility = View.VISIBLE
                if (url?.contains("xiaohongshu.com") == true) {
                    coreReadyConfirmed = false
                    injectFallbackScript(view)
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                swipeRefresh.isRefreshing = false
                loadingProgress.visibility = View.GONE
                if (url?.contains("xiaohongshu.com") == true) {
                    injectFallbackScript(view)
                    armOtaWatchdogIfNeeded()
                }
                CookieManager.getInstance().flush()
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                if (consoleMessage != null) {
                    val msg = consoleMessage.message()
                    if (msg.contains("[HSZ]") ||
                        consoleMessage.messageLevel() == ConsoleMessage.MessageLevel.ERROR
                    ) {
                        Log.d(
                            "HongShuZhu",
                            "[JS:${consoleMessage.messageLevel()}] $msg (${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})"
                        )
                    }
                }
                return super.onConsoleMessage(consoleMessage)
            }

            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                loadingProgress.progress = newProgress
                if (newProgress >= 95) {
                    loadingProgress.visibility = View.GONE
                }
            }

            override fun onShowCustomView(view: View?, callback: CustomViewCallback?) {
                if (view == null) return
                if (customView != null) {
                    callback?.onCustomViewHidden()
                    return
                }
                customView = view
                customViewCallback = callback
                fullscreenContainer.addView(view)
                fullscreenContainer.visibility = View.VISIBLE
                swipeRefresh.visibility = View.GONE
                requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_SENSOR
                setFullscreenSystemBars(true)
            }

            override fun onHideCustomView() {
                exitFullscreenVideo()
            }
        }
    }

    private fun injectFallbackScript(view: WebView?) {
        if (view != null && activeCore.script.isNotEmpty()) {
            view.evaluateJavascript(activeCore.script, null)
        }
    }

    private fun markCoreReady() {
        coreReadyConfirmed = true
        otaWatchdogRunnable?.let { mainHandler.removeCallbacks(it) }
        otaWatchdogRunnable = null
    }

    private fun armOtaWatchdogIfNeeded() {
        if (!activeCore.isOta || coreReadyConfirmed) return
        otaWatchdogRunnable?.let { mainHandler.removeCallbacks(it) }
        val badVersion = activeCore.version
        val task = Runnable {
            if (!coreReadyConfirmed && activeCore.isOta && !isFinishing) {
                updateManager.rollbackAndBlacklist(badVersion)
                activeCore = updateManager.loadActiveCoreScript()
                registerDocumentStartScript()
                showToast("热更新规则异常，已自动回退到内置稳定版")
                webView.reload()
            }
        }
        otaWatchdogRunnable = task
        mainHandler.postDelayed(task, OTA_WATCHDOG_MS)
    }

    private fun triggerUpdateCheck(manual: Boolean) {
        if (manual) {
            showToast("正在检查更新…")
        }
        updateManager.checkForUpdates(manual, activeCore.version) { outcome ->
            runOnUiThread {
                if (isFinishing || isDestroyed) return@runOnUiThread
                when (outcome) {
                    is UpdateCheckOutcome.ApkUpdateAvailable -> {
                        if (outcome.coreUpdatedTo != null) {
                            showToast("规则已预更新至 v${outcome.coreUpdatedTo}")
                        }
                        showApkUpdateDialog(outcome.manifest)
                    }

                    is UpdateCheckOutcome.CoreUpdatedOnly -> {
                        showToast("阅读规则已更新至 v${outcome.newCoreVersion}，下次启动自动生效")
                    }

                    UpdateCheckOutcome.UpToDate -> {
                        if (manual) {
                            showToast("当前已是最新版本 (v${BuildConfig.VERSION_NAME})")
                        }
                    }

                    is UpdateCheckOutcome.Failed -> {
                        if (manual) {
                            showToast("检查更新失败：${outcome.reason}")
                        }
                    }
                }
            }
        }
    }

    private fun showApkUpdateDialog(manifest: UpdateManifest) {
        val message = buildString {
            append("当前版本：v${BuildConfig.VERSION_NAME}\n")
            append("最新版本：v${manifest.appVersionName}\n\n")
            if (manifest.changelog.isNotBlank()) {
                append(manifest.changelog.trim())
            } else {
                append("包含体验优化与问题修复，支持保留登录态直接覆盖安装。")
            }
        }

        AlertDialog.Builder(this)
            .setTitle("发现红薯猪新版本 v${manifest.appVersionName}")
            .setMessage(message)
            .setPositiveButton("立即更新") { _, _ ->
                startApkDownloadAndInstall(manifest)
            }
            .setNegativeButton("稍后再说", null)
            .setNeutralButton("忽略此版本") { _, _ ->
                updateManager.ignoreAppVersion(manifest.appVersionCode)
                showToast("已忽略 v${manifest.appVersionName}")
            }
            .show()
    }

    private fun startApkDownloadAndInstall(manifest: UpdateManifest) {
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(56, 36, 56, 20)
        }
        val statusText = TextView(this).apply {
            text = "正在下载安装包 v${manifest.appVersionName}…"
            textSize = 14f
        }
        val progressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100
            progress = 0
            isIndeterminate = false
        }
        container.addView(statusText)
        container.addView(progressBar)

        val progressDialog = AlertDialog.Builder(this)
            .setTitle("下载更新")
            .setView(container)
            .setCancelable(false)
            .create()
        progressDialog.show()

        updateManager.downloadAndVerifyApk(
            manifest,
            onProgress = { pct ->
                runOnUiThread {
                    progressBar.progress = pct
                    statusText.text = "正在下载安装包 v${manifest.appVersionName}… $pct%"
                }
            },
            onResult = { apkFile, err ->
                runOnUiThread {
                    if (progressDialog.isShowing) {
                        progressDialog.dismiss()
                    }
                    if (isFinishing || isDestroyed) return@runOnUiThread

                    if (apkFile != null) {
                        launchApkInstaller(apkFile)
                    } else {
                        AlertDialog.Builder(this)
                            .setTitle("应用内下载失败")
                            .setMessage("${err ?: "网络异常"}\n\n可改用系统浏览器打开 GitHub Release 下载，或稍后在 Aa 抽屉设置自定义镜像。")
                            .setPositiveButton("浏览器下载") { _, _ ->
                                runCatching {
                                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(manifest.apkUrl)))
                                }
                            }
                            .setNegativeButton("取消", null)
                            .show()
                    }
                }
            }
        )
    }

    private fun launchApkInstaller(apkFile: java.io.File) {
        if (!packageManager.canRequestPackageInstalls()) {
            AlertDialog.Builder(this)
                .setTitle("需要允许安装未知应用")
                .setMessage("安装包已通过安全校验。请先在系统设置中允许「红薯猪」安装应用，授权后返回再点击更新即可直接覆盖升级。")
                .setPositiveButton("去开启") { _, _ ->
                    val intent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:$packageName")
                    )
                    runCatching { startActivity(intent) }
                }
                .setNegativeButton("取消", null)
                .show()
            return
        }
        val installIntent = updateManager.buildInstallIntent(apkFile)
        runCatching {
            startActivity(installIntent)
        }.onFailure {
            showToast("调起系统安装器失败，请稍后重试")
        }
    }

    private fun configurePullToRefresh() {
        swipeRefresh.setColorSchemeColors(getColor(R.color.hsz_accent))
        swipeRefresh.setOnChildScrollUpCallback { _, _ ->
            webView.scrollY > 0
        }
        swipeRefresh.setOnRefreshListener {
            webView.evaluateJavascript(
                "Boolean(window.__HSZ_CAN_PULL_REFRESH__ && window.__HSZ_CAN_PULL_REFRESH__())"
            ) { result ->
                if (result == "false") {
                    swipeRefresh.isRefreshing = false
                } else {
                    webView.reload()
                }
            }
        }
    }

    private fun configureBackHandling() {
        onBackPressedDispatcher.addCallback(
            this,
            object : OnBackPressedCallback(true) {
                override fun handleOnBackPressed() {
                    if (customView != null) {
                        exitFullscreenVideo()
                        return
                    }
                    webView.evaluateJavascript(
                        "Boolean(window.__HSZ_HANDLE_BACK__ && window.__HSZ_HANDLE_BACK__())"
                    ) { result ->
                        if (result == "true") {
                            return@evaluateJavascript
                        }
                        if (webView.canGoBack()) {
                            webView.goBack()
                        } else {
                            val now = System.currentTimeMillis()
                            if (now - lastBackPressedAt < 2000L) {
                                finish()
                            } else {
                                lastBackPressedAt = now
                                showToast(getString(R.string.press_again_to_exit))
                            }
                        }
                    }
                }
            }
        )
    }

    private fun handleSaveImage(url: String) {
        runOnUiThread { showToast(getString(R.string.saving_image)) }
        ImageSaver.saveToGallery(this, url, DESKTOP_CHROME_UA) { ok ->
            runOnUiThread {
                showToast(
                    getString(
                        if (ok) R.string.save_image_success else R.string.save_image_failed
                    )
                )
            }
        }
    }

    private fun applySystemBarTheme(theme: String) {
        val (bgColor, lightIcons) = when (theme) {
            "dark" -> Color.parseColor("#111214") to false
            "sepia" -> Color.parseColor("#F6EFE2") to true
            else -> Color.parseColor("#FFFFFF") to true
        }
        rootContainer.setBackgroundColor(bgColor)
        @Suppress("DEPRECATION")
        window.statusBarColor = bgColor
        @Suppress("DEPRECATION")
        window.navigationBarColor = bgColor
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.isAppearanceLightStatusBars = lightIcons
        controller.isAppearanceLightNavigationBars = lightIcons
    }

    private fun exitFullscreenVideo() {
        val view = customView ?: return
        fullscreenContainer.removeView(view)
        fullscreenContainer.visibility = View.GONE
        swipeRefresh.visibility = View.VISIBLE
        customView = null
        customViewCallback?.onCustomViewHidden()
        customViewCallback = null
        requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        setFullscreenSystemBars(false)
    }

    private fun setFullscreenSystemBars(hide: Boolean) {
        val controller = WindowCompat.getInsetsController(window, window.decorView)
        controller.systemBarsBehavior =
            WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        if (hide) {
            controller.hide(WindowInsetsCompat.Type.systemBars())
        } else {
            controller.show(WindowInsetsCompat.Type.systemBars())
        }
    }

    private fun showToast(message: String) {
        Toast.makeText(this, message, Toast.LENGTH_SHORT).show()
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        webView.saveState(outState)
    }

    override fun onPause() {
        super.onPause()
        CookieManager.getInstance().flush()
        webView.onPause()
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
    }

    override fun onStop() {
        super.onStop()
        CookieManager.getInstance().flush()
    }

    override fun onDestroy() {
        otaWatchdogRunnable?.let { mainHandler.removeCallbacks(it) }
        exitFullscreenVideo()
        webView.destroy()
        super.onDestroy()
    }
}
