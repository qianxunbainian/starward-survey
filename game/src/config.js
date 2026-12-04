// Deepfield Survey — every tuning number and colour in one place.
// The world is measured in "units"; the camera shows roughly 1700 x 1060 of
// them at once. No rule reads the window size, so the game plays the same at
// any resolution.

/** The simulation's fixed step, in seconds: 60 updates a second. */
export const STEP = 1 / 60;

/** The star system: a disc of space around the star at the origin. */
export const SYSTEM = {
  radius: 2500,
  starRadius: 92,
  /** Inside this distance from the star's centre, radiation eats the hull. */
  radiationRadius: 430,
  radiationDamage: 7,
  gateOrbit: 2330,
};

/** The survey ship: a Newtonian drifter. Thrust pushes, nothing slows it but its own retro burn. */
export const SHIP = {
  radius: 11,
  thrustAccel: 300,
  brakeAccel: 380,
  rotateSpeed: 3.6,
  /** Fuel burned per second of burn. */
  thrustFuel: 1.6,
  brakeFuel: 1.0,
  /** Bumping an asteroid at or below this speed is free; faster costs hull. */
  softHitSpeed: 55,
  hitInvulnerable: 0.9,
};

/** The scanner: a pulse that reveals what a site holds before you spend the trip. */
export const SCAN = {
  radius: 640,
  duration: 1.5,
  cooldown: 2.2,
  fuelCost: 2,
};

/** Working a site: you must be close, slow and patient while the channel runs. */
export const SURVEY = {
  rangePad: 78,
  maxSpeed: 70,
  channelSeconds: 1.4,
};

/** What an expedition starts with, and the shape of a run. */
export const RUN = {
  startFuel: 100,
  maxFuel: 100,
  startHull: 100,
  maxHull: 100,
  /** Seconds adrift on empty tanks before rescue writes the ship off. */
  adriftSeconds: 18,
  sectorsToWin: 3,
  /** Artifacts that open the jump gate, per sector (index 0 is sector 1). */
  artifactsPerSector: [2, 3, 3],
  scoreMineral: 10,
  scoreData: 30,
  scoreArtifact: 150,
  scoreSector: 250,
};

export const PALETTE = {
  space: '#05070f',
  nebulaA: '#16264d',
  nebulaB: '#3a1d4d',
  nebulaC: '#0d3b3e',
  star: '#ffd98a',
  starCore: '#fff3cf',
  hull: '#e8ecf4',
  shipBody: '#dfe7f5',
  shipAccent: '#ffb454',
  flame: '#ffcf7d',
  flameHot: '#ff8a3d',
  panel: 'rgba(10, 16, 30, 0.78)',
  panelEdge: 'rgba(126, 166, 255, 0.35)',
  text: '#e8eefc',
  muted: '#8fa3c8',
  good: '#7de2a8',
  warn: '#ffd166',
  bad: '#ff7d6b',
  fuel: '#6bcBff',
  artifact: '#e3b6ff',
  data: '#7de2a8',
  mineral: '#ffd98a',
};

export const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
export const FONT_MONO = '"Cascadia Mono", "JetBrains Mono", ui-monospace, monospace';

/** Where the best expedition is kept between visits (this browser only). */
export const BEST_KEY = 'deepfield-survey.best';
