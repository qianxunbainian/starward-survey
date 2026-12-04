// The screenshot scenes behind ?shot=cover|title|chart|end&seed=N. Each one
// plays the real rules forward from a fresh expedition, steered by the
// autopilot below — a cautious pilot that scans before it commits, brakes
// before it arrives, and keeps an eye on the tanks — so every frame is a
// frame a real run can produce, and the same seed always stages the same
// scene. The end scene simply lets the pilot fly the whole expedition.

import { SCAN, STEP, SURVEY, SYSTEM } from './config.js';
import { SCREEN } from './expedition.js';
import { siteDistance, siteRange, stepWorld } from './world.js';

const TWO_PI = Math.PI * 2;

function angleDiff(a, b) {
  let d = a - b;
  while (d > Math.PI) d -= TWO_PI;
  while (d < -Math.PI) d += TWO_PI;
  return d;
}

/** One step of autopilot control for the expedition's current goal. */
function pilotControl(exp, skip) {
  const ship = exp.ship;
  const control = { rotate: 0, thrust: false, brake: false, aimAngle: null, scanPressed: false, survey: false, targetId: null };

  const target = chooseTarget(exp, skip);
  if (target === null) return control;
  control.targetId = target.site !== undefined ? target.site.id : 'gate';

  // Lead a moving site: aim where it will be, and match its velocity on
  // arrival, or the ship chases a comet in circles forever.
  let aimPoint = target;
  if (target.site !== undefined && (target.site.vx || target.site.vy)) {
    const d0 = Math.hypot(target.x - ship.x, target.y - ship.y);
    const lead = Math.min(6, d0 / 230);
    aimPoint = { ...target, x: target.x + (target.site.vx ?? 0) * lead, y: target.y + (target.site.vy ?? 0) * lead };
  }

  // Emergency first: inside the star's teeth, everything else waits.
  const fromStarNow = Math.hypot(ship.x, ship.y);
  if (fromStarNow < SYSTEM.radiationRadius + 90) {
    control.aimAngle = Math.atan2(ship.y, ship.x);
    if (Math.abs(angleDiff(control.aimAngle, ship.angle)) < 0.6) control.thrust = true;
    return control;
  }

  // Route around the star when the straight line to the target would cross
  // the radiation ring: aim at a waypoint on a safe circle instead.
  const aim = routeAroundStar(ship, aimPoint);

  const dx = aim.x - ship.x;
  const dy = aim.y - ship.y;
  const dist = Math.hypot(dx, dy) || 1;
  const targetDist = Math.hypot(target.x - ship.x, target.y - ship.y);

  // Cruise speed falls as the target nears; inside an asteroid cluster, crawl.
  let cruise = Math.min(175, 60 + dist * 0.55);
  for (const cluster of exp.system.clusters) {
    if (Math.hypot(cluster.cx - ship.x, cluster.cy - ship.y) < 240) cruise = Math.min(cruise, 130);
  }
  if (target.arrive !== undefined && targetDist < target.arrive + 160) {
    cruise = Math.min(cruise, 52);
  }
  const desiredVx = (dx / dist) * cruise + (target.site !== undefined ? (target.site.vx ?? 0) : 0);
  const desiredVy = (dy / dist) * cruise + (target.site !== undefined ? (target.site.vy ?? 0) : 0);
  const dvx = desiredVx - ship.vx;
  const dvy = desiredVy - ship.vy;
  const dv = Math.hypot(dvx, dvy);

  const aimAngle = dv > 16 ? Math.atan2(dvy, dvx) : Math.atan2(dy, dx);
  control.aimAngle = aimAngle;
  if (Math.abs(angleDiff(aimAngle, ship.angle)) < 0.42 && dv > 26) control.thrust = true;
  if (target.arrive !== undefined && targetDist < target.arrive + 90 && ship.speed() > 58) control.brake = true;

  // Scan when an unscanned site is inside the pulse but not yet known.
  if (!exp.scan.active && exp.scan.cooldown <= 0) {
    for (const site of exp.system.sites) {
      if (!site.scanned && !site.done && siteDistance(site, ship.x, ship.y) < SCAN.radius * 0.92) {
        control.scanPressed = true;
        break;
      }
    }
  }
  // Work the site we came for when it is the one in reach.
  if (target.site !== undefined && !target.site.done) {
    const d = siteDistance(target.site, ship.x, ship.y);
    if (d <= siteRange(target.site) && ship.speed() <= SURVEY.maxSpeed) control.survey = true;
  }
  return control;
}

/**
 * Where to aim: the target itself, unless the straight line to it passes
 * inside the radiation ring — then a waypoint on a safe circle around the
 * star, stepped in the direction the ship is already sweeping.
 */
function routeAroundStar(ship, target) {
  const safeR = SYSTEM.radiationRadius + 190;
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const len2 = dx * dx + dy * dy;
  if (len2 < 1) return target;
  // Closest approach of the segment ship->target to the star at the origin.
  const t = Math.max(0, Math.min(1, -(ship.x * dx + ship.y * dy) / len2));
  const cx = ship.x + dx * t;
  const cy = ship.y + dy * t;
  if (Math.hypot(cx, cy) >= safeR) return target;
  const shipAngle = Math.atan2(ship.y, ship.x);
  const targetAngle = Math.atan2(target.y, target.x);
  // Aim halfway around the star toward the target's bearing: the waypoint
  // converges as the ship moves, instead of fleeing ahead of it.
  const wpAngle = shipAngle + angleDiff(targetAngle, shipAngle) / 2;
  const wp = { x: Math.cos(wpAngle) * (safeR + 210), y: Math.sin(wpAngle) * (safeR + 210) };
  if (Math.hypot(wp.x - ship.x, wp.y - ship.y) < 110) return target;
  return wp;
}

/** What the pilot wants next, in the order a player would want it. */
function chooseTarget(exp, skip) {
  const ship = exp.ship;
  if (exp.artifacts >= exp.artifactsNeeded) {
    return { x: exp.system.gate.x, y: exp.system.gate.y, arrive: 30 };
  }
  // Low tanks change the plan: fuel first, from the nearest source there is.
  if (exp.fuel < 58) {
    const fuelSite = nearest(exp, skip, (s) => s.yields.fuel > 0);
    if (fuelSite !== null) return { x: fuelSite.x, y: fuelSite.y, site: fuelSite, arrive: siteRange(fuelSite) * 0.6 };
  }
  // A scanned relic is worth the trip; otherwise work outward from the ship.
  const relic = nearest(exp, skip, (s) => s.scanned && s.yields.artifact);
  if (relic !== null) return { x: relic.x, y: relic.y, site: relic, arrive: siteRange(relic) * 0.6 };
  const any = nearest(exp, skip, () => true);
  if (any === null) return null;
  return { x: any.x, y: any.y, site: any, arrive: siteRange(any) * 0.6 };
}

function nearest(exp, skip, filter) {
  let best = null;
  let bestDist = Infinity;
  let fallback = null;
  let fallbackDist = Infinity;
  for (const site of exp.system.sites) {
    if (site.done || !filter(site)) continue;
    const d = siteDistance(site, exp.ship.x, exp.ship.y);
    if (skip !== undefined && skip.has(site.id)) {
      if (d < fallbackDist) {
        fallbackDist = d;
        fallback = site;
      }
      continue;
    }
    if (d < bestDist) {
      bestDist = d;
      best = site;
    }
  }
  return best ?? fallback;
}

/**
 * Fly the pilot for up to `seconds` of game time, or until `done` says stop.
 * A target the pilot cannot finish within 100 seconds is skipped for a
 * while, so one stubborn comet cannot eat the whole run.
 */
function fly(exp, seconds, done) {
  const steps = Math.floor(seconds / STEP);
  const skipUntil = new Map();
  let currentId = null;
  let targetAge = 0;
  let lastWorked = exp.sitesWorked;
  for (let i = 0; i < steps; i += 1) {
    const skip = new Set();
    for (const [id, until] of skipUntil) if (until > i) skip.add(id);
    const control = pilotControl(exp, skip);
    if (control.scanPressed) exp.tryScan();
    exp.step(STEP, control);
    if (exp.screen !== SCREEN.PLAY) return;
    if (done !== undefined && done(exp)) return;
    if (exp.sitesWorked !== lastWorked) {
      lastWorked = exp.sitesWorked;
      currentId = null;
      targetAge = 0;
    } else if (control.targetId !== null && control.targetId === currentId) {
      targetAge += 1;
      if (targetAge > Math.floor(100 / STEP) && currentId !== 'gate') {
        skipUntil.set(currentId, i + Math.floor(900 / STEP));
        currentId = null;
        targetAge = 0;
      }
    } else {
      currentId = control.targetId;
      targetAge = 0;
    }
  }
}

/**
 * Set `exp` to the named scene. Returns {chartOpen} for the frame.
 * Scenes: title (the title screen over a drifting system), cover (a rich
 * mid-survey moment), chart (the star chart open mid-run), end (however a
 * full expedition ends — the chart filled, or the ship lost trying).
 */
export function stageShot(name, exp) {
  if (name === 'title') {
    for (let i = 0; i < 4 / STEP; i += 1) {
      stepWorld(exp.system, STEP);
      exp.ship.x += exp.ship.vx * STEP;
      exp.ship.y += exp.ship.vy * STEP;
    }
    exp.screen = SCREEN.TITLE;
    return { chartOpen: false };
  }

  exp.newRun();
  if (name === 'chart') {
    fly(exp, 200, (e) => e.sitesWorked >= 2);
    return { chartOpen: true };
  }
  if (name === 'end') {
    fly(exp, 2600, (e) => e.screen === SCREEN.COMPLETE);
    return { chartOpen: false };
  }

  // cover: work a few sites, then pose by the ringed giant as the pulse opens.
  fly(exp, 260, (e) => e.sitesWorked >= 3 && e.artifacts >= 1);
  const giant = exp.system.planets.find((p) => p.type === 'ringed') ?? exp.system.planets.find((p) => p.type === 'giant');
  if (giant !== undefined) {
    const a = giant.shadeAngle + 2.2;
    exp.ship.x = giant.x + Math.cos(a) * (giant.radius + 150);
    exp.ship.y = giant.y + Math.sin(a) * (giant.radius + 150);
    exp.ship.vx = Math.cos(a + Math.PI / 2) * 26;
    exp.ship.vy = Math.sin(a + Math.PI / 2) * 26;
    exp.ship.angle = Math.atan2(giant.y - exp.ship.y, giant.x - exp.ship.x);
    exp.scan.active = false;
    exp.scan.cooldown = 0;
    exp.tryScan();
    for (let i = 0; i < 0.8 / STEP; i += 1) exp.step(STEP, { rotate: 0, thrust: false, brake: false, aimAngle: null, survey: false });
  }
  return { chartOpen: false };
}
