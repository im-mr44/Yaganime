# Yaga — local-first anime app baseline

The primary app baseline uses Expo Router and `expo-video`, with a local-only Node.js Bridge for stream resolution. The app plays returned CDN URLs directly; the Bridge does not relay video bytes.

**This repository's app catalog and Bridge resolver contain mock/placeholder data only.** The sample stream URL uses the reserved `.invalid` domain and will not play. No real catalog, provider scraping, network pairing, tunnels, paid proxies, firewalls, or video-byte proxying are part of this Expo baseline.

## Run the local Bridge

In one terminal:

```bash
cd bridge-server
npm install
npm run dev
```

The server binds only to `127.0.0.1`. To use another local port:

```bash
BRIDGE_PORT=3001 npm run dev
```

The app's default Bridge URL is `http://127.0.0.1:3000`; change it in Settings if the port differs.

## Run the Expo app

In another terminal from the repository root:

```bash
npm install
npm run start -- --localhost
```

Then open the app in a local simulator or web preview from the Expo CLI. Loopback-only Bridge binding intentionally does not make the server available to phones or other LAN devices.

The app persists the Bridge URL in device storage. Its only registered module is labeled **Mock Bridge (placeholder)**; its sample title and episode are placeholders as well.

## Project layout

- `app/` — Expo Router splash gate, Home/Favourites/Cache/Settings tabs, search, title and player routes.
- `src/bridge/` — Bridge client and persisted local Bridge URL.
- `src/modules/` — module types, registry and placeholder module registration.
- `src/catalog/` — clearly marked demo-only catalog.
- `src/services/` and `src/state/` — typed catalog adapters and persisted library state.
- `src/state/resolverCache.ts` — bounded in-memory stream-resolution cache used by the Cache tab.
- `src/types/media.ts` — shared catalog, module, search and playback contracts.
- `bridge-server/` — loopback-only JSON resolver endpoint.

Run the app contract checks from the repository root with:

```bash
cd bridge-server
node --import tsx --test ../tests/contracts.test.mjs
```

## Legacy Android files

The original Android/Gradle and bundled Python sources remain in the repository unchanged. They are separate from the Expo app and are not loaded by its module registry or Bridge.

## Existing Android workflow

The `Build Yaga APK` GitHub Actions workflow still builds the legacy Android/Gradle app and uploads its debug APK. It does not build the Expo app.

## Legal and source notices

The original `ANIMEDL-LICENSE`, `ANIMEDL-NOTICE.md`, and `LICENSES/` files are retained for the legacy sources. Follow applicable copyright, provider terms, and local law.
