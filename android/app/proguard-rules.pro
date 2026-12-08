# JNI 진입점과 native 메서드 이름은 R8 이 바꾸면 안 된다.
-keep class com.hsh88888.rustbrain.NativeBrain { *; }
-keepclasseswithmembernames,includedescriptorclasses class * {
    native <methods>;
}
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
