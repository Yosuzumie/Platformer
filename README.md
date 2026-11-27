# Frog Jump

**Author:** Vladimir Tanev, F108837

A small 2D platformer made with **Phaser 4**, rendered with **WebGL**.
NBU course project.

## Run it

```
npm install
npm run dev
```

Then open http://localhost:8080.

## Controls

| Key | Action |
|---|---|
| ← → (or A D) | run |
| ↑ / Space / Z / W | jump (hold for a higher jump) |
| Hold toward a wall while falling | wall slide |
| Jump while on a wall | wall jump |
| R | restart from the level start |

## WebGL

`type: Phaser.WEBGL` in `main.js` forces the WebGL renderer. Two GPU shader effects
(Phaser 4 filters) are used in `Game.js` → `createEffects()`: a glow around the goal
trophy and a vignette on the camera.

## Credits

See `CREDITS.txt`.
