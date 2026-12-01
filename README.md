# Snowball Standoff

A two-player, one-keyboard Christmas snowball fight. Retro 8-bit vibe,
rendered with modern techniques: real-time shadows, bloom, and layered
falling snow. Built with HTML + Three.js only, no frameworks, no build step.

## Run it

ES modules need a web server (opening `index.html` directly will not work):

```sh
python3 -m http.server 8000
```

Then open http://localhost:8000

Three.js and the pixel font load from a CDN, so the first load needs internet.

## Controls

| Player   | Move left | Move right | Pick / build | Throw |
| -------- | --------- | ---------- | ------------ | ----- |
| Player 1 | A         | D          | S            | W     |
| Player 2 | ◀         | ▶          | ▼            | ▲     |

Pick is context-sensitive (tap it):

- On a snow pile: gather snow.
- On open ground: build a snow wall (costs 4 snow).
- Next to your own wall: upgrade it to a snowman (costs 4 snow).

Throw: hold to charge, release to throw. Longer hold throws farther.

The pick key is context-sensitive. Walls take 3 hits, snowmen take 5.
Broken cover returns some snow to the nearest pile.

## Rules

- 90 seconds. Each clean snowball hit scores 1 point.
- Most points wins. A tie goes to sudden-death overtime: first hit wins.
- A hit knocks the victim down and stuns them briefly.
- Press M to toggle music.

## Tuning

All gameplay numbers live in `RULES` at the top of `src/entities.js`:
match length, snow economy, stun time, charge time, and more.

## Code layout

```
index.html      page shell, HUD, import map for Three.js CDN
style.css       fullscreen layout and retro HUD
src/main.js     game loop, match state, scoring
src/scene.js    renderer, ortho camera, lights, bloom, snowfall
src/arena.js    ground, houses, Christmas tree, lamps, snow piles
src/entities.js players, snowballs, cover, piles, particles, tuning
src/input.js    two-player key mapping
src/audio.js    Web Audio chiptune engine
```
