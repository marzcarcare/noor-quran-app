# Noor Quran

Free Android Quran app (no ads, no paid features): Quran text with word-by-word highlighting while a reciter recites, meanings and tafsir in many languages, Listen tab, reading plans (Khatm), Focus mode, Qaida/learning, prayer times and adhkar.

The whole app is one file, `index.html`. GitHub Actions turns it into an APK.

## Files

| File | What it is |
|---|---|
| `index.html` | The app (UI, player, everything). The build uses only a file with exactly this name. |
| `.github/workflows/build.yml` | Builds the data packs and the APK on every upload to `main`. |
| `.github/workflows/audio.yml` | Builds EveryAyah reciter audio (run by hand from the Actions tab). |
| `build-packs.mjs`, `build-quranenc.mjs`, `build-everyayah.mjs` | Scripts the workflows run to make the packs. |
| `packs-config.json` | Which translations, tafsirs and reciters the packs include. |
| `icon.png`, `adhan.mp3` | App icon and adhan sound. |

## How to release a new version

1. Upload the new `index.html` (and workflow files if they changed). The name must be exactly `index.html`, not `index (1).html` or `index v16.html`.
2. Wait for the **Actions** build to turn green (only one build runs at a time; a newer upload stops an older build).
3. Install the APK from the release over the old app (same signing key = update, data kept).
4. Check the version in the app: **More → About & credits** shows e.g. `1.0 (build 57)`.

**Version number:** change only the line `NQ_VERSION: "1.0"` at the top of `build.yml` when you want a new public version (1.1, 2.0…). The build number is added by itself, and Android's update number always goes up — so phones can update. (A brand-new repo restarts the build count; then phones can't update over the old app.)

If a build fails with "secondary rate limit", wait 5–10 minutes and press **Re-run all jobs**.

## Rules that must not be broken

- **QUA word timing (QUD Technologies - Qur'anic Universal Audio)** is fetched by the phone straight from QUA's GitHub releases. Never upload QUA files, or packs made from them (`tm-qua-*.json`, Timing Studio exports of them), to this repo or its releases. The app must stay free, with no ads over recitation, and must show the QUA credit in About. Licence: QUA Dataset License 1.0.
- **Recitation audio** belongs to its reciter and publisher. Keep a reciter in the app's `QUA_ALLOW` list only after the audio website has given permission (Way2Quran, MP3Quran, Tarteel…). Keep the permission emails.
- This repo must stay **public**, or the phones cannot download the packs from the `packs` release.

## Signing key (before Google Play)

Add these repository secrets (Settings → Secrets and variables → Actions): `NQ_KEYSTORE` (base64 of the .jks), `NQ_KS_PASS`, `NQ_KEY_ALIAS`, `NQ_KEY_PASS`. Without them the build uses a shared debug key. The first APK after adding them cannot update the old app: Backup in the app → uninstall → install → Restore.

## Credits

Quran text and QPC Hafs font: King Fahd Glorious Quran Printing Complex · Amiri Quran font: Khaled Hosny (OFL) · Translations and tafsir: QuranEnc.com, Quran.com · Audio: QuranicAudio.com / Quran.com, EveryAyah.com and the sites listed in the app · Word timing: Quran.com and QUD Technologies - Qur'anic Universal Audio (https://qud.dev).
