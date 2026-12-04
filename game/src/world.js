// Sector generation: one star system per sector, raised from a seed. A
// system holds a star, orbiting planets (each with one site worth working),
// free-floating sites (a derelict, a comet, an anomaly), asteroid clusters
// and the jump gate. Generation guarantees the things a run needs to be
// winnable: a fuel scoop, a second fuel source, and more artifact sources
// than the gate asks for.

import { RUN, SYSTEM } from './config.js';
import { ANOMALY_LINES, DEPOSIT_NAMES, DERELICT_LINES, LIFE_LINES, RUIN_LINES, planetName, starName } from './flavour.js';
import { makeRng } from './rng.js';

export const PLANET_TYPES = {
  barren: { label: 'Barren world', colours: ['#9a8d7a', '#6f6353'], site: 'dig' },
  desert: { label: 'Desert world', colours: ['#d9a45b', '#a5713a'], site: 'ruins' },
  lava: { label: 'Lava world', colours: ['#4a2320', '#c33d21'], site: 'dig' },
  ice: { label: 'Ice world', colours: ['#cfe8f5', '#7fb2d9'], site: 'ice' },
  ocean: { label: 'Ocean world', colours: ['#3f7fd1', '#1d4e89'], site: 'reef' },
  giant: { label: 'Gas giant', colours: ['#d9b380', '#9c7248'], site: 'scoop' },
  ringed: { label: 'Ringed giant', colours: ['#b8c7e8', '#7186b8'], site: 'scoop' },
};

export const SITE_INFO = {
  dig: { label: 'Ore field', verb: 'Mine' },
  ruins: { label: 'Ruins', verb: 'Excavate' },
  ice: { label: 'Ice field', verb: 'Crack ice' },
  reef: { label: 'Glass reefs', verb: 'Sample' },
  scoop: { label: 'Helium scoop', verb: 'Scoop fuel' },
  derelict: { label: 'Derelict', verb: 'Board' },
  anomaly: { label: 'Anomaly', verb: 'Approach' },
  comet: { label: 'Comet', verb: 'Ride the tail' },
};

/** Build the system for `sector` (1-based) from `seed`. */
export function generateSystem(seed, sector) {
  const rng = makeRng(seed);
  const system = {
    seed,
    sector,
    star: { name: starName(rng), x: 0, y: 0, radius: SYSTEM.starRadius, pulse: rng.range(0, 6) },
    planets: [],
    sites: [],
    clusters: [],
    gate: null,
    stars: [],
    nebulae: [],
    time: 0,
  };

  buildPlanets(system, rng, sector);
  buildFreeSites(system, rng, sector);
  buildAsteroids(system, rng, sector);
  placeGate(system, rng);
  buildBackdrop(system, rng);
  assignArtifacts(system, rng, sector);
  return system;
}

function buildPlanets(system, rng, sector) {
  const count = 5 + Math.min(2, sector - 1) + rng.int(0, 1);
  // The deck always holds a scoop world and an ice world; the rest is drawn.
  const deck = ['giant', 'ice'];
  const fill = ['barren', 'desert', 'lava', 'ocean', 'ringed', 'barren', 'desert'];
  while (deck.length < count) deck.push(fill[rng.int(0, fill.length - 1)]);
  // Relics hide in ruins, the derelict and the anomaly: a sector whose relic
  // sites number fewer than its gate demands could never be finished, so
  // the deck always holds at least two desert (ruins) worlds.
  let ruinsCount = deck.filter((t) => t === 'desert').length;
  for (let i = 2; i < deck.length && ruinsCount < 2; i += 1) {
    if (deck[i] !== 'desert') {
      deck[i] = 'desert';
      ruinsCount += 1;
    }
  }
  // Shuffle the deck so the guaranteed worlds land on random orbits.
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = rng.int(0, i);
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }

  // Lay out the orbits, then compress the spacing if the outermost world
  // would drift beyond the system boundary (the innermost never moves).
  const orbits = [];
  let orbitCursor = 520;
  for (let i = 0; i < count; i += 1) {
    orbitCursor += rng.range(210, 330);
    orbits.push(orbitCursor);
  }
  const maxOrbit = orbits[orbits.length - 1];
  if (maxOrbit > 2260) {
    const k = (2260 - orbits[0]) / (maxOrbit - orbits[0]);
    for (let i = 1; i < orbits.length; i += 1) orbits[i] = orbits[0] + (orbits[i] - orbits[0]) * k;
  }

  for (let i = 0; i < count; i += 1) {
    const orbit = orbits[i];
    const type = deck[i];
    const spec = PLANET_TYPES[type];
    const planet = {
      id: `p${i}`,
      name: planetName(rng, i),
      type,
      label: spec.label,
      orbitRadius: orbit,
      orbitAngle: rng.angle(),
      orbitSpeed: rng.range(0.004, 0.011) * (rng.chance(0.85) ? 1 : -1),
      radius: type === 'giant' || type === 'ringed' ? rng.range(52, 68) : rng.range(26, 44),
      colourA: spec.colours[0],
      colourB: spec.colours[1],
      shadeAngle: rng.angle(),
      x: 0,
      y: 0,
    };
    system.planets.push(planet);
    system.sites.push(makeSite(rng, spec.site, planet));
  }
}

function makeSite(rng, kind, planet) {
  const site = {
    id: `s-${kind}-${planet ? planet.id : 'free'}-${rng.int(100, 999)}`,
    kind,
    label: SITE_INFO[kind].label,
    verb: SITE_INFO[kind].verb,
    planet,
    x: 0,
    y: 0,
    yields: yieldsFor(rng, kind),
    flavour: flavourFor(rng, kind),
    scanned: false,
    done: false,
  };
  return site;
}

function yieldsFor(rng, kind) {
  switch (kind) {
    case 'dig': return { fuel: 0, minerals: rng.int(10, 22), data: 0, artifact: false };
    case 'ruins': return { fuel: 0, minerals: rng.int(3, 8), data: rng.int(0, 1), artifact: false };
    case 'ice': return { fuel: rng.int(18, 30), minerals: rng.int(0, 6), data: 0, artifact: false };
    case 'reef': return { fuel: 0, minerals: rng.int(4, 10), data: rng.int(1, 2), artifact: false };
    case 'scoop': return { fuel: rng.int(30, 45), minerals: rng.int(0, 5), data: 0, artifact: false };
    case 'derelict': return { fuel: rng.int(0, 8), minerals: rng.int(2, 6), data: 2, artifact: false };
    case 'anomaly': return { fuel: 0, minerals: 0, data: 1, artifact: true };
    case 'comet': return { fuel: rng.int(14, 24), minerals: rng.int(0, 4), data: 0, artifact: false };
    default: return { fuel: 0, minerals: 0, data: 0, artifact: false };
  }
}

function flavourFor(rng, kind) {
  switch (kind) {
    case 'ruins': return rng.pick(RUIN_LINES);
    case 'anomaly': return rng.pick(ANOMALY_LINES);
    case 'derelict': return rng.pick(DERELICT_LINES);
    case 'reef': return rng.pick(LIFE_LINES);
    case 'dig': return `Survey flags ${rng.pick(DEPOSIT_NAMES)}`;
    default: return '';
  }
}

function buildFreeSites(system, rng, sector) {
  const derelictAngle = rng.angle();
  const derelictDist = rng.range(900, 1900);
  const derelict = makeSite(rng, 'derelict', null);
  derelict.baseX = Math.cos(derelictAngle) * derelictDist;
  derelict.baseY = Math.sin(derelictAngle) * derelictDist;
  derelict.drift = rng.range(2, 5);
  derelict.driftAngle = rng.angle();
  derelict.driftPhase = rng.range(0, 6.28);
  system.sites.push(derelict);

  const anomalyAngle = rng.angle();
  const anomalyDist = rng.range(1500, 2250);
  const anomaly = makeSite(rng, 'anomaly', null);
  anomaly.baseX = Math.cos(anomalyAngle) * anomalyDist;
  anomaly.baseY = Math.sin(anomalyAngle) * anomalyDist;
  anomaly.drift = 0;
  anomaly.driftAngle = 0;
  system.sites.push(anomaly);

  const comet = makeSite(rng, 'comet', null);
  comet.orbitA = rng.range(1500, 2050);
  comet.orbitB = comet.orbitA * rng.range(0.42, 0.6);
  comet.orbitTilt = rng.angle();
  comet.orbitSpeed = rng.range(0.014, 0.02);
  comet.orbitPhase = rng.angle();
  system.sites.push(comet);

  if (sector >= 3) {
    const second = makeSite(rng, 'anomaly', null);
    const a = rng.angle();
    const d = rng.range(1100, 2000);
    second.baseX = Math.cos(a) * d;
    second.baseY = Math.sin(a) * d;
    second.drift = 0;
    second.driftAngle = 0;
    system.sites.push(second);
  }
}

function buildAsteroids(system, rng, sector) {
  const clusters = 4 + sector + rng.int(0, 2);
  for (let i = 0; i < clusters; i += 1) {
    const angle = rng.angle();
    const dist = rng.range(650, 2300);
    const cx = Math.cos(angle) * dist;
    const cy = Math.sin(angle) * dist;
    const rocks = [];
    const rockCount = rng.int(6, 12);
    for (let j = 0; j < rockCount; j += 1) {
      const verts = [];
      const points = rng.int(7, 10);
      for (let k = 0; k < points; k += 1) verts.push(rng.range(0.72, 1.18));
      rocks.push({
        dx: rng.range(-95, 95),
        dy: rng.range(-95, 95),
        r: rng.range(9, 26),
        verts,
        rot: rng.angle(),
        rotSpeed: rng.range(-0.25, 0.25),
      });
    }
    system.clusters.push({ cx, cy, rocks });
  }
}

function placeGate(system, rng) {
  const angle = rng.angle();
  system.gate = {
    angle,
    x: Math.cos(angle) * SYSTEM.gateOrbit,
    y: Math.sin(angle) * SYSTEM.gateOrbit,
    radius: 46,
    spin: 0,
  };
}

function buildBackdrop(system, rng) {
  for (let i = 0; i < 420; i += 1) {
    const angle = rng.angle();
    const dist = Math.sqrt(rng.next()) * (SYSTEM.radius + 500);
    system.stars.push({
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      layer: rng.int(1, 3),
      size: rng.range(0.7, 2.1),
      tw: rng.range(0, 6.28),
    });
  }
  const nebulaColours = ['#16264d', '#3a1d4d', '#0d3b3e', '#232a52'];
  for (let i = 0; i < 7; i += 1) {
    const angle = rng.angle();
    const dist = rng.range(300, 2300);
    system.nebulae.push({
      x: Math.cos(angle) * dist,
      y: Math.sin(angle) * dist,
      r: rng.range(420, 900),
      colour: nebulaColours[i % nebulaColours.length],
    });
  }
}

/** Mark enough sites as artifact-bearing: the gate's ask, plus one spare. */
function assignArtifacts(system, rng, sector) {
  const needed = RUN.artifactsPerSector[Math.min(sector - 1, RUN.artifactsPerSector.length - 1)];
  const candidates = system.sites.filter((s) => s.kind === 'anomaly' || s.kind === 'ruins' || s.kind === 'derelict');
  // Anomalies always bear one already (see yieldsFor); count them first.
  let bearing = candidates.filter((s) => s.yields.artifact).length;
  const rest = candidates.filter((s) => !s.yields.artifact);
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = rng.int(0, i);
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  for (const site of rest) {
    if (bearing >= needed + 1) break;
    site.yields.artifact = true;
    bearing += 1;
  }
  system.artifactSources = bearing;
}

/** Advance orbits and drifts; recompute every body's position. */
export function stepWorld(system, dt) {
  system.time += dt;
  for (const planet of system.planets) {
    planet.orbitAngle += planet.orbitSpeed * dt;
    planet.x = Math.cos(planet.orbitAngle) * planet.orbitRadius;
    planet.y = Math.sin(planet.orbitAngle) * planet.orbitRadius;
    planet.vx = -Math.sin(planet.orbitAngle) * planet.orbitRadius * planet.orbitSpeed;
    planet.vy = Math.cos(planet.orbitAngle) * planet.orbitRadius * planet.orbitSpeed;
  }
  for (const site of system.sites) {
    if (site.planet !== null) {
      site.x = site.planet.x;
      site.y = site.planet.y;
      site.vx = site.planet.vx;
      site.vy = site.planet.vy;
    } else if (site.kind === 'comet') {
      const t = system.time * site.orbitSpeed + site.orbitPhase;
      const ex = Math.cos(t) * site.orbitA;
      const ey = Math.sin(t) * site.orbitB;
      const cos = Math.cos(site.orbitTilt);
      const sin = Math.sin(site.orbitTilt);
      site.x = ex * cos - ey * sin;
      site.y = ex * sin + ey * cos;
      const dex = -Math.sin(t) * site.orbitA * site.orbitSpeed;
      const dey = Math.cos(t) * site.orbitB * site.orbitSpeed;
      site.vx = dex * cos - dey * sin;
      site.vy = dex * sin + dey * cos;
      site.heading = Math.atan2(site.vy, site.vx);
    } else {
      // Free sites hold their station, swaying a little on the solar wind:
      // the sway is bounded, so a site can never wander off its patch.
      const sway = Math.sin(system.time * 0.011 + (site.driftPhase ?? 0)) * (site.drift ?? 0) * 14;
      site.x = site.baseX + Math.cos(site.driftAngle ?? 0) * sway;
      site.y = site.baseY + Math.sin(site.driftAngle ?? 0) * sway;
      site.vx = 0;
      site.vy = 0;
    }
  }
  system.gate.spin += dt * 0.7;
  for (const cluster of system.clusters) {
    for (const rock of cluster.rocks) rock.rot += rock.rotSpeed * dt;
  }
}

/** Distance from a point to a site. */
export function siteDistance(site, x, y) {
  return Math.hypot(site.x - x, site.y - y);
}

/** The radius a ship must be inside to work a site. */
export function siteRange(site) {
  const base = site.planet !== null ? site.planet.radius : 30;
  return base + 78;
}
