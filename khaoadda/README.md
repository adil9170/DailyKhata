# khaoadda.com

One day at the Adda, in one take. A bhatura rises out of the kadhai like the sun, one pot of chole meets
three plates while the light moves from morning to noon, and then the camera goes up through the orange
awning, crosses the real streets, houses and tracks around Wadala station at golden hour, and lands in front
of the lit counter at dusk.

This is a separate, static website. It shares nothing with the DailyKhata app in the folder above.

## Change the opening time, phone or links

Everything a visitor reads lives in **`src/content.js`**. The page, the menu, Google's search data
and the QR code are all built from it.

| To change | Edit |
| --- | --- |
| Opening time | `const open = 6` at the top (24-hour clock, `5.5` is 5:30 AM). The headline, the header, the early-morning countdown and the search data all follow. The site never mentions a closing time. |
| Weekly closed day | `closedOn: []` open all week, `[1]` closed on Mondays, `null` not confirmed |
| Phone, Instagram, Zomato or Swiggy | `phone`, `instagram`, `orderOnline`. Empty means hidden; once filled, they appear beside the directions and in the menu. |
| Words on the page | `copy` |

New Hindi words also need `python tools/fonts.py`; the build tells you when.

For the printed menu, `print/menu-qr.svg` (and `.png`) is a QR code that opens the shop on Google Maps.
`node tools/qr.mjs` makes it again if the Maps link ever changes.

## Run and publish

```bash
npm install
npm run dev        # work on it
npm run build      # makes dist/, the finished website
npm run preview    # look at dist/ before publishing
npm test           # checks the clock, the sunrise and the rules that keep the picture fluid on slow devices
```

`dist/` is plain files and works on any host. For Cloudflare, `npx wrangler deploy` from this folder
uses `wrangler.toml`; add khaoadda.com to the worker afterwards. `public/_headers` holds the caching rules.

## How it works

- **The light is real, the frame rate is too.** Every object was modelled and lit in Blender (Cycles).
  The light of different hours is stored in small images, and the site blends between them as you scroll.
  The graphics chip only adds what must move: reflections, haze, steam, falling puri, a few shadows, and
  the soft focus of a real lens.
- **Depth is distance, not a trick.** Food, spoon, lettering, painted walls, street and what hangs at the
  front of the stall all stand at their true distance from the lens, so each layer travels at its own speed.
- **Wadala is measured.** The neighbourhood is raised in the browser from map data: footprints, streets,
  tracks, the monorail and its station. The flight is a camera path over it (`src/wadala/flight.js`), not a video.
- **Scroll is one number.** `src/stage/timeline.js` maps it to camera, hour, haze and words, so everything
  stays in step in both directions. Where the camera travels, the page is longer (`PACE` in the same file):
  walls, street and houses go by at the pace of a slow pan and never as a blur. The steps of a mouse wheel
  are followed more softly than a finger, so they become one movement. If a device falls behind,
  `src/stage/pace.js` gives up a little sharpness first, and takes it back when there is room.
- **Everything is rehearsed.** A worker unpacks the shapes, raises the houses and cuts wide surfaces into pieces. Then
  each thing is drawn once where nobody sees it, a small portion with every picture (`src/stage/ready.js`): when the
  camera gets there, the graphics chip has met every shader and every shape before, and nothing stutters.
- **Nobody is left out.** Without WebGL 2, without a graphics chip, without JavaScript, with "reduce
  motion" or Data Saver switched on, or on a 2G line, the same story is told in thirteen full-screen
  photographs of the same scenes. A device that cannot keep up even at its lowest sharpness gets them too,
  at the chapter it was in. `?still` always shows the photographs, `?live` always the 3D.
  A folded phone narrower than 320 px gets the 320 px layout, scaled to fit.
  Screen readers and the keyboard get the whole text in order, also of chapters that are not on screen;
  tabbing to a link in a later chapter takes you there.
- **A weak signal is normal next to a railway line.** The first scene is all that loads before anything
  shows; the rest follows once the visitor scrolls, or stays. A scene that is still on its way is
  represented by its photograph, and downloads that break off are asked for again.

| Folder | Contents |
| --- | --- |
| `src/content.js` | all words, opening time, links |
| `src/page.js`, `src/style.css` | the page, written at build time |
| `src/live.js`, `src/ui/` | joins page and stage: header, dock, menu, words, look-around |
| `src/stage/` | the counter: `timeline.js` is the script of the camera, `set.js` the walls and letters, `day.js` the light, `lens.js` the focus, `ready.js` the rehearsal |
| `src/wadala/` | the neighbourhood: `flight.js` is the flight, `raise.js` builds the houses, `air.js` holds the evening light, `evening.js` the landing |
| `public/a/` | light, colour and geometry exported from Blender (`.m` = half size, for phones) |
| `public/s/` | photographs: one per scene and shape of screen, the menu plates, the empty plate of the 404 page |
| `blender/` | the Blender sources (Python) that made everything in `public/a`, with their own guide |
| `tools/` | `stills.mjs` photographs the scenes, `fonts.py` trims the fonts, `qr.mjs` draws the QR code for print, `park.mjs` finds room for the parked cars; the others belong to the Blender guide |

After changing a scene, the words on it or the hours, run `node tools/stills.mjs` with the dev server
running, so the photographs and the link preview (`og.jpg`) match again.

## Credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL). House outlines
missing there: [Google Open Buildings](https://sites.research.google/open-buildings/) (CC BY 4.0). Both are
named on the page during the flight, as their licences ask. Typefaces: Eczar by Rosetta, Anek and Modak by
Ek Type (SIL Open Font License).
