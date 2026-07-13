export type MaterialKind =
  | 'wood'
  | 'metal'
  | 'rubber'
  | 'glass'
  | 'foam'
  | 'stone';

export type MaterialPreset = {
  label: string;
  fill: string;
  density: number;
  friction: number;
  restitution: number;
  breakable: boolean;
};

export const MATERIAL_PRESETS: Record<MaterialKind, MaterialPreset> = {
  wood: {
    label: 'Wood',
    fill: '#9a6b3f',
    density: 0.0012,
    friction: 0.52,
    restitution: 0.22,
    breakable: true,
  },
  metal: {
    label: 'Metal',
    fill: '#94a3b8',
    density: 0.0024,
    friction: 0.34,
    restitution: 0.12,
    breakable: false,
  },
  rubber: {
    label: 'Rubber',
    fill: '#6366f1',
    density: 0.0011,
    friction: 0.08,
    restitution: 0.88,
    breakable: false,
  },
  glass: {
    label: 'Glass',
    fill: '#7dd3fc',
    density: 0.001,
    friction: 0.08,
    restitution: 0.06,
    breakable: true,
  },
  foam: {
    label: 'Foam',
    fill: '#f9a8d4',
    density: 0.00055,
    friction: 0.22,
    restitution: 0.34,
    breakable: false,
  },
  stone: {
    label: 'Stone',
    fill: '#334155',
    density: 0.0019,
    friction: 0.62,
    restitution: 0.1,
    breakable: true,
  },
};

export function applyMaterialPreset<
  T extends {
    material: MaterialKind;
    fill: string;
    density: number;
    friction: number;
    restitution: number;
    breakable: boolean;
  },
>(object: T, material: MaterialKind): T {
  const preset = MATERIAL_PRESETS[material];
  return {
    ...object,
    material,
    fill: preset.fill,
    density: preset.density,
    friction: preset.friction,
    restitution: preset.restitution,
    breakable: preset.breakable,
  };
}
