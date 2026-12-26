# Snow Global Android app

This repository now includes a native Android WebView shell for the existing website.

- Package: `com.snowglobal.messenger`
- Minimum Android: 6.0 (API 23)
- Website: https://timur5784837373.github.io/telegram-messenger/
- The app loads the live website over HTTPS. Website updates appear in the app without rebuilding the APK.
- Internet access is required. This app does not bypass ISP, GitHub Pages, or Supabase network restrictions.
- Login state is kept by the website in WebView storage on that device.

## Build APK

GitHub Actions builds a debug APK automatically after changes to the Android project on the `android-app` branch. It can also be started manually:

1. Open the repository's Actions tab.
2. Select **Build Snow Global APK**.
3. Press **Run workflow** on branch `android-app`.
4. When the run completes, open it and download the `snow-global-android-debug` artifact.

The debug APK is for testing. A release APK for public distribution needs a separately configured signing key. Do not put signing passwords or private keys in source files.

## Security and permissions

JavaScript and DOM storage are enabled because the messenger requires them. The app does not expose a JavaScript-to-native bridge, blocks cleartext HTTP and mixed content, and asks Android for microphone/camera permission only when a web call requests it. External links open in the device browser.
