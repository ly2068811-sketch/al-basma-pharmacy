# Ana3D — 3D bone anatomy (v0.1: upper limb)

Offline-capable web app (PWA) for iPad. Open the GitHub Pages link in Safari → Share → **Add to Home Screen** → open it once while online; after that it works with no internet.

## What v0.1 contains
- 32 bones of the right upper limb (clavicle, scapula, humerus, radius, ulna, 8 carpals, 5 metacarpals, 14 phalanges).
- Tap a bone → highlight + card (English / Arabic / Latin, location, articulations, key fact, key parts).
- Isolate a bone → numbered landmarks, six standard views, tap a landmark to fly to it.
- Language: EN + Arabic, EN only, Arabic only.

## Data sources & licences
- Bone meshes: **BodyParts3D** release 3.0 (polygon reduction 95%), © The Database Center for Life Science, licensed under **CC Attribution 4.0 International**.
- Landmark positions: **Z-Anatomy** (CC BY-SA 4.0), registered per-bone onto the BodyParts3D meshes (median surface error < 1 mm).
- three.js (MIT) in `vendor/`.
- This app's content is released under **CC BY-SA 4.0**.

Text content (`data.js`) was written for study use and should be checked against a textbook.

## Files
- `index.html`, `style.css`, `app.js` — app
- `data.js` — bone names/descriptions and landmark Arabic names
- `models/upper_limb.bin|json` — quantised meshes (1.6 MB) + landmarks
- `sw.js` — offline cache (bump `VERSION` on every update)
