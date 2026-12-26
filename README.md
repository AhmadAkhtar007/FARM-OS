<img src="docs/images/hero.webp" width="100%" alt="FARM-OS on a desktop and a phone. Headline: See the whole farm on one screen.">

# FARM-OS

**Future of Agricultural Resource Management**

FARM-OS is a farm dashboard that runs in your browser. It puts every field, machine, irrigation zone and harvest figure on one aerial map.

No framework, no libraries, no build step. Clone it and open `index.html`.

> This is a working front-end demo. All data is sample data, and nothing is connected to a real farm.

[See it move](#see-it-move) · [What it does](#what-it-does) · [Run it](#run-it) · [How it's built](#how-its-built) · [What's next](#whats-next)

## See it move

<img src="docs/images/demo.webp" width="100%" alt="Screen recording: picking fields on the map, switching to the NDVI and soil layers, opening AI Insights, then moving a tractor through its day.">

## What it does

### One farm, three layers

Switch the map between satellite, plant growth and soil moisture. Pan, zoom, or pick any of the 30 fields, and the whole screen follows.

<img src="docs/images/layers.webp" width="100%" alt="The same farm split into three layers: satellite, NDVI and soil. One field is outlined across two of them.">

NDVI is a standard measure of how green and dense plants are, taken from the light they reflect.

### Field health, down to the zone

Each field has a health score, a trend you can read point by point, and a map of 95 stress zones for each of the last seven days.

<img src="docs/images/health.webp" width="100%" alt="Health map with 95 coloured stress zones, a 92% crop health gauge, and the AI Insights panel for North Field.">

AI Insights shows how advice could read. The sentences are written in advance and filled in from the sample data. No AI model runs here.

### Machines, water and harvest

Drag a tractor or sprayer through its shift to see its fuel, area and speed at that hour. Change irrigation by the half minute. Read the harvest for every half hour of the day.

<img src="docs/images/work.webp" width="100%" alt="Cards for a tractor, a sprayer, irrigation offsets and live yield volume.">

### Made for the phone too

On a small screen the map comes first and the cards stack under it, with touch controls.

<img src="docs/images/phone.webp" width="100%" alt="Three phones showing the field list, the map and the field health cards.">

### Small things that matter

- Press <kbd>/</kbd> to search fields and machines.
- The charts, menus and layer switch work from the keyboard.
- Animations switch off for people who ask their device for less motion.
- On a wide screen, choose between a tilted monitor view and a flat one.

## Run it

```bash
git clone https://github.com/AhmadAkhtar007/FARM-OS.git
cd FARM-OS
python3 -m http.server 8000
```

Then open <http://localhost:8000>. Any static file server works, and so does opening `index.html` directly.

## How it's built

The app is plain HTML, CSS and JavaScript. Charts, gauges and machine drawings are SVG, drawn by the code as you use it.

### The farm is made from code

<img src="docs/images/scene.webp" width="100%" alt="Four stages of the same view: field outlines, painted ground, a grey 3D model, and the finished render.">

There is no photo and no satellite image in this project. A Python program lays out the fields, roads and river, then plants about 35,000 trees and builds more than 400 houses and sheds. Blender lights the scene and renders it.

The NDVI and soil layers are the same 3D scene with different ground and leaf colours, which is why they line up exactly when you switch.

You can render the farm yourself. The steps are in [`scene/`](scene/README.md).

### Project layout

```text
index.html     the page
src/app.js     map, charts, cards, menus and search
src/data.js    sample data: fields, stress zones, trend and yield
src/style.css  desktop, tilted and phone layouts
assets/        the rendered map layers
fonts/         Host Grotesk and Arimo
scene/         the code that makes the 3D farm
docs/images/   pictures in this README
```

To try your own farm, start with `src/data.js`. Each field is a name, an outline, an area, a crop and a health score.

## What's next

- [ ] Load fields from a GeoJSON file
- [ ] Show live weather for the farm's location
- [ ] Read real NDVI from open satellite data
- [ ] Save changes between visits
- [ ] Connect real soil probes and machines

## Credits

- **Design:** inspired by an existing farm dashboard concept. The code, map, 3D scene and drawings here were made for this project.
- **Fonts:** Host Grotesk and Arimo, both under the SIL Open Font License 1.1. See [`fonts/LICENSES.txt`](fonts/LICENSES.txt).
- **3D scene:** rendered with [Blender](https://www.blender.org).
