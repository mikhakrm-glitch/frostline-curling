// Alderwick Curling Hall — Sheet geometry, granite stone specs, ice physics constants & club palette.

export const CLUB = {
  name: 'ALDERWICK CURLING HALL',
  sheetLabel: 'SHEET 3',
  iceSpeedSec: 14.8,
  pebbleTempC: -4.2,
};

export const SHEET = {
  length: 34.0,
  width: 6.4,
  hackX: 1.8,
  nearHogX: 7.4,
  farHogX: 21.8,
  teeX: 28.4,
  backX: 30.8,
  centerY: 3.2,
  houseRadii: [
    { r: 1.95, fill: '#1e4fa8', stroke: '#163c82', label: '12-Foot' },
    { r: 1.30, fill: '#eef5fb', stroke: '#cbdbe9', label: '8-Foot' },
    { r: 0.65, fill: '#c82834', stroke: '#9f1d27', label: '4-Foot' },
    { r: 0.20, fill: '#f8fbff', stroke: '#94a3b8', label: 'Button' },
  ],
};

export const STONE = {
  radius: 0.215,
  mass: 19.96,
  restitution: 0.89,
  stopSpeed: 0.022,
  deliverySpinRate: 3.35,
};

export const PHYSICS = {
  dt: 1 / 120,
  baseDecel: 0.36,
  lowSpeedDecelBoost: 0.22,
  lowSpeedDecayRate: 0.85,
  sweepDecelFactor: 0.82,
  curlAccel: 0.044,
  curlSpeedExponent: 0.45,
  sweepCurlFactor: 0.32,
  spinDecay: 0.14,
  tangentialFriction: 0.14,
  sweepHeatRate: 3.4,
  sweepCoolRate: 2.2,
  sweepMaxStamina: 100,
  sweepDrainRate: 24,
};

export const MATCH = {
  regulationEnds: 4,
  stonesPerTeam: 6,
  freeGuardRockLimit: 5,
};

export const TEAMS = {
  red: {
    id: 'red',
    name: 'CRIMSON',
    short: 'CRM',
    primary: '#d92d3a',
    bright: '#ff5260',
    dark: '#7f1620',
    handle: '#b91c28',
    highlight: '#fda4af',
    glow: 'rgba(217, 45, 58, 0.38)',
  },
  yellow: {
    id: 'yellow',
    name: 'AMBER',
    short: 'AMB',
    primary: '#e5a014',
    bright: '#ffc83d',
    dark: '#855305',
    handle: '#c27e08',
    highlight: '#fde68a',
    glow: 'rgba(229, 160, 20, 0.38)',
  },
};

export const WEIGHT_ZONES = [
  { id: 'guard', label: 'Center Guard', short: 'Guard', targetWeight: 42, maxWeight: 47 },
  { id: 'draw', label: 'Button Draw', short: 'Draw', targetWeight: 59, maxWeight: 65 },
  { id: 'freeze', label: 'Back-4 / Tap', short: 'Tap', targetWeight: 70, maxWeight: 74 },
  { id: 'hit', label: 'Hit & Roll', short: 'Hit', targetWeight: 83, maxWeight: 88 },
  { id: 'peel', label: 'Heavy Peel', short: 'Peel', targetWeight: 96, maxWeight: 100 },
];
