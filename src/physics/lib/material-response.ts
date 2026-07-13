import type { Body as MatterBody } from 'matter-js';
import type { SceneObjectKind } from '@/store/scene-store';

const AIR_RESISTANCE_BY_KIND: Partial<Record<SceneObjectKind, number>> = {
  dummy: 0.026,
  colt: 0.012,
  shotgun: 0.016,
  sniper: 0.02,
};

export function getAirResistanceForKind(kind: SceneObjectKind) {
  return AIR_RESISTANCE_BY_KIND[kind] ?? 0.018;
}

export function getProjectedAreaScale(body: MatterBody) {
  return Math.max(0.8, Math.sqrt(body.area) / 18);
}

export function getMassResponse(body: MatterBody) {
  return 1 / Math.max(0.8, Math.sqrt(body.mass));
}

export function getInertiaResponse(body: MatterBody) {
  return 1 / Math.max(0.75, Math.cbrt(body.inertia / 1000));
}

export function getDistanceFalloff(
  distance: number,
  radius: number,
  power = 1.35,
) {
  if (distance >= radius) {
    return 0;
  }

  return Math.pow(1 - distance / radius, power);
}
