import type { WeaponDefinition, WeaponId } from '@/game/game-types';

export const WEAPON_ORDER: WeaponId[] = ['colt_1911', 'pump_shotgun', 'sniper_rifle'];

export const WEAPONS: Record<WeaponId, WeaponDefinition> = {
  colt_1911: {
    id: 'colt_1911',
    label: 'Colt 1911',
    shortLabel: '1911',
    firearmClass: 'pistol',
    fireMode: 'semi-auto',
    roundsPerMinute: 360,
    muzzleVelocity: 253,
    cooldownMs: 165,
    damage: 28,
    impulse: 0.075,
    spreadRadians: 0.018,
    range: 1250,
    rangeFalloffStart: 620,
    rangeFalloffEnd: 1250,
    recoil: { kick: 0.32, climb: 0.18, recoveryMs: 140 },
    shellEjection: { count: 1, velocity: 8.5, angleRadians: -0.65 },
    muzzleFlash: 'compact',
    smoke: 'light',
    reloadMs: 1450,
    carriedMass: 1.1,
    scoreMultiplier: 1,
    shake: 2.1,
    audio: { fire: 'firearm-pistol', hit: 'bullet-hit-flesh', miss: 'near-whiff' },
  },
  pump_shotgun: {
    id: 'pump_shotgun',
    label: 'Pump Shotgun',
    shortLabel: 'Shotgun',
    firearmClass: 'shotgun',
    fireMode: 'pump-action',
    roundsPerMinute: 72,
    muzzleVelocity: 410,
    cooldownMs: 830,
    damage: 74,
    impulse: 0.21,
    spreadRadians: 0.24,
    range: 880,
    rangeFalloffStart: 260,
    rangeFalloffEnd: 880,
    recoil: { kick: 0.82, climb: 0.38, recoveryMs: 360 },
    shellEjection: { count: 1, velocity: 7.2, angleRadians: -0.78 },
    muzzleFlash: 'wide',
    smoke: 'heavy',
    reloadMs: 2650,
    carriedMass: 3.4,
    scoreMultiplier: 1.2,
    shake: 5.4,
    audio: { fire: 'firearm-shotgun', hit: 'bullet-hit-heavy', miss: 'near-whiff' },
  },
  sniper_rifle: {
    id: 'sniper_rifle',
    label: 'Sniper Rifle',
    shortLabel: 'Sniper',
    firearmClass: 'rifle',
    fireMode: 'bolt-action',
    roundsPerMinute: 42,
    muzzleVelocity: 910,
    cooldownMs: 1420,
    damage: 115,
    impulse: 0.18,
    spreadRadians: 0.002,
    range: 1800,
    rangeFalloffStart: 1200,
    rangeFalloffEnd: 1800,
    recoil: { kick: 0.68, climb: 0.26, recoveryMs: 520 },
    shellEjection: { count: 1, velocity: 10.5, angleRadians: -0.58 },
    muzzleFlash: 'sharp',
    smoke: 'thin',
    reloadMs: 2100,
    carriedMass: 5.2,
    scoreMultiplier: 1.45,
    shake: 4.8,
    audio: { fire: 'firearm-rifle', hit: 'bullet-hit-heavy', miss: 'near-whiff' },
  },
};

export function getWeapon(id: WeaponId) {
  return WEAPONS[id];
}

export function cycleWeapon(id: WeaponId, direction: 1 | -1) {
  const currentIndex = WEAPON_ORDER.indexOf(id);
  const nextIndex = (currentIndex + direction + WEAPON_ORDER.length) % WEAPON_ORDER.length;
  return WEAPON_ORDER[nextIndex] ?? 'colt_1911';
}
