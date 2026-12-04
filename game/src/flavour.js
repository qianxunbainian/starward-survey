// Names and log flavour, all invented for this game. Planet names are built
// from syllables so no two sectors repeat, and every kind of discovery has
// several log lines so the expedition log reads like a survey, not a loop of
// one sentence.

const STAR_NAMES = [
  'Aveline', 'Ostara', 'Vey', 'Caldera Minor', 'Ithil', 'Sorrel', 'Ananke',
  'Tessell', 'Ondine', 'Rurik', 'Halcyon', 'Mireille',
];

const NAME_HEAD = [
  'Va', 'Ke', 'Oss', 'Tha', 'Mir', 'Zel', 'An', 'Ru', 'Sel', 'Vor',
  'Ka', 'El', 'Tor', 'Ny', 'Ash', 'Bel', 'Cor', 'Dra', 'Fen', 'Gal',
];
const NAME_TAIL = [
  'el', 'ara', 'is', 'on', 'ur', 'eth', 'ia', 'os', 'ane', 'il',
  'mar', 'ven', 'tis', 'ok', 'une', 'ath',
];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];

/** A star name for a sector. */
export function starName(rng) {
  return rng.pick(STAR_NAMES);
}

/** A planet name: a coined root plus a roman numeral, survey-catalogue style. */
export function planetName(rng, index) {
  const root = rng.pick(NAME_HEAD) + rng.pick(NAME_TAIL);
  return `${root} ${ROMAN[index % ROMAN.length]}`;
}

export const RUIN_LINES = [
  'Basalt gates under the dust, laid out too straight for geology',
  'A drowned observatory; its lenses still track the star',
  'Survey markers of an older expedition, none of them ours',
  'Carved star-charts, accurate to a sky ten thousand years gone',
  'A vault of seed crystals, labelled in a hand no one can read',
];

export const ANOMALY_LINES = [
  'The signal repeats our own call-sign back at us, delayed by a day',
  'A pocket of vacuum where sound — and only sound — pools',
  'Light from the star arrives here twice, a second apart',
  'A cold sphere, perfectly smooth, that no instrument can weigh',
];

export const DERELICT_LINES = [
  'Freighter "Pale Ledger", crew gone, galley still set for dinner',
  'An old beacon tender, its log intact to the last ordinary day',
  'Colony barge, holds full of tools for a world it never reached',
];

export const LIFE_LINES = [
  'Glass reefs in the shallows, chiming faintly in the current',
  'A forest of black corals that close when the ship passes over',
  'Microbial mats that spell the shoreline in slow colour',
];

export const DEPOSIT_NAMES = [
  'a vein of platinum-group ores',
  'dense helium-3 regolith',
  'a field of superconducting crystals',
  'rich cobalt nodules',
  'a seam of optical-grade quartz',
];
