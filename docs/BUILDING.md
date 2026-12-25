# Building OpenPlay

OpenPlay builds into packages for Linux (`.deb`, `.rpm`, `.AppImage`), Windows (`.exe`, `.msi`, portable
`.zip`), macOS (`.dmg`), Android (`.apk`), iPhone and iPad (`.ipa`), and into a web app that can be
installed from a browser. GitHub Actions makes all of them for a release; this page is for building on
your own machine and for setting up the releases.

## What you need

- **Node.js 22 or newer** and npm
- **Rust** (stable) — <https://rustup.rs>:
  ```
  curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh
  ```
- **Linux** (Debian/Ubuntu) system libraries for Tauri:
  ```
  sudo apt update
  sudo apt install -y build-essential curl wget file libwebkit2gtk-4.1-dev libxdo-dev \
    libssl-dev libayatana-appindicator3-dev librsvg2-dev patchelf
  ```
- **Windows:** the Microsoft C++ Build Tools ("Desktop development with C++") and WebView2,
  which Windows 10 and 11 already have.
- **macOS:** Xcode, from the App Store. iPhone builds need a Mac.

## Get the code and run it

```
git clone https://github.com/asrivastava-curatorial-ws/openplay.git
cd openplay
npm ci
npm run dev            # the web app at http://localhost:1420 (no WiFi hosting in a browser)
npx tauri dev          # the desktop app, with WiFi hosting
npm test               # all tests
npm run build          # type-check and build the web app into dist/
```

`npm run build` first runs `scripts/prepare-assets.mjs`, which copies the chess engines into
`public/engines/` and builds the English word lists and crossword clues into `public/data/` from
npm packages. These generated files are not kept in git.

## Desktop packages

```
npx tauri build                         # every package type for this system
npx tauri build --bundles deb           # only the .deb
npx tauri build --bundles appimage
npx tauri build --target universal-apple-darwin --bundles dmg    # on a Mac, for Apple and Intel
```

The results are in `src-tauri/target/release/bundle/`, for example:

```
sudo apt install ./src-tauri/target/release/bundle/deb/OpenPlay_1.2.0_amd64.deb
```

A `.deb` runs on the Ubuntu or Debian version it was built on and on newer ones. The releases are built
inside Ubuntu 22.04 for that reason.

## Android

You need **Java 17 or newer**, the **Android SDK** with platform tools and build tools, and the
**Android NDK** (28 or newer) — the simplest way is Android Studio's SDK Manager. Then:

```
export JAVA_HOME=/path/to/jdk
export ANDROID_HOME=$HOME/Android/Sdk
export NDK_HOME=$ANDROID_HOME/ndk/<version>
rustup target add aarch64-linux-android armv7-linux-androideabi x86_64-linux-android
npx tauri android init                  # once: creates src-tauri/gen/android
node scripts/mobile-setup.mjs android   # once: icon, full screen, access to the local network
npx tauri android build --apk --target aarch64 armv7 x86_64
```

The unsigned APK is in
`src-tauri/gen/android/app/build/outputs/apk/universal/release/app-universal-release-unsigned.apk`.

`mobile-setup.mjs` keeps the app at target API 36. From API 37 on, Android 17 cuts apps off from the local
network until the player allows it, and WiFi games would not find each other.

### Signing the APK

Android only installs signed apps, and an update must be signed with the same key as the version before
it. So make one key, once, and keep it safe — **if it is lost, everybody has to uninstall OpenPlay before
they can install a newer version**:

```
keytool -genkeypair -v -keystore openplay-release.jks -alias openplay \
  -keyalg RSA -keysize 4096 -validity 10000
```

Give it to the release workflow as repository secrets (never commit the file; `.gitignore` already
leaves `*.jks` out):

```
base64 -w0 openplay-release.jks | gh secret set ANDROID_KEYSTORE_BASE64
gh secret set ANDROID_KEYSTORE_PASSWORD      # asks for the password
gh secret set ANDROID_KEY_PASSWORD           # the same password, unless you chose another
gh secret set ANDROID_KEY_ALIAS --body openplay
```

Without these secrets the workflow signs with a throw-away key. The APK installs, but the next version
will not install over it. With them, a release also gets the `.aab` that the Play Store asks for.

To sign an APK by hand, put it in a folder as `android.apk` and set the same four values:

```
export ANDROID_KEYSTORE_BASE64=$(base64 -w0 openplay-release.jks) ANDROID_KEY_ALIAS=openplay
export ANDROID_KEYSTORE_PASSWORD=… ANDROID_KEY_PASSWORD=…
scripts/sign-android.sh built out
```

## iPhone and iPad

Apple only lets apps run that are signed with an Apple account, so there are three ways:

1. **The web app — free, nothing to sign.** Switch on GitHub Pages once:
   ```
   gh api -X POST repos/asrivastava-curatorial-ws/openplay/pages -f build_type=workflow
   gh workflow run web.yml
   ```
   (or *Settings → Pages → Source: GitHub Actions*). `.github/workflows/web.yml` then publishes the web app
   at <https://asrivastava-curatorial-ws.github.io/openplay/> whenever `main` changes. On the iPhone, open it
   in Safari and choose **Share → Add to Home Screen**. All games work offline from there; WiFi hosting does
   not, but an iPhone can join a match by scanning the host's code.
2. **The unsigned .ipa** from a release, installed with AltStore, SideStore or Sideloadly. These sign it
   with your own free Apple account. Apple lets such an app run for seven days, then it has to be refreshed.
3. **A signed .ipa** with a paid Apple Developer account. Add these secrets and the workflow signs it:

   | secret | value |
   |---|---|
   | `APPLE_TEAM_ID` | your team ID |
   | `IOS_CERTIFICATE` | the distribution certificate: `base64 -i certificate.p12 \| tr -d '\n'` |
   | `IOS_CERTIFICATE_PASSWORD` | its password |
   | `IOS_MOBILE_PROVISION` | the provisioning profile, base64 in the same way |

On your own Mac:

```
rustup target add aarch64-apple-ios
npx tauri ios init                  # once: creates src-tauri/gen/apple
node scripts/mobile-setup.mjs ios   # once: the icon
npx tauri ios build --no-sign       # an unsigned .ipa in src-tauri/gen/apple/build/arm64/
```

## Mac

The `.dmg` of a release works on Apple and Intel Macs. It is not notarised by Apple unless you add a
Developer ID certificate, so the first time macOS refuses to open it: go to *System Settings → Privacy &
Security* and choose **Open Anyway**. With a certificate, add `APPLE_CERTIFICATE` (base64 of the `.p12`),
`APPLE_CERTIFICATE_PASSWORD`, `APPLE_SIGNING_IDENTITY`, and for notarising `APPLE_ID`, `APPLE_PASSWORD` (an
app-specific password) and `APPLE_TEAM_ID` as secrets.

## The web app

```
VITE_WEB=1 npm run build && node scripts/web-release.mjs
```

makes `dist/` into the installable version with an offline copy of every game. Put it on any `https` site.

## Releases

```
node scripts/version.mjs 1.2.0     # sets the version in all files
# describe it in CHANGELOG.md, commit, then:
git tag v1.2.0
git push origin main v1.2.0
```

A tag that starts with `v` starts `.github/workflows/release.yml`. It builds:

| job | files |
|---|---|
| Linux, x86-64 and ARM | `.deb`, `.rpm`, `.AppImage` |
| Windows | `-setup.exe`, `.msi`, `_portable.zip` |
| macOS | `_universal.dmg` |
| Android | `_android.apk` for all phones, `_android_arm64.apk` (smaller, for 64-bit phones) |
| iPhone and iPad | `_ios_unsigned.ipa`, or `_ios.ipa` when it can be signed |
| Web app | `_web.zip` |

and publishes them with checksums and the text from `CHANGELOG.md`. Each platform is a job of its own: when
one fails, the release still appears with the others, and **Re-run failed jobs** on the Actions page adds
what was missing. **Run workflow** builds everything without publishing, to try things out:

```
gh workflow run release.yml
gh run watch
gh run view --log-failed      # if something went wrong
```

`.github/workflows/ci.yml` type-checks, builds and tests every push and pull request.

## Screenshots

`tests/e2e/run-shots.sh steps.json out/` starts a virtual display and a preview server and drives
the built app with WebKitGTK (`webkit2gtk-driver`, `xvfb` and Python Selenium are needed).
