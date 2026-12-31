# G81 Endless Drive — Unity 6 / C#

Android countryside driving simulator prototype built with Unity 6.0.40f1.

## Current foundation

- Unity 6 project with Android ARM64 / IL2CPP player settings.
- URP 17.0.3 package dependency declared in `Packages/manifest.json`.
- Seeded procedural road mesh generation with continuous heading and grade.
- Road segment mesh pooling; active road chunk count is bounded.
- Road shoulders and asphalt are separate mesh submeshes.
- Prototype vehicle follows the generated road frame and supports keyboard steering in the Editor.
- Android CI uses GameCI Unity Builder and uploads an APK artifact when the build succeeds.

## Honest scope

This is an early playable foundation, not a finished simulator. The current vehicle is explicitly a temporary placeholder, not a BMW M3 Touring G81 model. Vehicle Rigidbody/WheelCollider physics, touch controls, garage, seasons, detailed scenery, damage, audio, and final UI remain to be implemented. No third-party vehicle or environment assets are represented as included.

## Android build

Workflow: [Build Unity Android APK](.github/workflows/unity-android.yml).

The workflow requires a valid Unity Personal/Pro license file in the repository Actions secret named `UNITY_LICENSE`. Add it under **Settings → Secrets and variables → Actions**. The workflow fails early with a clear message if the secret is missing. APK artifacts are retained for 14 days.

## Project settings

- Editor: Unity 6000.0.40f1
- Rendering package: Universal Render Pipeline 17.0.3 (pipeline asset configuration still needs verification in Unity Editor)
- Android: ARM64, IL2CPP, landscape
- Package identifier: `com.kroshixxx.g81endlessdrive`
