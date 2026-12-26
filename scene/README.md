# The farm, from code

These scripts make the three map layers and the clouds in `assets/`. They run in order, each one reading what the last one wrote to `build/`.

| Step | Script | What it does |
| --- | --- | --- |
| 1 | `maps.py` | Draws the ground, plant health and soil, and places every tree and house |
| 2 | `blend.py` | Builds the scene in Blender and renders it |
| 3 | `post.py` | Grades the colours and saves the layers |
| 4 | `clouds.py` | Draws the clouds |
| 5 | `blur.py` | Makes the small blurred copies behind the glass panels |

`plan.py` holds the field layout. `outlines.py` turns it into the outlines, areas and health scores used in `src/data.js`.

## Render it

You don't need to install Blender, because it comes as the Python package `bpy`. That package needs a specific Python version. These scripts were run with Python 3.13 and Blender 5.3.

```bash
cd scene
pip install -r requirements.txt

python maps.py
python blend.py 0.4 6 build/satellite.exr
MODE=ndvi python blend.py 0.4 6 build/ndvi.exr
MODE=soil python blend.py 0.4 6 build/soil.exr
python post.py sno
python clouds.py
python blur.py
```

The finished pictures are in `build/out/`. Copy them to `assets/` to see them in the app.

The two numbers after `blend.py` are size and quality. `0.4 6` is a quick preview that took about 15 seconds a layer on four CPU cores. For full size, use `2` for the satellite layer and `1.25` for the other two, with 24 samples or more. Those take minutes.
