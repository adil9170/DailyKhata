# How the 3D was made

Everything the site shows in 3D is modelled, lit and exported by these scripts, with Blender 5.3 as a
Python module. Cycles runs on the processor: no graphics card is needed.

```bash
python3.13 -m venv venv && . venv/bin/activate
pip install bpy==5.3.1 oidn numpy scipy opencv-python-headless pillow fonttools brotli uharfbuzz shapely OpenEXR
```

Run everything from this folder. Colour and relief go to `maps/`, raw light to `bake/`, renders to `out/`.
These stay out of git. The exporters turn them into the small files in `../public/a`.

## From nothing to the finished files, in this order

| Step | Make | Send to the site |
| --- | --- | --- |
| 1. Colour, relief, roughness | `maps.py` with `chick`, `gb`, `gr`, `garnish`, `plaster`, `P7`, `P8`, `P9`, `H`, `B9`, `B5`, one at a time | `ship_maps.py` |
| 2. How the five puri fall into their places | `fall.py`, again whenever a puri in `dishes.py` is moved | read by `export_set.py p` |
| 3. Light of the opening, 6 AM | `bake_opening.py` | `export_set.py k` |
| 4. Light of the three dishes | `bake_set.py b bread,food,metal,name,floor`, the same with `p`, then `bake_set.py r food,metal,rice,name,floor` | `export_set.py b`, `p`, `r` |
| 5. Light of the open counter through the day | `bake_day.py` | `export_day.py` |
| 6. The streets of Wadala, 5 PM to sunset | `bake_city.py` | `export_city.py` |
| 7. The jug and the coriander close to the lens | `near.py jug 900 160`, `near.py leaf 1280 96` | `export_near.py` |
| 8. Plates of the menu and of the 404 page | `cut.py b 1280 64`, also `p`, `r`, `e` | `export_cuts.py` |

Then `node tools/stills.mjs` in the folder above, so that the photographs match the scenes again.

Step 4 depends on step 1, the rest is independent. The parts of step 4 can also be made one by one,
each writes its own file; `export_set.py` takes every shape from the file that holds its light. When only the
handles of the kadhai change, `ONLY=iron python bake_opening.py` lights them again and leaves the rest as it
is. `SIZES=S python bake_set.py b name,floor` does the same for the Hindi names on upright screens and their
shadows, `SIZES=L` for the wide ones. For a quick look add a quality at the end, for example
`bake_set.py p food 0.25`.
`TH=2` limits a script to two processor cores, `BKDIR` names another folder for the light. With two scripts
side by side at `TH=2`, all the light together took about an hour and a half on four cores.

## What is where

**The food.** `food.py` holds bread, chickpeas, gravy, rice, onion and lemon, all measured in real
centimetres. `lay.py` seats the coriander on the rice and tidies the grains, `dishes.py` puts the three
dishes together, `finish.py` adds the last touches that do not change how light falls. Food touches, it
never cuts into its neighbour: `SIDE` in `dishes.py` places onion and lemon, `POSE` the bread. After moving
one of them, make `bread,food,metal` of that dish again, and its picture for the menu.

**The set.** `counter.py` is the counter, the low plaster wall and **the light of the day**: one table of
hours. `../src/stage/day.js` uses the same table, so what is drawn live agrees with what was baked. Change
both together. Names stand at the back, food in the middle, tableware at the front, where only the ride from
one plate to the next passes it. The plates stand far enough apart that a resting view never shows its
neighbour: `PLACE` here and in `../src/stage/timeline.js`. `letters.py` turns the Hindi names into plaster,
`opening.py` and `pan.py` are the kadhai.

**The streets.** `osm.py` reads the OpenStreetMap extract in `data/`, `city.py` builds the plaster model
at 1:400, `city_bl.py` lights it, `paths.py` lays the way of trains and taxis.

**The way to the browser.** `kit.py` makes the light versions of every object, `bakelib.py` and
`oidnlm.py` bake and clean the light, `rice_fit.py` gives every grain its own, `pack.py` and `webio.py`
write the files that `../src/stage/unpack.worker.js` opens. `bake_strip.py` and `fit_strip.py` measured
how the counter darkens towards the wall; the result stands in `../src/stage/materials.js`.

Units: 1 = 10 cm, z points up.
