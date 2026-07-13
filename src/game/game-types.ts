import type { SoundId } from '@/audio/audio-manager';

export type GamePhase = 'sandbox';

export type WeaponId = 'colt_1911' | 'pump_shotgun' | 'sniper_rifle';

export type FirearmClass = 'pistol' | 'shotgun' | 'rifle';

export type FireMode = 'semi-auto' | 'pump-action' | 'bolt-action';

export type ShotOutcome = 'hit-human' | 'hit-prop' | 'miss' | 'near-miss' | 'knockdown';

export type BodyPartId =
  | 'head'
  | 'torso'
  | 'upperArm'
  | 'forearm'
  | 'leg';

export type EnemyBehaviorId = 'idle' | 'peek' | 'jog' | 'panic-wobble' | 'platform-pacer';

export type WeaponDefinition = {
  id: WeaponId;
  label: string;
  shortLabel: string;
  firearmClass: FirearmClass;
  fireMode: FireMode;
  roundsPerMinute: number;
  muzzleVelocity: number;
  cooldownMs: number;
  damage: number;
  impulse: number;
  spreadRadians: number;
  range: number;
  rangeFalloffStart: number;
  rangeFalloffEnd: number;
  recoil: {
    kick: number;
    climb: number;
    recoveryMs: number;
  };
  shellEjection: {
    count: number;
    velocity: number;
    angleRadians: number;
  };
  muzzleFlash: 'compact' | 'wide' | 'sharp';
  smoke: 'light' | 'heavy' | 'thin';
  reloadMs: number;
  carriedMass: number;
  scoreMultiplier: number;
  shake: number;
  audio: {
    fire: SoundId;
    hit: SoundId;
    miss: SoundId;
  };
};

export type HumanTargetState = {
  objectId: string;
  hp: number;
  maxHp: number;
  knockedDown: boolean;
  lastHitAt: number;
  behavior: EnemyBehaviorId;
  scoreValue: number;
};

export type ShotScoreInput = {
  outcome: ShotOutcome;
  weaponId: WeaponId;
  objectId: string | null;
  damage: number;
  bodyPart?: BodyPartId | null;
  now: number;
};

export type ScoreEvent = {
  points: number;
  combo: number;
  label: string;
};

export type LeaderboardEntry = {
  levelId: string;
  score: number;
  accuracy: number;
  maxCombo: number;
  clearedAt: number;
  weaponUsage: Record<WeaponId, number>;
};
