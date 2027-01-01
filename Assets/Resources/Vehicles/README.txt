Dodge Challenger SRT Hellcat 2015 — browser game asset

The browser build loads:
  Assets/Resources/Vehicles/FINAL_MODEL_Hellcat15.fbx
  Assets/Resources/Vehicles/Textures/*

The model is loaded by Three.js FBXLoader from web/game.js. Keep the FBX and
its texture directory together at these exact paths. The GitHub Pages workflow
copies Assets/Resources/Vehicles into the published site.

This folder is intentionally retained when removing the obsolete Unity
prototype because the FBX and textures are used by the browser game.

Before redistribution, verify the original model's license and preserve the
creator attribution required by that license.
