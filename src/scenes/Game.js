// The Game scene: builds one level from LEVELS, runs it, and moves on to the next.
import * as Phaser from 'phaser';
import { SETTINGS } from '../settings.js';
import { LEVELS } from '../levels.js';
import { Player } from '../objects/Player.js';

// Total apples in the whole game, for the HUD ("Apples 3/9").
const TOTAL_APPLES = LEVELS.reduce(
    (sum, level) => sum + level.map.join('').split('o').length - 1, 0);

export class Game extends Phaser.Scene {
    constructor() {
        super('Game');
    }

    // init runs first. `data` is what we pass to scene.restart() when changing level.
    init(data) {
        this.levelIndex = data.levelIndex ?? 0;
        this.deaths = data.deaths ?? 0;
        this.timeMs = data.timeMs ?? 0;
        this.applesCollected = data.applesCollected ?? 0;
        this.levelDone = false;
        this.gameFinished = false;
        this.lastDeathTime = 0;
    }

    preload() {
        this.load.setPath('assets');
        const frog = { frameWidth: 32, frameHeight: 32 };
        this.load.spritesheet('frog-idle', 'player/idle.png', frog);
        this.load.spritesheet('frog-run', 'player/run.png', frog);
        this.load.spritesheet('frog-jump', 'player/jump.png', frog);
        this.load.spritesheet('frog-fall', 'player/fall.png', frog);
        this.load.spritesheet('frog-wall', 'player/wall-slide.png', frog);
        this.load.spritesheet('apple', 'items/apple.png', frog);
        this.load.spritesheet('apple-collected', 'items/collected.png', frog);
        this.load.image('terrain', 'terrain.png');
        this.load.image('spikes', 'traps/spikes.png');
        this.load.image('goal', 'items/goal.png');
        this.load.image('dust', 'dust.png');
        this.load.image('bg-blue', 'backgrounds/blue.png');
        this.load.image('bg-green', 'backgrounds/green.png');
        this.load.image('bg-purple', 'backgrounds/purple.png');
        this.load.audio('sfx-jump', 'sounds/jump.ogg');
        this.load.audio('sfx-apple', 'sounds/coin.ogg');
        this.load.audio('sfx-death', 'sounds/break.ogg');
    }

    create() {
        const level = LEVELS[this.levelIndex];
        const S = SETTINGS.tileSize;
        this.worldWidth = level.map[0].length * S;
        this.worldHeight = level.map.length * S;

        this.physics.resume(); // in case the previous level paused it
        this.createAnimations();

        // Background: a small 64x64 image repeated over the whole screen.
        // scrollFactor 0 = it stays put when the camera moves.
        this.background = this.add.tileSprite(0, 0, SETTINGS.screenWidth, SETTINGS.screenHeight, level.background)
            .setOrigin(0, 0)
            .setScrollFactor(0);

        // Ground: a Phaser tilemap built from the '#' characters.
        const map = this.make.tilemap({ data: this.buildTileData(level.map), tileWidth: S, tileHeight: S });
        const tileset = map.addTilesetImage('terrain');
        this.groundLayer = map.createLayer(0, tileset, 0, 0);
        this.groundLayer.setCollisionByExclusion([-1]); // every tile except "empty" is solid

        this.spawnObjects(level.map);

        this.player = new Player(this, this.spawnPoint.x, this.spawnPoint.y, this.groundLayer);

        // Who reacts to whom
        this.physics.add.collider(this.player, this.groundLayer);
        this.physics.add.overlap(this.player, this.spikes, () => this.killPlayer());
        this.physics.add.overlap(this.player, this.apples, (player, apple) => this.collectApple(apple));
        this.physics.add.overlap(this.player, this.goal, () => this.reachGoal());

        this.player.on('jump', () => this.sound.play('sfx-jump', { volume: 0.4 }));

        // Side walls of the world are solid, the bottom is open (falling into a pit = death).
        this.physics.world.setBounds(0, 0, this.worldWidth, this.worldHeight);
        this.physics.world.setBoundsCollision(true, true, false, false);

        // Camera follows the player but never shows anything outside the level.
        const cam = this.cameras.main;
        cam.setBounds(0, 0, this.worldWidth, this.worldHeight);
        cam.startFollow(this.player, true, 0.15, 0.15);
        cam.fadeIn(250);

        this.createEffects();
        this.createHud(level);

        this.restartKey = this.input.keyboard.addKey('R');
    }

    // --- Level building ---------------------------------------------------

    // Turns the text map into tile numbers for the terrain image (-1 = empty).
    // "Auto-tiling": each ground tile looks at its neighbours to pick the right piece,
    // e.g. grass on top only where there is air above.
    buildTileData(rows) {
        // In terrain.png (22 tiles per row) the green grass block is these 9 tiles:
        //   6  7  8      top-left    top    top-right
        //  28 29 30      left        middle right
        //  50 51 52      bottom-left bottom bottom-right
        const GRASS = [[6, 7, 8], [28, 29, 30], [50, 51, 52]];

        const solid = (col, row) => {
            if (row < 0) return false;                                       // sky above the level
            if (row >= rows.length || col < 0 || col >= rows[0].length) return true; // edges: ground continues
            return rows[row][col] === '#';
        };

        return rows.map((line, row) => [...line].map((ch, col) => {
            if (ch !== '#') return -1;
            const r = !solid(col, row - 1) ? 0 : !solid(col, row + 1) ? 2 : 1;
            const c = !solid(col - 1, row) ? 0 : !solid(col + 1, row) ? 2 : 1;
            return GRASS[r][c];
        }));
    }

    // Creates spikes, apples, the goal and the start point from the other characters.
    spawnObjects(rows) {
        const S = SETTINGS.tileSize;
        this.spikes = this.physics.add.staticGroup();
        this.apples = this.physics.add.staticGroup();

        rows.forEach((line, row) => [...line].forEach((ch, col) => {
            const x = col * S + S / 2;   // centre of the tile
            const y = row * S + S / 2;

            if (ch === 'P') {
                // The frog is 32 px tall and its feet are at the bottom of the picture,
                // so its centre goes 16 px above the bottom of the tile.
                this.spawnPoint = { x, y: (row + 1) * S - 16 };
            } else if (ch === '^') {
                const spike = this.spikes.create(x, y, 'spikes');
                spike.body.setSize(12, 6, false).setOffset(2, 10); // only the sharp part hurts
            } else if (ch === 'o') {
                const apple = this.apples.create(x, y, 'apple').play('apple-spin');
                apple.body.setSize(14, 14);
            } else if (ch === 'G') {
                // The trophy is 64x64; stand it on the floor of its tile.
                this.goal = this.physics.add.staticImage(x, (row + 1) * S - 32, 'goal');
                this.goal.body.setSize(28, 40, false).setOffset(18, 24);
            }
        }));
    }

    createAnimations() {
        if (this.anims.exists('idle')) return; // animations are global: create them only once
        const make = (key, texture, frameRate, repeat = -1) => this.anims.create({
            key, frameRate, repeat,
            frames: this.anims.generateFrameNumbers(texture)
        });
        make('idle', 'frog-idle', 20);
        make('run', 'frog-run', 20);
        make('jump', 'frog-jump', 1);
        make('fall', 'frog-fall', 1);
        make('wall-slide', 'frog-wall', 20);
        make('apple-spin', 'apple', 20);
        make('apple-collected', 'apple-collected', 20, 0);
    }

    // --- Effects (particles + WebGL filters) ------------------------------

    createEffects() {
        // Small dust puff when jumping or landing.
        this.dust = this.add.particles(0, 0, 'dust', {
            lifespan: 350,
            speed: { min: 10, max: 45 },
            angle: { min: 200, max: 340 },  // mostly sideways and up
            scale: { start: 0.7, end: 0 },
            alpha: { start: 0.9, end: 0 },
            emitting: false                  // only when we call explode()
        });
        const puff = () => this.dust.explode(6, this.player.x, this.player.body.bottom);
        this.player.on('jump', puff);
        this.player.on('land', puff);

        this.deathBurst = this.add.particles(0, 0, 'dust', {
            lifespan: 500,
            speed: { min: 60, max: 160 },
            scale: { start: 1, end: 0 },
            tint: 0xff4d4d,
            emitting: false
        });

        // WebGL filters: GPU shader effects built into Phaser 4.
        // A glow around the goal trophy...
        this.goal.enableFilters();
        this.goal.filters.external.addGlow(0xfff2a8, 3, 0, 1, false, 10, 6);
        // ...and a soft dark vignette around the edges of the screen.
        this.cameras.main.filters.external.addVignette(0.5, 0.5, 0.85, 0.35);
    }

    // --- HUD --------------------------------------------------------------

    createHud(level) {
        const style = { fontFamily: 'monospace', fontSize: '10px', color: '#ffffff', stroke: '#000000', strokeThickness: 3 };
        this.hud = this.add.text(8, 6, '', style).setScrollFactor(0).setDepth(10);

        // Level name in the middle of the screen, fading out.
        const title = this.add.text(SETTINGS.screenWidth / 2, 70,
            `Level ${this.levelIndex + 1}: ${level.name}`,
            { ...style, fontSize: '16px', strokeThickness: 4 })
            .setOrigin(0.5).setScrollFactor(0).setDepth(10);
        this.tweens.add({ targets: title, alpha: 0, delay: 1200, duration: 600, onComplete: () => title.destroy() });
    }

    updateHud() {
        const seconds = (this.timeMs / 1000).toFixed(2);
        this.hud.setText(
            `Level ${this.levelIndex + 1}/${LEVELS.length}   Deaths ${this.deaths}   ` +
            `Apples ${this.applesCollected}/${TOTAL_APPLES}   Time ${seconds}s`);
    }

    // --- Game events ------------------------------------------------------

    killPlayer() {
        // Touching two spikes at once would call this twice; ignore repeats for a moment.
        if (this.time.now - this.lastDeathTime < 200 || this.levelDone) return;
        this.lastDeathTime = this.time.now;

        this.deaths++;
        this.sound.play('sfx-death', { volume: 0.5 });
        this.deathBurst.explode(20, this.player.x, this.player.y);
        this.cameras.main.shake(120, 0.01);
        this.player.respawn(this.spawnPoint.x, this.spawnPoint.y);
    }

    collectApple(apple) {
        apple.body.enable = false;  // can't be collected twice
        this.applesCollected++;
        this.sound.play('sfx-apple', { volume: 0.5 });
        apple.play('apple-collected');
        apple.once('animationcomplete', () => apple.destroy());
    }

    reachGoal() {
        if (this.levelDone) return;
        this.levelDone = true;
        this.physics.pause();
        this.player.anims.pause();

        // Level-complete tune: the apple sound three times, each one higher.
        // detune is in cents (100 = one semitone), delay is in seconds.
        [0, 400, 700].forEach((detune, i) =>
            this.sound.play('sfx-apple', { detune, delay: i * 0.12, volume: 0.5 }));

        const next = this.levelIndex + 1;
        if (next < LEVELS.length) {
            this.cameras.main.fadeOut(300);
            this.cameras.main.once('camerafadeoutcomplete', () => {
                this.scene.restart({
                    levelIndex: next,
                    deaths: this.deaths,
                    timeMs: this.timeMs,
                    applesCollected: this.applesCollected
                });
            });
        } else {
            this.showFinishScreen();
        }
    }

    showFinishScreen() {
        this.gameFinished = true;
        const { screenWidth: w, screenHeight: h } = SETTINGS;
        this.add.rectangle(0, 0, w, h, 0x000000, 0.6).setOrigin(0).setScrollFactor(0).setDepth(20);
        this.add.text(w / 2, h / 2,
            `You made it!\n\nTime    ${(this.timeMs / 1000).toFixed(2)}s\n` +
            `Deaths  ${this.deaths}\nApples  ${this.applesCollected}/${TOTAL_APPLES}\n\nPress R to play again`,
            { fontFamily: 'monospace', fontSize: '16px', color: '#ffffff', align: 'center', stroke: '#000000', strokeThickness: 4 })
            .setOrigin(0.5).setScrollFactor(0).setDepth(21);
    }

    // --- Every frame ------------------------------------------------------

    update(time, delta) {
        if (this.gameFinished) {
            if (Phaser.Input.Keyboard.JustDown(this.restartKey)) this.scene.restart({});
            return;
        }
        if (this.levelDone) return;

        this.timeMs += delta;
        this.player.update(delta);

        // R = give up and restart from the start point (counts as a death).
        if (Phaser.Input.Keyboard.JustDown(this.restartKey)) this.killPlayer();
        // Fell into a pit
        if (this.player.y > this.worldHeight + 32) this.killPlayer();

        this.background.tilePositionY -= delta * 0.02; // slow scroll, so the sky feels alive
        this.updateHud();
    }
}
