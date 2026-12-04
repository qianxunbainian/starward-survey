// The survey ship: position, velocity and heading, and nothing else. It
// drifts — thrust adds velocity, the retro brake bleeds it, and nothing else
// slows the ship at all, which is the whole skill of flying it. Fuel use is
// reported back to the expedition, which owns the tanks.

import { SHIP } from './config.js';

export class Ship {
  constructor(x, y, angle) {
    this.x = x;
    this.y = y;
    this.vx = 0;
    this.vy = 0;
    this.angle = angle;
    this.thrusting = false;
    this.braking = false;
    this.invulnerable = 0;
    /** Exhaust particles the renderer spawns while the drive burns. */
    this.exhaust = 0;
  }

  speed() {
    return Math.hypot(this.vx, this.vy);
  }

  /**
   * Fly one step. `control` is {rotate: -1|0|1, thrust: bool, brake: bool,
   * aimAngle: number|null}; when aimAngle is set the ship turns toward it
   * (mouse steering) instead of using rotate. `fuel` is what the tanks hold;
   * the burn stops at empty. Returns the fuel burned this step.
   */
  step(dt, control, fuel) {
    if (control.aimAngle !== null && control.aimAngle !== undefined) {
      let turn = control.aimAngle - this.angle;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      const maxTurn = SHIP.rotateSpeed * 1.35 * dt;
      this.angle += Math.max(-maxTurn, Math.min(maxTurn, turn));
    } else {
      this.angle += control.rotate * SHIP.rotateSpeed * dt;
    }

    let burned = 0;
    this.thrusting = false;
    this.braking = false;
    if (control.thrust && fuel > 0) {
      const use = Math.min(fuel, SHIP.thrustFuel * dt);
      const power = use / (SHIP.thrustFuel * dt);
      this.vx += Math.cos(this.angle) * SHIP.thrustAccel * power * dt;
      this.vy += Math.sin(this.angle) * SHIP.thrustAccel * power * dt;
      burned += use;
      this.thrusting = true;
      this.exhaust += dt * 60;
    }
    if (control.brake && fuel > 0 && this.speed() > 1) {
      const use = Math.min(fuel, SHIP.brakeFuel * dt);
      const power = use / (SHIP.brakeFuel * dt);
      const decel = Math.min(this.speed(), SHIP.brakeAccel * power * dt);
      const scale = (this.speed() - decel) / this.speed();
      this.vx *= scale;
      this.vy *= scale;
      burned += use;
      this.braking = true;
    }

    this.x += this.vx * dt;
    this.y += this.vy * dt;
    if (this.invulnerable > 0) this.invulnerable -= dt;
    return burned;
  }

  /** Bounce off a round body at (bx, by) with radius br; returns impact speed. */
  bounce(bx, by, br) {
    const dx = this.x - bx;
    const dy = this.y - by;
    const dist = Math.hypot(dx, dy) || 1;
    const nx = dx / dist;
    const ny = dy / dist;
    const push = SHIP.radius + br - dist;
    if (push <= 0) return 0;
    this.x += nx * push;
    this.y += ny * push;
    const vn = this.vx * nx + this.vy * ny;
    if (vn < 0) {
      this.vx -= (1.6 * vn) * nx;
      this.vy -= (1.6 * vn) * ny;
      return -vn;
    }
    return 0;
  }
}
