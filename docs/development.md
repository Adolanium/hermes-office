# Developing Hermes Office

[Back to Hermes Office](../README.md)

Run the commands from the repository root with Node.js and Python 3.11 or later. The checked-in meshes and textures let you build and run the plugin without Blender.

## Local preview

```sh
npm ci --prefix tools/preview
node tools/preview/distribute.mjs
node tools/preview/build.mjs
node tools/preview/serve.mjs
```

Open [the preview](http://localhost:4877/preview.html). It loads the standalone plugin with a [simulated Desktop SDK](../tools/preview/live-sdk.js). Tasks take six seconds by default. Preview storage stays separate from Hermes. Hover over the bottom left corner or tab to the preview controls to switch themes.

| Preview | What to check |
| --- | --- |
| [Six agents](http://localhost:4877/preview.html?fixture=1) | After about 12 seconds, Pixel’s result has been opened, Nova has a parcel and Pip has a question. Reload to replay. |
| [Temporary session](http://localhost:4877/preview.html?transient=1) | Try gestures and tasks without changing previous preview saves. |
| [Large roster](http://localhost:4877/preview.html?count=30&long=1) | Scroll through 30 desks with long names and resize the window. |
| [Loading](http://localhost:4877/preview.html?state=loading) and [error](http://localhost:4877/preview.html?state=error) | Inspect startup and retry behavior. |

Append `?outcome=failed`, `?outcome=unconfirmed`, `?outcome=duplicate` or `?outcome=question` to the preview URL to exercise task handling.

## Source map

| Files | Responsibility |
| --- | --- |
| [office.js](../src/office.js) | React UI, simulation, illustrated fallback, SDK calls, task ownership and storage |
| [layout.mjs](../src/layout.mjs) | Room projection, pointer coordinates, seat migration and aisle routes |
| [render.js](../src/render.js), [lighting.js](../src/lighting.js), [environment.js](../src/environment.js), [office.css](../src/office.css) | Scene lifecycle, lighting, room geometry and controls |
| [robots.js](../src/robots.js), [porcelain.js](../src/porcelain.js), [studio.js](../src/studio.js) | Character rigs, animation, shading and portrait viewer |
| [models.js](../src/models.js), [materials.js](../src/materials.js), [three.js](../src/three.js) | Mesh decoding, material textures and the bundled Three.js exports |

Desktop supplies React and the Hermes SDK. Office relies on owner-routed `host.requestProfile`, `host.onEvent` and `host.openSession`. Preserve session ownership when handling requests and deliveries. Seat saves include normalized floor coordinates alongside the original CSS pixel fields. Keep existing furniture percentages and story snapshots readable.

## Regenerate the artwork

The Blender scripts were built with Blender 5.3.1. Run only the scripts for the assets you change. Regenerate the desk shadows after changing desk geometry or the lighting rig.

```sh
blender --background --factory-startup --python-exit-code 1 --python scripts/hermes.py
blender --background --factory-startup --python-exit-code 1 --python scripts/office_models.py
blender --background --factory-startup --python-exit-code 1 --python scripts/desk_light.py
```

- [hermes.py](../scripts/hermes.py) exports the layered chiton to [chiton.js](../src/chiton.js).
- [office_models.py](../scripts/office_models.py) evaluates bevels and subdivision on the furniture, fittings, plants, cat and props. It packs vertex positions and polygon indices in [office-meshes.js](../src/office-meshes.js).
- [desk_light.py](../scripts/desk_light.py) compares furnished and empty floor renders in Cycles to produce the shadow in [desk-light.js](../src/desk-light.js).
- [office-materials.webp](../src/office-materials.webp) contains the maple, felt, knit and woven fabric swatches. The build embeds the texture atlas in the bundle.

## Build both distributions

```sh
node tools/preview/distribute.mjs
python3 scripts/build_catalog.py
```

The [standalone plugin](../plugin.js) feeds both the preview and the [catalog package](../catalog/). Commit both generated copies with the source. The catalog uses the [combined package layout](https://hermes-agent.nousresearch.com/docs/developer-guide/desktop-plugin-sdk#one-package-both-sdks) and adds no Agent tools, hooks or middleware.

## Verify

```sh
node tools/preview/distribute.mjs --check
node tools/preview/build.mjs
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -p 'test_*.py'
python3 scripts/build_catalog.py --check
git diff --check
```

For the browser suite, keep the preview server running and open a second terminal.

```sh
npm install --prefix tools/preview --no-save --package-lock=false @playwright/test
tools/preview/node_modules/.bin/playwright install chromium
node tests/browser.mjs
```

Set `PLAYWRIGHT_ROOT` and `CHROMIUM_PATH` to reuse an existing Playwright installation and Chromium binary. The suite isolates browser contexts, rejects external requests and measures frame timing, startup and JavaScript heap across reloads. It exercises roster changes, scrolling, task delivery, gestures, the portrait and graphics fallback.

To test a particular GitHub revision, use a separate Hermes profile and replace `COMMIT_SHA` with the full 40-character commit ID.

```sh
hermes plugins install Adolanium/hermes-office/catalog --ref COMMIT_SHA --enable
```

Catalog releases use `catalog-vX.Y.Z` tags on `release/catalog-*` branches. Earlier post releases used `catalog-v0.1.0-N`. Keep catalog releases separate from the latest standalone release.
