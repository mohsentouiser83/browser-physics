import { WEAPONS } from '@/game/weapons';
import type { ScoreEvent, ShotScoreInput } from '@/game/game-types';

export const COMBO_WINDOW_MS = 1600;

const BODY_PART_SCORE = {
  head: 520,
  torso: 240,
  upperArm: 140,
  forearm: 120,
  leg: 150,
};

export function scoreShot(input: ShotScoreInput, currentCombo: number): ScoreEvent {
  const weapon = WEAPONS[input.weaponId];
  const combo = input.outcome === 'miss' || input.outcome === 'hit-prop' ? 0 : currentCombo + 1;
  const multiplier = Math.min(4, 1 + Math.max(0, combo - 1) * 0.25);

  if (input.outcome === 'knockdown') {
    return {
      points: Math.round((BODY_PART_SCORE[input.bodyPart ?? 'torso'] + 300) * weapon.scoreMultiplier * multiplier),
      combo,
      label: input.bodyPart === 'head' ? 'HEADSHOT' : 'BODY DOWN',
    };
  }

  if (input.outcome === 'hit-human') {
    const partScore = BODY_PART_SCORE[input.bodyPart ?? 'torso'];
    return {
      points: Math.round((partScore + input.damage * 6) * weapon.scoreMultiplier * multiplier),
      combo,
      label: input.bodyPart === 'head' ? 'HEADSHOT' : 'HIT',
    };
  }

  if (input.outcome === 'near-miss') {
    return {
      points: 25,
      combo: Math.max(1, currentCombo),
      label: 'NEAR!',
    };
  }

  if (input.outcome === 'hit-prop') {
    return { points: 0, combo: 0, label: 'PROP!' };
  }

  return { points: 0, combo: 0, label: 'MISS' };
}

export function calculateAccuracy(hits: number, shots: number) {
  return shots === 0 ? 0 : Math.round((hits / shots) * 100);
}
