# Build notes

The GitHub Actions workflow is the intended build route. It compiles the Android application and embeds Python 3.12 plus the provider modules through Chaquopy.

The project deliberately does not copy the Linux `N_m3u8DL-RE` executable from the original archive. Android downloads are performed by the app's Python bridge, while playback uses Media3. This avoids trying to execute an x86-64 Linux binary on Android ARM devices.

For local builds, install JDK 17, Python 3.12, Android SDK platform 35/build-tools 35.0.0, and Gradle 8.9, then run:

```bash
gradle --no-daemon assembleDebug
```

APK output:

```text
app/build/outputs/apk/debug/app-debug.apk
```
