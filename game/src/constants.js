export const SHEET = {
  // Logical meters on a classic horizontal curling sheet (left hack -> right house)
  length: 40.0,
  width: 6.2,
  hackX: 2.0,
  nearHogX: 9.0,
  farHogX: 25.0,
  teeX: 33.5,
  backX: 35.8,
  centerY: 3.1,
  houseRadii: [
    { r: 1.83, fill: '#1d4ed8', label: '12ft' },
    { r: 1.22, fill: '#f1f5f9', label: '8ft' },
    { r: 0.61, fill: '#dc2626', label: '4ft' },
    { r: 0.17, fill: '#f8fafc', label: 'Button' },
  ],
};

export const STONE = {
  radius: 0.155,
  mass: 19.96,
  restitution: 0.88,
  stopSpeed: 0.025,
};

export const PHYSICS = {
  dt: 1 / 120,
  baseDecel: 0.24,
  lowSpeedDecelBoost: 0.20,
  sweepDecelFactor: 0.72,
  curlAccel: 0.195,
  sweepCurlFactor: 0.42,
  spinDecay: 0.22,
};

export const MATCH = {
  ends: 4,
  stonesPerTeam: 6,
};

export const TEAMS = {
  red: {
    id: 'red',
    name: 'CRIMSON',
    primary: '#e53946',
    dark: '#991b1b',
    light: '#fda4af',
    handle: '#dc2626',
  },
  yellow: {
    id: 'yellow',
    name: 'GLACIER',
    primary: '#f4b41a',
    dark: '#a16207',
    light: '#fde68a',
    handle: '#eab308',
  },
};

export const SHOT_PRESETS = [
  { maxWeight: 32, label: 'Light Guard' },
  { maxWeight: 48, label: 'High Guard' },
  { maxWeight: 68, label: 'Draw' },
  { maxWeight: 82, label: 'Hit' },
  { maxWeight: 100, label: 'Peel / Takeout' },
];
