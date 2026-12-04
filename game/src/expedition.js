// The expedition: one run of Deepfield Survey, and all of its rules. It owns
// the tanks and the cargo, the scanner and the survey channel, the discovery
// log, the hazards, and the road from sector to sector. The renderer only
// reads it; main.js feeds it input and plays the sounds its events ask for.

import { RUN, SCAN, SHIP, SURVEY, SYSTEM } from './config.js';
import { generateSystem, siteDistance, siteRange, stepWorld } from './world.js';
import { Ship } from './ship.js';

export const SCREEN = {
  TITLE: 'title',
  PLAY: 'play',
  PAUSE: 'pause',
  OVER: 'over',
  COMPLETE: 'complete',
};

export class Expedition {
  constructor(seedBase) {
    this.seedBase = seedBase;
    this.screen = SCREEN.TITLE;
    this.events = [];
    this.best = 0;
    this.resetRun();
    // The title screen drifts over the first system, so build it now.
    this.startSector(1, true);
  }

  resetRun() {
    this.sector = 1;
    this.fuel = RUN.startFuel;
    this.hull = RUN.startHull;
    this.minerals = 0;
    this.data = 0;
    this.score = 0;
    this.clock = 0;
    this.totalArtifacts = 0;
    this.sitesWorked = 0;
    this.overReason = '';
  }

  startSector(sector, quiet = false) {
    this.sector = sector;
    this.system = generateSystem(this.seedBase + sector * 7919, sector);
    this.artifacts = 0;
    // The gate can only ask for relics the system actually holds.
    const planned = RUN.artifactsPerSector[Math.min(sector - 1, RUN.artifactsPerSector.length - 1)];
    this.artifactsNeeded = Math.max(1, Math.min(planned, this.system.artifactSources ?? planned));
    // Arrive at the system's edge, opposite the gate, drifting inward.
    const gate = this.system.gate;
    const entryAngle = gate.angle + Math.PI;
    const ex = Math.cos(entryAngle) * (SYSTEM.radius - 260);
    const ey = Math.sin(entryAngle) * (SYSTEM.radius - 260);
    this.ship = new Ship(ex, ey, Math.atan2(-ey, -ex));
    this.ship.vx = Math.cos(this.ship.angle) * 40;
    this.ship.vy = Math.sin(this.ship.angle) * 40;
    this.scan = { active: false, t: 0, cooldown: 0, pinged: new Set() };
    this.channel = null;
    this.adrift = 0;
    this.jumpFlash = 0;
    this.announce = quiet ? null : { text: `SECTOR ${sector} — THE ${this.system.star.name.toUpperCase()} SYSTEM`, t: 3.2 };
    this.particles = [];
    this.log = [];
    this.addLog(`Entered the ${this.system.star.name} system. ${this.system.sites.length} sites on the board.`, 'info');
    this.addLog(`Recover ${this.artifactsNeeded} artifacts to open the jump gate.`, 'info');
  }

  /** Begin a fresh run from the title or the end screens. */
  newRun() {
    this.resetRun();
    this.startSector(1);
    this.screen = SCREEN.PLAY;
  }

  addLog(text, kind = 'info') {
    this.log.push({ t: this.clock, text, kind });
    if (this.log.length > 42) this.log.shift();
  }

  /** How the scanner describes a site's yields before you commit to the trip. */
  yieldSummary(site) {
    const y = site.yields;
    const parts = [];
    if (y.fuel > 0) parts.push(`fuel ≈${y.fuel}`);
    if (y.minerals > 0) parts.push(`ore ≈${y.minerals}`);
    if (y.data > 0) parts.push(`data ×${y.data}`);
    if (y.artifact) parts.push('a relic signature');
    return parts.length > 0 ? parts.join(', ') : 'nothing of value';
  }

  siteName(site) {
    return site.planet !== null ? `${site.label} on ${site.planet.name}` : site.label;
  }

  /** The site the ship could work right now, if any, and why not if none. */
  workableSite() {
    let best = null;
    let bestDist = Infinity;
    for (const site of this.system.sites) {
      if (site.done) continue;
      const d = siteDistance(site, this.ship.x, this.ship.y);
      if (d < bestDist) {
        bestDist = d;
        best = site;
      }
    }
    if (best === null) return null;
    return {
      site: best,
      dist: bestDist,
      inRange: bestDist <= siteRange(best),
      slowEnough: this.ship.speed() <= SURVEY.maxSpeed,
    };
  }

  tryScan() {
    if (this.scan.cooldown > 0 || this.scan.active) return;
    if (this.fuel < SCAN.fuelCost) {
      this.events.push('alarm');
      this.addLog('Scanner needs fuel the tanks do not have.', 'warn');
      return;
    }
    this.fuel -= SCAN.fuelCost;
    this.scan.active = true;
    this.scan.t = 0;
    this.scan.pinged = new Set();
    this.events.push('scanPing');
  }

  /** One fixed step of the run. `control` comes from main.js / the autopilot. */
  step(dt, control) {
    if (this.screen !== SCREEN.PLAY) return;
    this.clock += dt;
    stepWorld(this.system, dt);

    const burned = this.ship.step(dt, control, this.fuel);
    this.fuel -= burned;

    this.collide(dt);
    this.updateScan(dt);
    this.updateSurvey(dt, control);
    this.updateGate(dt);
    this.updateHazards(dt);
    this.updateParticles(dt);
    if (this.scan.cooldown > 0) this.scan.cooldown -= dt;
    if (this.jumpFlash > 0) this.jumpFlash -= dt * 1.4;
    if (this.announce !== null) {
      this.announce.t -= dt;
      if (this.announce.t <= 0) this.announce = null;
    }
  }

  collide(dt) {
    const ship = this.ship;
    // Planets and the star are round and solid.
    for (const planet of this.system.planets) {
      const impact = ship.bounce(planet.x, planet.y, planet.radius);
      if (impact > 0) this.strike(impact, planet.name);
    }
    const starImpact = ship.bounce(this.system.star.x, this.system.star.y, this.system.star.radius);
    if (starImpact > 0) this.strike(starImpact, 'the star');
    // Asteroids: small, hard, and everywhere.
    for (const cluster of this.system.clusters) {
      for (const rock of cluster.rocks) {
        const rx = cluster.cx + rock.dx;
        const ry = cluster.cy + rock.dy;
        if (Math.abs(rx - ship.x) > 60 || Math.abs(ry - ship.y) > 60) continue;
        const impact = ship.bounce(rx, ry, rock.r);
        if (impact > 0) this.strike(impact, 'an asteroid');
      }
    }
    // The system's edge turns the ship back, gently.
    const fromStar = Math.hypot(ship.x, ship.y);
    if (fromStar > SYSTEM.radius + 160) {
      const nx = ship.x / fromStar;
      const ny = ship.y / fromStar;
      ship.x = nx * (SYSTEM.radius + 160);
      ship.y = ny * (SYSTEM.radius + 160);
      const vn = ship.vx * nx + ship.vy * ny;
      if (vn > 0) {
        ship.vx -= 1.4 * vn * nx;
        ship.vy -= 1.4 * vn * ny;
      }
    }
    void dt;
  }

  strike(impactSpeed, what) {
    if (impactSpeed <= SHIP.softHitSpeed || this.ship.invulnerable > 0) return;
    const damage = Math.min(22, Math.round((impactSpeed - SHIP.softHitSpeed) / 14));
    if (damage <= 0) return;
    this.hull -= damage;
    this.ship.invulnerable = SHIP.hitInvulnerable;
    this.events.push('thud');
    this.addLog(`Struck ${what} at ${Math.round(impactSpeed)} u/s — hull -${damage}.`, 'warn');
    this.burst(this.ship.x, this.ship.y, 10, '#ffb454');
    if (this.hull <= 0) this.gameOver('The hull gave out. The survey ends in wreckage.');
  }

  updateScan(dt) {
    if (!this.scan.active) return;
    this.scan.t += dt;
    const radius = (this.scan.t / SCAN.duration) * SCAN.radius;
    for (const site of this.system.sites) {
      if (site.scanned || site.done || this.scan.pinged.has(site.id)) continue;
      if (siteDistance(site, this.ship.x, this.ship.y) <= radius) {
        site.scanned = true;
        this.scan.pinged.add(site.id);
        this.events.push('scanEcho');
        this.addLog(`Scan: ${this.siteName(site)} — ${this.yieldSummary(site)}.`, 'scan');
        this.burst(site.x, site.y, 6, '#6bcbff');
      }
    }
    if (this.scan.t >= SCAN.duration) {
      this.scan.active = false;
      this.scan.cooldown = SCAN.cooldown;
    }
  }

  updateSurvey(dt, control) {
    const work = this.workableSite();
    const canWork = work !== null && work.inRange && work.slowEnough && !work.site.done;
    if (canWork && control.survey) {
      if (this.channel === null || this.channel.site !== work.site) {
        this.channel = { site: work.site, t: 0 };
      }
      this.channel.t += dt;
      if (this.channel.t >= SURVEY.channelSeconds) {
        this.finishSite(work.site);
        this.channel = null;
      }
    } else if (this.channel !== null) {
      this.channel.t -= dt * 2;
      if (this.channel.t <= 0) this.channel = null;
    }
    this.currentWork = work;
  }

  finishSite(site) {
    const y = site.yields;
    site.done = true;
    this.sitesWorked += 1;
    let gained = '';
    if (y.fuel > 0) {
      const before = this.fuel;
      this.fuel = Math.min(RUN.maxFuel, this.fuel + y.fuel);
      gained += ` +${Math.round(this.fuel - before)} fuel`;
      this.events.push('scoop');
    }
    if (y.minerals > 0) {
      this.minerals += y.minerals;
      this.score += y.minerals * RUN.scoreMineral;
      gained += ` +${y.minerals} ore`;
    }
    if (y.data > 0) {
      this.data += y.data;
      this.score += y.data * RUN.scoreData;
      gained += ` +${y.data} data`;
    }
    if (site.kind === 'dig' && site.planet !== null && site.planet.type === 'lava') {
      this.hull = Math.max(1, this.hull - 5);
      gained += ' (heat scorched the hull, -5)';
    }
    if (y.artifact) {
      this.artifacts += 1;
      this.totalArtifacts += 1;
      this.score += RUN.scoreArtifact;
      this.events.push('discovery');
      this.addLog(`ARTIFACT ${this.artifacts}/${this.artifactsNeeded} — ${this.siteName(site)}.${gained}`, 'find');
      if (site.flavour) this.addLog(site.flavour, 'find');
      if (this.artifacts === this.artifactsNeeded) {
        this.addLog('The jump gate is open. Fly to the gold ring at the system edge.', 'good');
        this.events.push('gateOpen');
      }
    } else {
      this.events.push('discovery');
      this.addLog(`${this.siteName(site)} worked.${gained}`, 'find');
      if (site.flavour) this.addLog(site.flavour, 'info');
    }
    this.burst(site.x, site.y, 16, y.artifact ? '#e3b6ff' : '#7de2a8');
  }

  updateGate(dt) {
    void dt;
    if (this.artifacts < this.artifactsNeeded) return;
    const gate = this.system.gate;
    const d = Math.hypot(this.ship.x - gate.x, this.ship.y - gate.y);
    if (d > gate.radius + SHIP.radius) return;
    this.score += RUN.scoreSector;
    this.events.push('jump');
    this.jumpFlash = 1;
    if (this.sector >= RUN.sectorsToWin) {
      this.screen = SCREEN.COMPLETE;
      // No flash on the final screen: the reveal should be clean, and the
      // flash only fades while the simulation steps, which it no longer does.
      this.jumpFlash = 0;
      this.addLog('Expedition complete. The chart goes home full.', 'good');
      return;
    }
    // The gate's tender gives the ship a partial refit for the road.
    this.fuel = Math.min(RUN.maxFuel, this.fuel + 22);
    this.hull = Math.min(RUN.maxHull, this.hull + 14);
    this.startSector(this.sector + 1);
  }

  updateHazards(dt) {
    const fromStar = Math.hypot(this.ship.x, this.ship.y);
    this.inRadiation = fromStar < SYSTEM.radiationRadius;
    if (this.inRadiation && this.screen === SCREEN.PLAY) {
      this.hull -= SYSTEM.radiationDamage * dt;
      if (Math.random() < dt * 2) this.burst(this.ship.x, this.ship.y, 2, '#ffd166');
      if (this.hull <= 0) {
        this.gameOver('Radiation took the ship apart, one plate at a time.');
        return;
      }
    }
    if (this.fuel <= 0 && this.ship.speed() < 10 && this.screen === SCREEN.PLAY) {
      this.adrift += dt;
      if (this.adrift > RUN.adriftSeconds) {
        this.gameOver('Out of fuel and out of drift. Rescue logged the ship as salvage.');
      }
    } else {
      this.adrift = Math.max(0, this.adrift - dt * 2);
    }
  }

  gameOver(reason) {
    if (this.screen !== SCREEN.PLAY) return;
    this.screen = SCREEN.OVER;
    this.overReason = reason;
    this.events.push('alarm');
  }

  burst(x, y, count, colour) {
    for (let i = 0; i < count; i += 1) {
      const a = Math.random() * Math.PI * 2;
      const sp = 30 + Math.random() * 130;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp,
        life: 0.5 + Math.random() * 0.7,
        maxLife: 1.2,
        colour,
        size: 1.5 + Math.random() * 2.5,
      });
    }
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  /** The pulse ring the renderer draws, or null when the scanner is idle. */
  scanRing() {
    if (!this.scan.active) return null;
    return {
      x: this.ship.x,
      y: this.ship.y,
      radius: (this.scan.t / SCAN.duration) * SCAN.radius,
    };
  }
}
