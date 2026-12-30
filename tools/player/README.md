# How the tennis players were made

The scripts that built `src/playerModel.ts`. They run in Blender (Python `bpy`).

1. `cloth.py` shapes an athletic body from MakeHuman (public domain, CC0) and drapes the shirt and shorts with a cloth simulation.
2. `assemble.py` adds hair, headband and wristbands, attaches everything to the skeleton, bakes soft shadows and writes `player.glb`.
3. The file is compressed with `gltf-transform optimize --compress meshopt` and stored as text in `src/playerModel.ts`.

The faces are generic on purpose. Folder paths inside the scripts point to where the MakeHuman files were downloaded.
