package io.github.hongshuzhu.app

import android.annotation.SuppressLint
import android.content.Intent
import android.content.pm.ActivityInfo
import android.graphics.Bitmap
import android.graphics.Color
import android.os.Bundle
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
import android.widget.ProgressBar
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.swiperefreshlayout.widget.SwipeRefreshLayout
import androidx.webkit.WebSettingsCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

class MainActivity : AppCompatActivity() {

    companion object {
        private const val START_URL = "https://www.xiaohongshu.com/explore"
        private const val DESKTOP_CHROME_UA =
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
                "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        private const val INJECT_ASSET_PATH = "inject/hongshuzhu-core.js"
    }

    private lateinit var rootContainer: FrameLayout
    private lateinit var swipeRefresh: SwipeRefreshLayout
    private lateinit var webView: WebView
    private lateinit var loadingProgress: ProgressBar
    private lateinit var fullscreenContainer: FrameLayout

    private var coreScript: String = ""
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

        coreScript = loadInjectedScript()
        applyWindowInsets()
        configureWebView()
        configurePullToRefresh()
        configureBackHandling()

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState)
        } else {
            webView.loadUrl(START_URL)
        }
    }

    private fun loadInjectedScript(): String {
        return runCatching {
            assets.open(INJECT_ASSET_PATH).bufferedReader(Charsets.UTF_8).use { it.readText() }
        }.getOrDefault("")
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
            // Force 1:1 mobile viewport density even with Desktop Chrome UA
            useWideViewPort = false
            loadWithOverviewMode = false
            textZoom = 100
            setSupportZoom(true)
            builtInZoomControls = true
            displayZoomControls = false
            mediaPlaybackRequiresUserGesture = false
            mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            // Clean Desktop Chrome UA without "; wv)" marker
            userAgentString = DESKTOP_CHROME_UA
        }

        // Prevent leaking X-Requested-With package header to Xiaohongshu
        if (WebViewFeature.isFeatureSupported(WebViewFeature.REQUESTED_WITH_HEADER_ALLOW_LIST)) {
            WebSettingsCompat.setRequestedWithHeaderOriginAllowList(webView.settings, emptySet())
        }

        // Inject core script before page scripts execute when supported by System WebView
        if (coreScript.isNotEmpty() &&
            WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
        ) {
            WebViewCompat.addDocumentStartJavaScript(
                webView,
                coreScript,
                setOf("https://www.xiaohongshu.com", "https://xiaohongshu.com")
            )
        }

        val bridge = HszJsBridge(
            onSaveImage = { url -> handleSaveImage(url) },
            onThemeChange = { theme -> runOnUiThread { applySystemBarTheme(theme) } },
            onPullRefreshEnabled = { enabled -> runOnUiThread { swipeRefresh.isEnabled = enabled } },
            onToast = { msg -> runOnUiThread { showToast(msg) } },
            onReload = { runOnUiThread { webView.reload() } }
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

                // Strictly block native App-launch schemes & app download redirects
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
                    injectFallbackScript(view)
                }
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                swipeRefresh.isRefreshing = false
                loadingProgress.visibility = View.GONE
                if (url?.contains("xiaohongshu.com") == true) {
                    injectFallbackScript(view)
                }
                CookieManager.getInstance().flush()
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                if (consoleMessage != null) {
                    val msg = consoleMessage.message()
                    if (msg.contains("[HSZ]") || consoleMessage.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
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
        if (view != null && coreScript.isNotEmpty()) {
            view.evaluateJavascript(coreScript, null)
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
        exitFullscreenVideo()
        webView.destroy()
        super.onDestroy()
    }
}
