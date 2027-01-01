BMW M3 Touring G81 model import
=================================

The game looks for this exact asset path:

  Assets/Resources/Vehicles/BMW_M3_Touring_G81.fbx

Unity imports the FBX as a GameObject. Resources.Load then instantiates it automatically.
The temporary green block remains as a fallback until the FBX is present.

Suggested first model source:
https://sketchfab.com/3d-models/bmw-m3-competition-tourning-g81-e2a4d608b2034e639c7eb6a2ef8dbfa1

The Sketchfab page identifies the model as downloadable under Creative Commons Attribution (CC BY).
Keep the creator attribution and license information with the project if this model is used.
Check the model page and its current download terms before use.

Import notes:
- Download the model in FBX format if offered; otherwise use the downloaded source format and export FBX.
- Ensure the car faces the +Z direction if possible. The runtime fitter rotates models whose longest horizontal axis is X.
- The runtime fitter scales the longest horizontal dimension to approximately 4.75 Unity units and places the model on the ground.
- Inspect the result in Unity: some source models have unusual pivots, hidden meshes, or nonstandard forward axes.
- The Sketchfab model is listed at roughly 361k triangles. That is a high starting point for mobile; after confirming it imports correctly, create a lower-poly game version and LODs before performance tuning.
