# G81 Endless Drive

Android driving-simulator project built with **Godot 4**.

## Current foundation

- Landscape-oriented 1920×1080 project using the mobile-friendly Compatibility renderer.
- Continuously recycled rural-road segments (no city streets).
- Road shoulders, center markings and guardrails.
- Procedurally placed roadside trees and distant hills.
- Winter/summer environment toggle.
- Basic speed and distance HUD with touch gas/brake controls.
- A dedicated car anchor for the detailed BMW M3 Touring G81 model.

## Important status

This repository contains an early playable foundation, **not a finished game and not an APK**. A licensed or otherwise authorized detailed BMW G81 3D model has not yet been added. Advanced vehicle physics, full steering UI, garage/customization, camera modes, collisions/damage, sound and final performance tuning remain to be implemented.

## Open in Godot

1. Install Godot 4.4 or newer.
2. Import `project.godot`.
3. Open the project and run the main scene.

## Android export

Install the matching Godot export templates and configure the Android SDK/JDK in Godot before exporting an APK. See the [official Android export guide](https://docs.godotengine.org/en/stable/tutorials/export/exporting_for_android.html).

Target device: Samsung Galaxy S23 Ultra. A 60 FPS target is a performance goal, not a guarantee; it must be measured on-device.
