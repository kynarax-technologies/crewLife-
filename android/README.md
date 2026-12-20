# CrewLife Android APK

This folder contains a standalone Android project (`com.crewlife.app`) that wraps the live CrewLife web app using an official **Chrome Trusted Web Activity (TWA)**.

- **App name:** `CrewLife`
- **Package ID:** `com.crewlife.app`
- **App icon:** Generated from your uploaded CrewLife logo across all Android densities (`mdpi`–`xxxhdpi`), round icons, and adaptive foreground/background (`#10042B`).
- **Web app unchanged:** Zero changes were made to the web app UI, features, Firebase Auth, or Supabase/PostgreSQL database.
- **Why TWA instead of WebView:** Google Sign-In blocks embedded Android WebViews (`403 disallowed_useragent`). A Trusted Web Activity uses Chrome under the hood so **Email/Password, Phone OTP, Google Sign-In, voice notes, and all live Supabase data work identically**.

## Option 1: Build `CrewLife.apk` on GitHub (No Android Studio needed)

1. Push/sync this repository to GitHub.
2. Open your repo on GitHub → **Actions** tab → **Build CrewLife Android APK**.
3. Click **Run workflow** (keeps default `https://crew-life.vercel.app`, or enter `https://crewlife.ai.studio`).
4. Wait ~2–3 minutes, then download **`CrewLife-Android-APK`** at the bottom of the workflow run.
5. Transfer **`CrewLife.apk`** to your Android phone, tap it, allow "Install unknown apps" if prompted, and install **CrewLife**.

## Option 2: Build locally in Android Studio

1. Open the `android/` folder in Android Studio.
2. Wait for Gradle sync to finish.
3. Click **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
4. Grab the generated APK from `android/app/build/outputs/apk/debug/app-debug.apk`.

## Optional: Hide the Chrome Address Bar (True Fullscreen)

The APK works immediately after installing. To hide the top address bar completely for a native fullscreen feel:

1. Copy the `SHA256:` line printed by the **Print APK SHA-256 fingerprint** step in GitHub Actions (or from your release keystore).
2. Paste it into `public/.well-known/assetlinks.json` (replacing `REPLACE_WITH_YOUR_APK_SHA256_FINGERPRINT`).
3. Redeploy your live site so `https://crew-life.vercel.app/.well-known/assetlinks.json` serves that file.
