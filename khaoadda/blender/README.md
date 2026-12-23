# How the 3D was made

Everything the site shows in 3D is modelled, lit and exported by these scripts, with Blender 5.3 as a
Python module (Cycles on the processor, no graphics card needed).

```bash
python3.13 -m venv venv && . venv/bin/activate
pip install bpy==5.3.1 oidn numpy scipy opencv-python-headless pillow fonttools brotli uharfbuzz shapely OpenEXR
```

Run from this folder. `bake/` (large, not in git) keeps the raw light; the exporters turn it into the
small files in `../public/a`.

| Scene | Bake the light | Export |
| --- | --- | --- |
| Kadhai, 6 AM | `bake_hero.py` | `export_scene.py k` |
| Chole Bhature / Puri / Rice | `bake_set.py b`, `p`, `r` | `export_set.py b`, `p`, `r` |
| Wadala model | `bake_city.py` | `export_scene.py c` |
| Colour and surface maps | – | `maps.py B1 B5 H P1 P2 P3 chick gb gr plaster` (one at a time) |
| Blurred foreground (steel jug, coriander) | `cut.py jug 960 72 cut_jug.exr`, `cut.py leaf 1280 48 cut_leaf.exr` | `export_near.py` |
| Menu pictures, and the empty plate of the 404 page | `cut.py b 1080 56 cut_b.png` (also `p`, `r`, `e`) | `export_cuts.py` |

A quick low-quality bake: add a quality, for example `bake_set.py b 0.25`.

- `foodlib.py` builds the food: blistered bread, chickpeas, gravy, onion, lemon, coriander, rice.
- `world.py` holds the light of the day. `../src/stage/day.js` uses the same table, so the reflections
  drawn live always agree with the baked light. Change both together.
- `phys.py` lets the bread settle on the plate; the five puri on the site replay that recording.
- `osm.py`, `city.py` turn OpenStreetMap data (`data/osm.json.gz`) into the plaster model.

Units: 1 = 10 cm, z points up.
