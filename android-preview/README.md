# Houttuynia Lab Android preview

Standalone WebView shell, Android 8.0+. Preview package is separate from the PWA; temporary signing identity, not intended for permanent distribution. No keys or credentials are committed. Build with Android platform 35, build-tools 35, JDK or ECJ, and a locally generated keystore (alias preview). Set ANDROID_PLATFORM_JAR, ANDROID_BUILD_TOOLS, HT_KEYSTORE, HT_SIGNING_PASSWORD. Run ./build.sh. Real device tests required: sign-in, cloud albums, HEIC, ledger image export, no-VPN connections and local storage separation. Existing website not modified.
