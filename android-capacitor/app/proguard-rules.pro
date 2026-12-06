# Capacitor Plugin & Annotation rules (targeted so R8 can shrink/optimize unused code)
-keep public class * extends com.getcapacitor.Plugin {
    public *;
}
-keep @com.getcapacitor.annotation.CapacitorPlugin public class * {
    public *;
}
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod public *;
}

# Bridge & Webview Javascript interface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}

# App entry point
-keep public class com.fridge.ai.MainActivity

# Google Play Services & Coroutines warnings (libraries ship their own consumer ProGuard rules)
-dontwarn com.google.android.gms.**
-dontwarn kotlinx.coroutines.**

# Preserve source file and line numbers for Google Play stack traces and deobfuscation
-keepattributes SourceFile,LineNumberTable,*Annotation*
-renamesourcefileattribute SourceFile
