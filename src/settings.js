// Every tuning number lives here, so the "feel" of the game can be changed in one place.
// Speeds are in pixels per second, times in milliseconds. One tile is 16 pixels.

export const SETTINGS = {
    // Screen
    screenWidth: 640,
    screenHeight: 360,
    tileSize: 16,

    // World
    gravity: 900,            // how fast things fall faster
    maxFallSpeed: 400,       // falling never gets faster than this

    // Running
    runSpeed: 140,           // top running speed
    groundAccel: 1400,       // how quickly we reach top speed on the ground
    groundDecel: 1800,       // how quickly we stop on the ground when no key is held
    airAccel: 900,           // less control in the air than on the ground

    // Jumping
    jumpSpeed: 330,          // upward speed at the start of a jump
    jumpCutMultiplier: 0.45, // releasing jump early keeps only this part of the upward speed
    coyoteTime: 100,         // you may still jump this long after walking off a ledge
    jumpBufferTime: 120,     // a jump pressed this long before landing still counts

    // Walls
    wallSlideSpeed: 60,      // max falling speed while sliding down a wall
    wallJumpSpeedX: 170,     // a wall jump pushes you away from the wall this fast...
    wallJumpSpeedY: 300,     // ...and up this fast
    wallJumpLockTime: 140,   // after a wall jump, left/right keys are ignored this long

    // Player hitbox (the frog image is 32x32, but the body is smaller than the picture)
    bodyWidth: 18,
    bodyHeight: 24,
    bodyOffsetX: 7,
    bodyOffsetY: 8
};
