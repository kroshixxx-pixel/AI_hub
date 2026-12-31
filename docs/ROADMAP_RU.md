# G81 Endless Drive — дорожная карта (Unity 6 + C#)

## Этап 1 — рабочая основа

- [x] Unity 6.0.40f1 project.
- [x] Android ARM64 / IL2CPP / landscape player settings.
- [x] GitHub Actions workflow на GameCI Unity Builder.
- [x] URP 17.0.3 dependency declared in Packages/manifest.json.
- [ ] Verify URP pipeline asset and renderer in Unity Editor.
- [ ] Add repository secret UNITY_LICENSE and complete first cloud APK build.
- [ ] Verify APK artifact and install on Samsung Galaxy S23 Ultra.

## Этап 2 — дороги (foundation in progress)

- [x] Deterministic seed-based procedural road generation.
- [x] Continuous curved centerline with gradual heading and grade transitions.
- [x] Asphalt and shoulder mesh generation with MeshCollider.
- [x] Bounded active segment queue and pooled mesh objects.
- [x] Prototype vehicle follows interpolated road frame.
- [ ] Add road markings, signs, guardrails, pull-offs and junctions.
- [ ] Add procedural terrain, biome dressing, distant mountains and LOD.

## Remaining systems

- [ ] Replace the explicitly temporary vehicle placeholder with a licensed BMW M3 Touring G81 model.
- [ ] Rigidbody / WheelCollider vehicle physics, suspension, drivetrain and assists.
- [ ] Touch steering, pedals and mobile HUD.
- [ ] Chase, cockpit and bonnet cameras.
- [ ] Garage, paint, wheels and body customization.
- [ ] Summer / winter materials, snow and seasonal vegetation.
- [ ] Modular collision damage and detachable parts.
- [ ] Audio, graphics settings, profiling and thermal testing.

## Quality gate

No APK or 60 FPS claim is made until a real Unity build succeeds and the game is tested on target hardware. The current vehicle is a placeholder and the current project is an early prototype, not a finished simulator.
