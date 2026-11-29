# Tutor avatar models

Drop a GLB named after an avatar id from `src/lib/avatars.ts` here (for example `nova.glb`,
`pip.glb`) and the lesson page uses it instead of the built-in procedural character. No code
changes are needed.

What the model needs:
- **Mouth blend shapes** for lip-sync: either Oculus / Ready Player Me visemes (`viseme_aa`,
  `viseme_E`, `viseme_I`, `viseme_O`, `viseme_U`, `viseme_PP`, `viseme_sil`) or ARKit shapes
  (`jawOpen`, `mouthFunnel`, `mouthPucker`, `mouthStretchLeft/Right`, `mouthSmileLeft/Right`).
- Optional `eyeBlinkLeft` / `eyeBlinkRight` for blinking.
- Optional animation clip with "idle" in its name, which loops automatically.

Full-body models are framed head-and-shoulders automatically. Keep files under ~5 MB; use
Draco-free glTF 2.0 binaries.
