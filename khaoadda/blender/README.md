# How the 3D was made

Everything the site shows in 3D is modelled, lit and exported by these scripts, with Blender 5.3 as a
Python module. Cycles runs on the processor: no graphics card is needed.

```bash
python3.13 -m venv venv && . venv/bin/activate
pip install bpy==5.3.1 oidn numpy scipy scikit-image opencv-python-headless pillow fonttools brotli uharfbuzz shapely OpenEXR
npm i --no-save @fontsource/eczar @fontsource/modak     # in the folder above: the type the lettering is cut from
```

Run everything from this folder. Colour and relief go to `maps/`, raw light to `bake/`, renders to `out/`.
These stay out of git. The exporters turn them into the small files in `../public/a`.

The site has two sets. **At the counter** one unit is 10 cm; **over Wadala** one unit is a metre, x is east,
y is north and the shop stands at 0, 0. In both, z points up.

## At the counter

| Step | Make | Send to the site |
| --- | --- | --- |
| 1. Colour, relief, roughness | `maps.py` with `chick`, `gb`, `gr`, `garnish`, `plaster`, `P7`, `P8`, `P9`, `H`, `B9`, `B5`, one at a time | `ship_maps.py` |
| 2. How the five puri fall into their places | `fall.py`, again whenever a puri in `dishes.py` is moved | read by `export_set.py p` |
| 3. Light of the opening, 6 AM | `bake_opening.py` | `export_set.py k` |
| 4. Light on the three dishes | `bake_set.py b bread,food,metal`, the same with `p`, then `bake_set.py r food,metal,rice` | `export_set.py b`, `p`, `r` |
| 5. What each dish takes from the light of the counter | `bake_set.py b open`, also `p`, `r` | `BK=bake export_open.py` |
| 6. How bright the counter is through the day | `bake_day.py` | `export_day.py` |
| 7. The lettering: title, फूल गया!, the names behind the plates, वडाळा and आ जाओ | nothing to bake | `export_words.py` |
| 8. The spoon with the first bite on it | `spoon.py 420 96` | `export_spoon.py` |
| 9. What passes close to the lens: jug and coriander | `near.py jug 1400 110`, `near.py leaf 1280 96` | `export_near.py` |
| 10. Marigolds, and the lemon with seven chillies | `hang.py phool 160 40`, `hang.py mirch 160 48` | `export_hang.py` |
| 11. The shadow of palm leaves on the walls | nothing to bake | `gobo.py` |
| 12. Plates of the menu and of the 404 page | `cut.py b 1296 150`, also `p`, `r`, and `cut.py e 1440 72` | `export_cuts.py` |

Step 4 depends on step 1, the rest is independent. The parts of step 4 can also be made one by one, each
writes its own file; `export_set.py` takes every shape from the file that holds its light. When only the
handles of the kadhai change, `ONLY=iron python bake_opening.py` lights them again and leaves the rest as
it is. For a quick look add a quality at the end, for example `bake_set.py p food 0.25`. `TH=2` limits a
script to two processor cores, `BKDIR` names another folder for the light. With two scripts side by side
at `TH=2`, all the light of steps 3 to 6 took about an hour and a half on four cores.

The wedge of lemon reaches a little way through the bottom of its plate. Nobody sees that, but the light of
step 5 does: `export_open.py` closes the hole it leaves in the shadow, at the place noted in `LEMON`.

## Over Wadala

| Step | Make | Send to the site |
| --- | --- | --- |
| 1. The plan: houses with heights, streets, tracks, land, trees | `plan.py check.png` draws it; the next steps read it by themselves | `wadala.py maps pack` |
| 2. Monorail and its station, flyover, footbridges, platforms, masts | `landmark.py` | the same script |
| 3. Walls: 24 pieces of Mumbai façade with true shadows | `facade.py part of 256 32`, with `part` from 0 to `of` - 1 | `facade.py join` |
| 4. Leaves of the trees | `leaves.py 512 48` | the same script |
| 5. Clouds, and the weather on the walls | nothing to bake | `clouds.py`, `dirt.py` |
| 6. The painted signs | `node tools/sign.mjs` in the folder above | read by step 7 |
| 7. The shop and everyone in it | `shop.py bake 96` | `export_city_parts.py shop` |
| 8. What drives: taxis, a red bus, the local train, the monorail | nothing to bake | `export_city_parts.py traffic` |
| 9. Cars and motorbikes along the kerb | nothing to bake | `node tools/park.mjs` in the folder above, with the dev server running |
| 10. Blue hour at the counter | see below | `matte.py wide`, `matte.py tall`, `export_city_parts.py glow` |

**Blue hour.** The last flight lands in front of the counter, closer than a model for the browser can look
real. So this one view is painted: Cycles renders it with everything the drone's model only hints at, and
the browser throws the picture onto that model like a slide onto a wall. It comes in two parts, behind and
in front, so that people, tables and flowers move against the counter while the camera glides.

```bash
npm run dev -- --port 5199       # in the folder above, together with: node tools/ground.mjs
python evening.py site           # station, stairs and neighbours around the shop
python evening.py cast           # the people, finely meshed
python evening.py glow 512 96    # what the lamps throw on the ground
python evening.py layers wide 1 64
python evening.py layers tall 1 72
```

Then, with the dev server running, `node tools/skyline.mjs` cuts the morning skyline behind the kadhai and
`node tools/street.mjs` the street between the painted walls out of the same model. Last of all
`node tools/stills.mjs`, so that the photographs match the scenes again.

## What is where

**The food.** `food.py` holds bread, chickpeas, gravy, rice, onion and lemon, all measured in real
centimetres. `lay.py` seats the coriander on the rice and tidies the grains, `dishes.py` puts the three
dishes together. Food touches, it never cuts into its neighbour: `SIDE` in `dishes.py` places onion and
lemon, `POSE` the bread. After moving one of them, make `bread,food,metal` of that dish again, and its
picture for the menu.

**The set.** `counter.py` is the counter and **the light of the day**: one table of hours.
`../src/stage/day.js` uses the same table, so what is drawn live agrees with what was baked. Change both
together. The light on the food was measured in front of the low plaster wall and the names that stood
there in an earlier version; the painted walls, the letters and their shadows are drawn live
(`../src/stage/set.js`). `opening.py` and `pan.py` are the kadhai, `words.py` turns type into solid letters.

**Wadala.** `data/wadala.json.gz` is the OpenStreetMap extract, `data/open.json.gz` adds the houses that are
missing there from Google Open Buildings. `plan.py` turns both into one plan, `wadala.py` packs it, and
`../src/wadala/raise.js` raises the houses in the browser: that is how a whole neighbourhood travels as a few
hundred kilobytes. Where the map gives no height, the plan estimates one. The counter is modelled after the
brand and the address, not after a photograph; `shop.py` is the place to correct it.
`people.py` and `traffic.py` are everyone who is out and about.

**The way to the browser.** `kit.py` makes the light versions of every object, `bakelib.py` and
`oidnlm.py` bake and clean the light, `rice_fit.py` gives every grain its own, `pack.py` and `webio.py`
write the files that `../src/stage/unpack.worker.js` opens.
