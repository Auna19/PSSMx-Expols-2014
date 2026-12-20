# PSSMx Expols — Android APK & Google Play Build Guide

This guide explains how the **PSSMx Expols** Android app (`ng.com.expols.app`) is built from the live PWA at **https://expols.com.ng** using **Google Bubblewrap (Trusted Web Activity / TWA)**.

---

## 1. Architecture Overview

- **Package ID:** `ng.com.expols.app`
- **Hosted Origin:** `https://expols.com.ng`
- **Wrapper Type:** Android Trusted Web Activity (TWA) with WebView fallback
- **Digital Asset Links:** Served at `https://expols.com.ng/.well-known/assetlinks.json` (UTF-8 without BOM; removes the Chrome address bar for a 100% native full-screen experience)
- **Adaptive Icons:** Uses dedicated safe-zone padded maskable icons (`public/icons/icon-512x512-maskable.png` and `public/icons/icon-192x192-maskable.png`) so Android squircle/circle launchers never clip the crest
- **Privacy Policy:** Hosted publicly at `https://expols.com.ng/privacy` for APKPure & Google Play compliance
- **Push Notifications:** Enabled via TWA Notification Delegation (`enableNotifications: true`), powered by the existing `/sw.js` + VAPID Web Push pipeline
- **Over-the-Air (OTA) Updates:** Every Vercel deployment to `https://expols.com.ng` updates all alumni's installed Android apps automatically—no need to redistribute a new APK for web UI/API updates!

---

## 2. Build Outputs

Running `npm run android:build` produces two signed release artifacts inside `android/` (gitignored):

| File | Purpose |
| :--- | :--- |
| `android/pssmx-expols-release.apk` | Direct-install Android APK (share via WhatsApp, email, or direct download) |
| `android/pssmx-expols-release.aab` | Android App Bundle ready for Google Play Console upload |

---

## 3. Rebuilding Locally (Windows / macOS / Linux)

1. Ensure dependencies are installed (`npm install`).
2. Run:
   ```powershell
   npm run android:build
   ```
   - On the first run, the build script automatically downloads portable **JDK 17** and **Android Command Line Tools** into `~/.bubblewrap` (no Android Studio required).
   - To bump the Android version when releasing a new binary wrapper:
     ```powershell
     $env:ANDROID_VERSION_NAME="1.0.1"
     $env:ANDROID_VERSION_CODE="2"
     npm run android:build
     ```

---

## 4. Backing Up Your Release Signing Keystore (CRITICAL)

Your release keystore and credentials are stored locally (and **never** committed to Git):
- Keystore: `android/pssmx-expols-release.keystore`
- Credentials: `android/keystore-credentials.txt`

> **Important:** Back up both files immediately to an encrypted cloud vault or password manager (e.g., 1Password / Bitwarden / encrypted Google Drive folder). Android requires every future update to `ng.com.expols.app` to be signed with the exact same keystore.

---

## 5. Cloud Builds via GitHub Actions (Optional)

A manual workflow is configured at `.github/workflows/build-android-apk.yml`. To trigger cloud builds from GitHub:

1. Convert your keystore to Base64 in PowerShell:
   ```powershell
   [Convert]::ToBase64String([IO.File]::ReadAllBytes("android\pssmx-expols-release.keystore")) | Set-Clipboard
   ```
2. In your GitHub repository → **Settings → Secrets and variables → Actions**, add:
   - `ANDROID_KEYSTORE_BASE64` — pasted Base64 string
   - `ANDROID_KEYSTORE_PASSWORD` — from `android/keystore-credentials.txt`
   - `ANDROID_KEY_PASSWORD` — from `android/keystore-credentials.txt`
3. Open **Actions → Build Android APK & AAB (TWA) → Run workflow** to download signed `.apk` and `.aab` artifacts anytime.

---

## 6. Installing the APK on Alumni Android Phones

1. Share `android/pssmx-expols-release.apk` via WhatsApp or download link.
2. Tap the `.apk` file on the Android device.
3. If prompted *"For your security, your phone isn't allowed to install unknown apps from this source"*, tap **Settings → Allow from this source** once, then tap **Install**.
4. Open **PSSMx Expols** from the home screen — it launches full-screen with the navy splash screen and no browser URL bar.

---

## 7. Publishing to APKPure Developer Console
1. Sign in to the **APKPure Developer Console** and create an application listing for `ng.com.expols.app`.
2. **Store Listing Assets:**
   - **App Icon (`512×512`):** `public/icons/icon-512x512.png`
   - **Feature Graphic (`1024×500`):** `android/feature-graphic-1024x500.png`
   - **Privacy Policy URL:** `https://expols.com.ng/privacy`
   - **Support Email:** `secretariat@expols.com.ng`
   - **Content Rating:** `Everyone`
3. **Upload Binary:** Upload `android/pssmx-expols-release.apk` (verify signature first via `apksigner verify` — automated in `.github/workflows/build-android-apk.yml`).
4. **Release Notes:** Include concise changelog bullets covering member directory, monthly dues tracker, community channels/DMs/voice notes, and offline banner support.

---

## 8. Publishing to Google Play Console (Optional Future Step)

1. Upload `android/pssmx-expols-release.aab` in **Google Play Console**.
2. Because Google Play App Signing re-signs the final APK with Google's Play signing key, copy the **App signing key certificate SHA-256 fingerprint** from **Play Console → Setup → App signing** and append it to `sha256_cert_fingerprints` inside `public/.well-known/assetlinks.json`, then push to `main` so `https://expols.com.ng/.well-known/assetlinks.json` includes both fingerprints.
