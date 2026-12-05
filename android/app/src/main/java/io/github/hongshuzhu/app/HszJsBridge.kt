package io.github.hongshuzhu.app

import android.webkit.JavascriptInterface

class HszJsBridge(
    private val onSaveImage: (String) -> Unit,
    private val onThemeChange: (String) -> Unit,
    private val onPullRefreshEnabled: (Boolean) -> Unit,
    private val onToast: (String) -> Unit,
    private val onReload: () -> Unit,
    private val onCoreReady: (String) -> Unit,
    private val onCheckUpdates: (Boolean) -> Unit,
    private val onGetUpdateInfo: () -> String,
    private val onSetUpdateMirror: (String) -> Unit,
    private val onResetOtaCore: () -> Unit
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
    fun notifyCoreReady(version: String) {
        onCoreReady(version)
    }

    @JavascriptInterface
    fun checkForUpdates(manual: Boolean) {
        onCheckUpdates(manual)
    }

    @JavascriptInterface
    fun getUpdateInfo(): String = onGetUpdateInfo()

    @JavascriptInterface
    fun setUpdateMirror(prefix: String) {
        onSetUpdateMirror(prefix)
    }

    @JavascriptInterface
    fun resetOtaCore() {
        onResetOtaCore()
    }

    @JavascriptInterface
    fun getAppVersion(): String = BuildConfig.VERSION_NAME
}
