package io.github.hongshuzhu.app

import android.webkit.JavascriptInterface

class HszJsBridge(
    private val onSaveImage: (String) -> Unit,
    private val onThemeChange: (String) -> Unit,
    private val onPullRefreshEnabled: (Boolean) -> Unit,
    private val onToast: (String) -> Unit,
    private val onReload: () -> Unit
) {
    @JavascriptInterface
    fun saveImage(url: String) {
        if (url.startsWith("https://") || url.startsWith("http://")) {
            onSaveImage(url)
        }
    }

    @JavascriptInterface
    fun onThemeChanged(theme: String) {
        onThemeChange(theme)
    }

    @JavascriptInterface
    fun setPullRefreshEnabled(enabled: Boolean) {
        onPullRefreshEnabled(enabled)
    }

    @JavascriptInterface
    fun showToast(message: String) {
        if (message.isNotBlank()) {
            onToast(message)
        }
    }

    @JavascriptInterface
    fun reloadPage() {
        onReload()
    }

    @JavascriptInterface
    fun getAppVersion(): String = BuildConfig.VERSION_NAME
}
