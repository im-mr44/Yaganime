# Yaga — Android anime app

This repository is an Android application built around the anime-provider engine supplied in `AnimeDL-main.zip`.

## What is included

- Native Android app UI (Kotlin + Jetpack Compose).
- The supplied `anime_sources` provider modules, embedded into Android with Chaquopy.
- Source selection, anime search, episode listing, stream resolution, playback and local downloads.
- HLS playback using AndroidX Media3.
- A simple HLS downloader for ordinary media playlists and AES-128 encrypted segments, plus direct media downloads.
- GitHub Actions workflow which builds a debug APK and publishes it as a downloadable workflow artifact.

## Build an APK on GitHub

1. Create or open your GitHub repository.
2. Upload **the contents of this folder** to the repository root (not the enclosing `Yaga-Android` folder).
3. Commit to the `main` branch.
4. Open **Actions → Build Yaga APK**.
5. Wait for the `android-apk` job to finish, then open its run and download **Yaga-debug-apk** under Artifacts.

A push to `main` also starts the workflow automatically. The workflow uses Java 17, Python 3.12, Android SDK 35, Gradle 8.9, and Chaquopy 17.2.0.

## Current app flow

1. Select an anime provider.
2. Search for an anime title.
3. Tap a result to load its episodes.
4. Tap an episode to resolve stream options.
5. Tap **WATCH** to play, or **SAVE** to download into the app's private `Downloads/Yaga` directory.

## Important compatibility notes

The supplied engine was originally designed for desktop/server Python. The Android app embeds the provider modules with Chaquopy rather than attempting to run the Linux downloader executable. The app calls provider search/episode/resolve methods directly.

Some original providers use `curl_cffi` to impersonate browser TLS fingerprints. Android does not include the native `curl_cffi` transport here, so a small compatibility shim routes those calls through ordinary Requests and ignores the `impersonate` option. This means sources which strictly require browser TLS impersonation may reject requests; the other sources remain available. This is a transport limitation, not a conversion of the scraper logic.

The in-app HLS downloader supports ordinary HLS playlists and AES-128 segment encryption. DRM-protected streams, SAMPLE-AES, unusual byte-range playlists, and some fragmented-MP4 playlists are not supported. A source may also change its website and break its scraper; provider errors are shown in the app rather than hidden.

The debug APK is not a Play Store release. A release build needs a signing key and a separate release workflow. Do not commit signing keys or passwords to GitHub.

## Project layout

- `app/src/main/java/com/yaga/anime/` — Android UI, playback and app integration.
- `app/src/main/python/anime_sources/` — supplied anime provider engine.
- `app/src/main/python/yaga_engine.py` — JSON bridge between Kotlin and Python.
- `app/src/main/python/curl_cffi/` — Android Requests fallback shim.
- `.github/workflows/android.yml` — automated APK build.

## Legal and source notices

Provider websites and the included upstream components have their own terms and licenses. Respect applicable copyright, provider terms, and local law. The original AnimeDL license and notices are retained in this repository.
