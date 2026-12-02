# Snowball Standoff

A two-player, one-keyboard Christmas snowball fight. Retro 8-bit vibe,
rendered with modern techniques: real-time shadows, bloom, and layered
falling snow. Built with HTML + Three.js only, no frameworks, no build step.

**Play it: https://snowball.gubbins.app**

## Run it

ES modules need a web server (opening `index.html` directly will not work):

```sh
./start.sh
```

This starts `python3 -m http.server 8123` (skipping it if that port
already has a server) and opens http://localhost:8123 in a browser.
Or serve manually, e.g. `python3 -m http.server 8000`, and open the
page at that port.

Three.js and the pixel font load from a CDN, so the first load needs internet.

## Controls

| Player   | Move left | Move right | Crouch | Throw |
| -------- | --------- | ---------- | ------ | ----- |
| Player 1 | A         | D          | S      | W     |
| Player 2 | J         | L          | K      | I     |

Pick (tap): crouch. You stay crouched until you press throw.

- Move while crouched to push snow: it pockets into your supply and
  grows a loose snowball ahead of you (slow going).
- Press throw while crouched: stand up. The pushed snow is banked,
  and the ball settles into a snowman (6+ snow) — all or nothing.

Throw (press and hold while standing): charge, release to throw.
While charging, a dotted arc previews where the ball will fly; it
blinks at full charge.
Crouching ducks your hitbox under high throws, but low throws and
arcs landing on you still connect.

The crouch key crouches. Snowmen take 5 hits; broken cover just
crumbles away.

## Rules

- 90 seconds. Each clean snowball hit scores 1 point.
- Most points wins. A tie goes to sudden death: first hit wins.
- A hit knocks the victim down and stuns them briefly.
- Santa's sleigh makes a fly-past every 10-15 seconds and drops
  1-3 gifts. Walk over one to catch a random power-up (8 seconds):
  **Triple Throw** (three-ball spread), **Shield** (hits do nothing)
  or **Freeze** (your opponent is locked down for 2 seconds until
  thawed by a hit). **Ice Rink** turns the whole floor to ice for
  12 seconds: everyone slides. Rare one-shots (about 1 in 10 each):
  **Coal** empties your snow, pushed ball included; **Gold** tops
  you up to full. One power-up at a time; a new one replaces the
  old. Power-ups are off during sudden death.
- **Ice Rink** turns the whole floor to ice for 12 seconds: everyone
  slides. Rare one-shots (about 1 in 10 each): **Coal** empties your
  snow, pushed ball included; **Gold** tops you up to full. One
  power-up at a time; a new one replaces the old. Power-ups are off
  during sudden death.
- Press M to toggle music.

On a touch device the game goes fullscreen and shows a diamond pad
per player at the top corners: hold the side buttons to move, tap
the bottom button to crouch (you stay crouched until you press
throw), and hold the top button to charge a throw (release to
throw). The pads behave exactly like the keyboard keys.

## Tuning

All gameplay numbers live in `RULES` at the top of `src/entities.js`:
match length, snow economy, stun time, charge time, and more.

## Code layout

```
index.html      page shell, HUD, import map for Three.js CDN
style.css       fullscreen layout and retro HUD
src/main.js     game loop, match state, scoring, power-up flow
src/scene.js    renderer, ortho camera, lights, bloom, snowfall
src/arena.js    ground, houses, Christmas tree, lamps, sky, aurora
src/entities.js players, snowballs, cover, presents, particles, tuning
src/santa.js    periodic sleigh fly-past with present drops
src/input.js    two-player key mapping
src/audio.js    Web Audio chiptune engine
```
