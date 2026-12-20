# Hermes Office

Give your Hermes agents a shared 3D office. Pick an agent, send a task and open the result at its desk. Each agent has a winged helmet, a profile color and a seat of its own.

## Install

Use a current build of Hermes Desktop with Hermes 0.21.6 or later. Run the command on the machine that runs Desktop.

### Install from a GitHub commit

To install a specific build, copy its full 40-character commit ID from GitHub and replace `COMMIT_SHA` below.

```sh
hermes plugins install Adolanium/hermes-office/catalog --ref COMMIT_SHA
```

### Install from Hermes Market

Search for **hermes-office** in **Hermes Market → Plugins**, or run the following command for the catalog version. The catalog can trail the latest GitHub changes.

```sh
hermes plugins install hermes-office
```

Restart Hermes Desktop or rescan plugins. Enable **Office** in the agent’s **Settings → Plugins** or the classic **Capabilities → Plugins**. Choose **Office** in the sidebar or **Open office floor** in the command palette.

Keep one installation. If you installed `plugin.js` manually, back up the folder and move it out of the Desktop plugin directory before switching. Keep your plugin settings. Running `hermes plugins update hermes-office` on a catalog installation moves it to the current reviewed version, including when you previously chose a specific commit.

## Work at the desks

Pick a bot by its nameplate, enter a task in the bottom bar, and press Send. An envelope flies to its desk. Each task goes into that bot's existing **Bot Chat**, keeping its history in one conversation. Double-click a nameplate or choose **open chat** to go there.

Click the avatar beside the name picker to inspect the selected messenger. Drag the model or press the left and right arrow keys to rotate it. Press Escape to return to your draft. The portrait uses the same character rig and profile color as the office. If WebGL2 is unavailable it shows the profile image instead.

Confirmed completions earn a star and leave a parcel on the desk. Click a parcel or the news notice to open the result.

Session-scoped questions and approval requests make the bot raise a hand. Choose **Raised hand · open question** or the header's needs-input notice to open the corresponding chat. The Office never answers approvals itself. Failed and unconfirmed tasks retain their recovery controls and never earn completion rewards.

## Interacting with bots

Tap a bot to pet it, hold to let it sleep, or drag it around the office. Select a moved bot and choose **back to desk** at its workstation to send it home. Outside text fields and other controls, use the arrow keys to move the selected idle bot, Shift for a larger step, P to pet it and Enter to open its chat.

Furniture and the cat are scenery. The office reads existing placements and bot personalities without modifying saved customization data. Bot movement and tasks remain available in the illustrated fallback.

## Desktop compatibility

The standalone distribution is [plugin.js](plugin.js). For a manual installation, place that file in a folder named `hermes-office` under your Desktop plugin directory and run **Reload desktop plugins**. On Windows the default location is `%USERPROFILE%\AppData\Local\hermes\desktop-plugins\hermes-office`.

Desktop supplies React and the Hermes SDK. The plugin bundles Three.js, the models and the material textures. It runs without an asset server, Blender or npm. Older Desktop shells with a 512 KiB plugin limit cannot load the file.

Office uses owner-routed `host.requestProfile`, `host.onEvent` and `host.openSession`. It reuses saved Bot Mode names and avatars and checks ownership before routing background requests. Bot Mode can stay off.

The 3D view uses WebGL2. The illustrated room takes over if graphics acceleration is unavailable. If the graphics context is lost, the composer and task session stay mounted while the 3D view recovers.

## Development

Use Node.js and Python 3.11 or later for the build and packaging commands.

```powershell
npm ci --prefix tools/preview
node tools/preview/distribute.mjs
node tools/preview/build.mjs
node tools/preview/serve.mjs
```

Open [the interactive preview](http://localhost:4877/preview.html). It renders the actual plugin with a local SDK stand-in and simulated six-second tasks. Its storage is isolated from Hermes. Hover or tab into the lower left preview strip to switch between light and dark mode.

The [six-person scenario](http://localhost:4877/preview.html?fixture=1) uses temporary storage and real picker, submit, and open-result actions against the mock SDK. After about 12 seconds, Pixel’s result has been opened, Nova has news and Pip has a question. Reload to run it again. Use `?transient=1` for a fresh manual session without touching previous preview saves. Other preview options include `?count=30&long=1`, `?state=error`, `?state=loading`, and `?outcome=failed`, `unconfirmed`, `duplicate` or `question`.

### Editable sources

- `src/office.js` owns React, the fallback room, SDK calls, storage and simulation.
- `src/layout.mjs` projects the room and inverts pointer positions. It also plans aisle routes. Existing furniture percentages and story snapshots keep their format. New seat saves include normalized floor coordinates alongside the old CSS pixel fields.
- `src/render.js`, `src/lighting.js`, `src/environment.js`, `src/robots.js` and `src/office.css` implement the scene, motion and controls. `src/three.js` lists the renderer exports to bundle.
- `src/porcelain.js` shades the miniature figures in the room and in `src/studio.js`, the on-demand portrait view.
- `scripts/hermes.py` builds the layered chiton in Blender 5.3.1. Regenerate `src/chiton.js` from the repository root with `blender --background --factory-startup --python-exit-code 1 --python scripts/hermes.py` when changing the costume. Normal builds use the checked-in mesh. The animated limbs, head, wings and props are constructed in `src/robots.js`.
- `scripts/office_models.py` builds the furniture, architectural fittings, café, plants, cat and toys from the four `scripts/office_*.py` design modules in Blender 5.3.1. Run `blender --background --factory-startup --python-exit-code 1 --python scripts/office_models.py` at the repository root to regenerate `src/office-meshes.js`. The exporter evaluates bevels and subdivision before packing positions and polygon indices. `src/models.js` reconstructs indexed geometry for the room and hand props. Normal builds and Desktop use the embedded data without Blender.
- `scripts/desk_light.py` renders the furnished and empty floor in Blender Cycles. Their ratio gives the light lost under each desk. After changing the desk top, leg spacing or lighting rig, regenerate `src/desk-light.js` with `blender --background --factory-startup --python-exit-code 1 --python scripts/desk_light.py`. The plugin reuses the resulting shadow at every desk and handles movable furniture separately.
- `src/materials.js` crops the four swatches in `src/office-materials.webp` into maple, felt, knit and woven fabric textures. The build embeds this atlas in the standalone file. No asset server is needed.

Run `node tools/preview/distribute.mjs` after editing these sources. The generated root `plugin.js` is the input to both the preview and catalog. Verify the generated files and run the tests with

```powershell
node tools/preview/distribute.mjs --check
node tools/preview/build.mjs
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -p 'test_*.py'
python3 scripts/build_catalog.py --check
git diff --check
```

To run the optional browser suite, leave the preview server running and open another terminal.

```sh
npm install --prefix tools/preview --no-save --package-lock=false @playwright/test
tools/preview/node_modules/.bin/playwright install chromium
node tests/browser.mjs
```

The suite uses isolated browser contexts and rejects external requests. It reports rendered frames, frame timing, startup and JavaScript heap across reloads. An existing Playwright install can be selected with `PLAYWRIGHT_ROOT` and `CHROMIUM_PATH`.

Tests cover task routing and lifecycle, bot gestures, room migration, animation, saved placements, personality persistence and input-request correlation.

### Packaging

The [catalog package](catalog/) follows the [combined package layout](https://hermes-agent.nousresearch.com/docs/developer-guide/desktop-plugin-sdk#one-package-both-sdks). It adds no Agent tools, hooks or middleware. Both installation paths use the same Desktop bundle.

After editing the source, regenerate both copies and commit them together.

```sh
node tools/preview/distribute.mjs
python3 scripts/build_catalog.py
python3 scripts/build_catalog.py --check
```

Catalog releases use `catalog-vX.Y.Z` tags on `release/catalog-*` branches. Earlier post releases used `catalog-v0.1.0-N`. Catalog releases stay separate from the latest standalone release.

## License

MIT
