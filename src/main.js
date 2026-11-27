// Entry point: index.html loads this file. It describes the game to Phaser and starts it.
import * as Phaser from 'phaser';
import { SETTINGS } from './settings.js';
import { Game } from './scenes/Game.js';

const config = {
    type: Phaser.WEBGL,              // force WebGL
    parent: 'game-container',        // the <div id="game-container"> in index.html
    width: SETTINGS.screenWidth,     // internal resolution; the game always "thinks" in these pixels
    height: SETTINGS.screenHeight,
    backgroundColor: '#211f30',
    pixelArt: true,                  // no smoothing: pixel art stays sharp when scaled up
    roundPixels: true,
    scale: {
        mode: Phaser.Scale.FIT,               // stretch to the window, keep proportions
        autoCenter: Phaser.Scale.CENTER_BOTH
    },
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { x: 0, y: SETTINGS.gravity },
            debug: false             // set to true to see the hitboxes
        }
    },
    scene: [Game]
};

new Phaser.Game(config);
