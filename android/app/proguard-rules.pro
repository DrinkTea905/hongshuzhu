# Keep JavascriptInterface methods exposed to WebView
-keepclassmembers class io.github.hongshuzhu.app.HszJsBridge {
    @android.webkit.JavascriptInterface <methods>;
}
-keepattributes JavascriptInterface
