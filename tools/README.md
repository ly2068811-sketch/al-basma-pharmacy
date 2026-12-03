# Model build pipeline
1. `rzip.py` — pull single OBJ files out of the remote BodyParts3D 3.0 zip via HTTP range requests (no 547 MB download).
2. Z-Anatomy `SkeletalSystem100.fbx` → exported meshes + landmark marker lines (`z.json`) with three.js FBXLoader in headless Chromium.
3. `register.py` — per-bone similarity ICP (PCA-initialised) Z-Anatomy → BodyParts3D; transfers landmark endpoints, snaps to nearest vertex.
4. `pack.py` — dedupe vertices, convert to Y-up cm, quantise to uint16, write `docs/models/upper_limb.bin|json`.
