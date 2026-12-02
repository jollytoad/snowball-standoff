# AGENTS.md

Snowball Standoff: two-player one-keyboard snowball fight. Plain HTML + Three.js ES modules, no framework, no build step, no tests or linters.

## Running and verifying

- ES modules require a web server; `file://` does not work. Run `./start.sh` (serves on port 8123 and opens the browser) or serve manually, e.g. `python3 -m http.server 8123`.
- Three.js and the pixel font load from a CDN via the import map in `index.html`; first load needs internet.
- Verification is manual: reload the page in a browser and check the console for errors. There is no test suite.

## Browser-testing gotchas

- Background tabs are throttled: the game crawls and screenshots show stale frames. Focus the tab before testing or screenshotting.
- The browser caches ES modules. After any code edit, reload with cache disabled (`ignoreCache: true`), or you will test stale code.
- Ask before reloading if the user may be mid-match; live play is easily disrupted.
- To drive internals deterministically, temporarily add a `window.__dbg` hook in `src/main.js` (must be placed before the initial `frame()` call — hooks added after it sit in dead code). Remove the hook before finishing.

## Tuning locations

- All gameplay numbers: `RULES` at the top of `src/entities.js` (match length, snow economy, `powerTime`, `freezeTime`, `rinkTime`, `presentLife`).
- Present contents rarity: `RARE_ODDS` in `src/main.js` (`catchPresent`).
- Santa fly-by/drop schedule: `src/santa.js`.
- Glitch-burst schedule: fuzz scheduler at the bottom of `initScene` in `src/scene.js`.

## Code quirks

- The scene renders at ~320px internal width (`TARGET_W` in `src/scene.js`) with nearest-neighbor upscale; post passes run at that low res. Do not raise resolutions "to fix" blur — pixelation is intentional.
- `ShaderPass` clones uniform objects at construction; mutate `fuzzPass.uniforms.*` at runtime, never a pre-built reference.
- GLSL: `active` is a reserved word; duplicate variable names in one shader fail silently to break — a `band` collision has bitten before.
- The arena is an orthographic side view; the moon/haze/night gradient is baked into the sky backdrop plane in `src/arena.js`, not overlay quads (overlays caused AO seams).

## Deploying

- `./deploy.sh` stages the site into `.tmp/dist` (only `index.html`, `style.css`, `src/`) and runs `wrangler deploy`. Live at https://snowball.gubbins.app; domain and DNS are managed by the `routes` entry in `wrangler.jsonc`.
- Wrangler auth is a stored OAuth token (`wrangler login`); re-run it only if deploys fail with auth errors.

## Workflow

- Do not commit without the user explicitly saying "commit"; leave changes uncommitted otherwise.
