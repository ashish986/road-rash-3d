# Moto Rush 3D — Cross-Platform Highway Bike Racing Game (Android & iOS)

A 3D Highway Bike Racing game built with **Three.js + Vite + Capacitor**, ready to run in mobile/desktop browsers and package into native **Android (`.apk`/`.aab`)** and **iOS (`.ipa`)** apps.

## Features
- **3 Selectable Sportbikes**: *Blaze R1*, *Neon VX*, *Gold Akuma*
- **2 Highway Modes**: *One-Way (1×)* and *Two-Way (2× Score)* oncoming traffic
- **Mobile Multi-Touch Controls**: On-screen `◀`, `▶`, `BRAKE`, and `NITRO` buttons + safe-area notch support
- **Desktop Controls**: `A`/`D` or `←`/`→` to steer, `W`/`↑`/`Space` for Nitro, `S`/`↓` for Brake, `P`/`Esc` to Pause
- **Near-Miss Combo System**: Close passes at high speed trigger `×2`–`×5` score bonuses and refill Nitro
- **Synthesized Web Audio**: RPM-reactive engine sound, coin, near-miss, and crash SFX (no external audio files)

## Run Web Prototype Locally
```bash
npm install
npm run dev
```

## Build Production Bundle
```bash
npm run build
```

## Package for Android & iOS (Capacitor)
1. Install platform packages (once):
   ```bash
   npm install @capacitor/android @capacitor/ios
   ```
2. Add platforms & sync the compiled `dist/` bundle:
   ```bash
   npx cap add android
   npx cap add ios
   npm run cap:sync
   ```
3. Open in native IDEs to build & sign:
   - **Android** (Windows/macOS/Linux with Android Studio):
     ```bash
     npx cap open android
     ```
   - **iOS** (requires macOS with Xcode):
     ```bash
     npx cap open ios
     ```
