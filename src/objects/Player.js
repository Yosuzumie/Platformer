// The player: reads the keyboard and decides the frog's speed every frame.
// Phaser's Arcade Physics then moves the body and stops it at walls and floors.
import * as Phaser from 'phaser';
import { SETTINGS } from '../settings.js';

// Moves `value` toward `target` by at most `step`, without overshooting.
// Used for acceleration: speed grows a little every frame instead of jumping to full speed.
function approach(value, target, step) {
    if (value < target) return Math.min(value + step, target);
    return Math.max(value - step, target);
}

export class Player extends Phaser.Physics.Arcade.Sprite {
    constructor(scene, x, y, groundLayer) {
        super(scene, x, y, 'frog-idle');
        scene.add.existing(this);
        scene.physics.add.existing(this);

        this.groundLayer = groundLayer;    // used to check for walls next to us

        // The body (hitbox) is smaller than the 32x32 picture, so near-misses feel fair.
        this.body.setSize(SETTINGS.bodyWidth, SETTINGS.bodyHeight);
        this.body.setOffset(SETTINGS.bodyOffsetX, SETTINGS.bodyOffsetY);
        this.body.setMaxVelocityY(SETTINGS.maxFallSpeed);
        this.setCollideWorldBounds(true);

        this.keys = scene.input.keyboard.addKeys('LEFT,RIGHT,UP,A,D,W,SPACE,Z');

        // Timers count down in milliseconds. Above 0 means "still active".
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.wallJumpLockTimer = 0;

        this.wasOnGround = false;
        this.wasJumpHeld = false;
    }

    respawn(x, y) {
        this.setPosition(x, y);
        this.setVelocity(0, 0);
        this.coyoteTimer = 0;
        this.jumpBufferTimer = 0;
        this.wallJumpLockTimer = 0;
    }

    // Is there a solid tile right next to us? side: -1 = left, 1 = right
    touchingWall(side) {
        const body = this.body;
        const x = side < 0 ? body.left - 1 : body.right + 1;
        const top = this.groundLayer.getTileAtWorldXY(x, body.top + 3);
        const bottom = this.groundLayer.getTileAtWorldXY(x, body.bottom - 3);
        return Boolean(top || bottom);
    }

    // Called by the Game scene once per frame. delta = milliseconds since last frame.
    update(delta) {
        const body = this.body;
        const k = this.keys;
        const dt = delta / 1000; // seconds, because our speeds are "per second"

        // --- 1. Read input -------------------------------------------------
        const left = k.LEFT.isDown || k.A.isDown;
        const right = k.RIGHT.isDown || k.D.isDown;
        const inputX = (right ? 1 : 0) - (left ? 1 : 0); // -1, 0 or 1

        const jumpKeys = [k.UP, k.W, k.SPACE, k.Z];
        const jumpPressed = jumpKeys.some(key => Phaser.Input.Keyboard.JustDown(key));
        const jumpHeld = jumpKeys.some(key => key.isDown);

        const onGround = body.blocked.down;
        let wallSide = 0;
        if (!onGround) {
            if (this.touchingWall(-1)) wallSide = -1;
            else if (this.touchingWall(1)) wallSide = 1;
        }

        // --- 2. Timers -----------------------------------------------------
        // Coyote time: stays full while on the ground, starts running out after leaving it.
        this.coyoteTimer = onGround ? SETTINGS.coyoteTime : this.coyoteTimer - delta;
        // Jump buffer: remembers a jump press for a short moment.
        this.jumpBufferTimer = jumpPressed ? SETTINGS.jumpBufferTime : this.jumpBufferTimer - delta;
        this.wallJumpLockTimer -= delta;

        // --- 3. Run left/right with acceleration ---------------------------
        if (this.wallJumpLockTimer <= 0) {
            let accel;
            if (!onGround) accel = SETTINGS.airAccel;
            else if (inputX !== 0) accel = SETTINGS.groundAccel;
            else accel = SETTINGS.groundDecel;

            const targetSpeed = inputX * SETTINGS.runSpeed;
            body.setVelocityX(approach(body.velocity.x, targetSpeed, accel * dt));
        }

        // --- 4. Jumping ----------------------------------------------------
        if (this.jumpBufferTimer > 0) {
            if (this.coyoteTimer > 0) {
                // Normal jump (from the ground, or just after leaving it)
                body.setVelocityY(-SETTINGS.jumpSpeed);
                this.jumpBufferTimer = 0;
                this.coyoteTimer = 0;
                this.emit('jump');
            } else if (wallSide !== 0) {
                // Wall jump: push away from the wall and up
                body.setVelocityX(-wallSide * SETTINGS.wallJumpSpeedX);
                body.setVelocityY(-SETTINGS.wallJumpSpeedY);
                this.wallJumpLockTimer = SETTINGS.wallJumpLockTime;
                this.jumpBufferTimer = 0;
                this.emit('jump');
            }
        }

        // Variable jump height: letting go of jump while rising cuts the jump short.
        if (this.wasJumpHeld && !jumpHeld && body.velocity.y < 0) {
            body.setVelocityY(body.velocity.y * SETTINGS.jumpCutMultiplier);
        }

        // --- 5. Wall slide -------------------------------------------------
        // Holding toward a wall while falling slows the fall.
        const wallSliding = wallSide !== 0 && inputX === wallSide && body.velocity.y > 0;
        if (wallSliding) {
            body.setVelocityY(Math.min(body.velocity.y, SETTINGS.wallSlideSpeed));
        }

        // --- 6. Events and animation ---------------------------------------
        if (onGround && !this.wasOnGround) this.emit('land');
        this.wasOnGround = onGround;
        this.wasJumpHeld = jumpHeld;

        this.updateAnimation(onGround, inputX, wallSliding, wallSide);
    }

    updateAnimation(onGround, inputX, wallSliding, wallSide) {
        // The frog image faces right; flipX mirrors it to face left.
        if (inputX !== 0) this.setFlipX(inputX < 0);

        let anim;
        if (wallSliding) {
            anim = 'wall-slide';
            this.setFlipX(wallSide < 0); // the picture has the wall on the right; mirror it for left walls
        } else if (!onGround) {
            anim = this.body.velocity.y < 0 ? 'jump' : 'fall';
        } else if (Math.abs(this.body.velocity.x) > 10) {
            anim = 'run';
        } else {
            anim = 'idle';
        }
        this.anims.play(anim, true); // true = don't restart if it's already playing
    }
}
