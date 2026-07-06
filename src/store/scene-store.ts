import { create } from 'zustand';

export type SceneObjectKind =
  | 'rectangle'
  | 'circle'
  | 'triangle'
  | 'pill'
  | 'bomb'
  | 'fan'
  | 'tornado'
  | 'blackhole';

export type BalloonData = {
  id: string;
  parentId: string;
  color: string;
  offsetX: number;
  offsetY: number;
  createdAt: number;
  popped: boolean;
};

export type SceneObject = {
  id: string;
  label: string;
  kind: SceneObjectKind;
  x: number;
  y: number;
  width: number;
  height: number;
  radius?: number;
  angle: number;
  vx: number;
  vy: number;
  mass: number;
  restitution: number;
  friction: number;
  density: number;
  locked: boolean;
  fill: string;
  armedAt?: number;
  tornadoFadeOut?: number;
  blackholeFadeOut?: number;
};

type SceneState = {
  objects: SceneObject[];
  balloons: BalloonData[];
  gravityScale: number;
  seedObjects: () => void;
  addSceneObject: (object: SceneObject) => void;
  addObject: (kind: SceneObjectKind, x?: number, y?: number) => void;
  removeObject: (id: string) => void;
  updateObjects: (objects: SceneObject[]) => void;
  setGravityScale: (gravityScale: number) => void;
  resetScene: () => void;
  addBalloon: (parentId: string) => void;
  popBalloon: (balloonId: string) => void;
  updateBalloon: (balloonId: string, update: Partial<BalloonData>) => void;
};

const initialObjects = (): SceneObject[] => [
  {
    id: 'card-1',
    label: 'Info Card',
    kind: 'rectangle',
    x: 220,
    y: 140,
    width: 180,
    height: 180,
    angle: -0.08,
    vx: 0,
    vy: 0,
    mass: 1.2,
    restitution: 0.28,
    friction: 0.46,
    density: 0.0015,
    locked: false,
    fill: '#15151a',
  },
  {
    id: 'ball-1',
    label: 'Accent Ball',
    kind: 'circle',
    x: 440,
    y: 80,
    width: 144,
    height: 144,
    radius: 72,
    angle: 0,
    vx: 0,
    vy: 0,
    mass: 0.8,
    restitution: 0.82,
    friction: 0.05,
    density: 0.0012,
    locked: false,
    fill: '#6c78ff',
  },
];

function makeId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

function makeFragmentBase(target: SceneObject, label: string, kind: SceneObjectKind) {
  return {
    id: makeId('shard'),
    label,
    kind,
    angle: target.angle,
    mass: Math.max(0.18, target.mass / 4),
    restitution: Math.min(0.92, target.restitution + 0.08),
    friction: Math.max(0.08, target.friction - 0.08),
    density: target.density,
    locked: false,
    fill: target.fill,
  };
}

export function createHammerFragments(target: SceneObject): SceneObject[] {
  if (target.locked || target.kind === 'bomb' || target.kind === 'fan') {
    return [];
  }

  if (target.kind === 'circle') {
    const radius = Math.max(16, Math.floor((target.radius ?? target.width / 2) / 2));
    if (radius < 18) {
      return [];
    }

    return [
      { ...makeFragmentBase(target, 'Orb Shard', 'circle'), x: target.x - radius * 0.72, y: target.y - radius * 0.28, width: radius * 2, height: radius * 2, radius, vx: -4.2, vy: -5.8 },
      { ...makeFragmentBase(target, 'Orb Shard', 'circle'), x: target.x + radius * 0.76, y: target.y - radius * 0.2, width: radius * 2, height: radius * 2, radius, vx: 4.4, vy: -5.4 },
      { ...makeFragmentBase(target, 'Orb Shard', 'circle'), x: target.x - radius * 0.34, y: target.y + radius * 0.84, width: radius * 2, height: radius * 2, radius, vx: -2.4, vy: -1.8 },
      { ...makeFragmentBase(target, 'Orb Shard', 'circle'), x: target.x + radius * 0.42, y: target.y + radius * 0.8, width: radius * 2, height: radius * 2, radius, vx: 2.7, vy: -1.5 },
    ];
  }

  if (target.kind === 'triangle') {
    const size = Math.max(28, Math.floor(target.width / 2.2));
    if (size < 34) {
      return [];
    }

    return [
      { ...makeFragmentBase(target, 'Tri Shard', 'triangle'), x: target.x - size * 0.34, y: target.y - size * 0.2, width: size, height: size, vx: -4.8, vy: -5.2 },
      { ...makeFragmentBase(target, 'Tri Shard', 'triangle'), x: target.x + size * 0.34, y: target.y - size * 0.18, width: size, height: size, vx: 4.8, vy: -5.2 },
      { ...makeFragmentBase(target, 'Tri Shard', 'triangle'), x: target.x, y: target.y + size * 0.36, width: size, height: size, vx: 0, vy: -1.4 },
    ];
  }

  const shardWidth = Math.max(26, Math.floor(target.width / 2.1));
  const shardHeight = Math.max(26, Math.floor(target.height / 2.1));
  if (shardWidth < 32 || shardHeight < 32) {
    return [];
  }

  return [
    { ...makeFragmentBase(target, 'Shard', 'rectangle'), x: target.x - shardWidth * 0.34, y: target.y - shardHeight * 0.34, width: shardWidth, height: shardHeight, vx: -4.9, vy: -5.7 },
    { ...makeFragmentBase(target, 'Shard', 'rectangle'), x: target.x + shardWidth * 0.34, y: target.y - shardHeight * 0.34, width: shardWidth, height: shardHeight, vx: 4.9, vy: -5.7 },
    { ...makeFragmentBase(target, 'Shard', 'rectangle'), x: target.x - shardWidth * 0.32, y: target.y + shardHeight * 0.34, width: shardWidth, height: shardHeight, vx: -3.1, vy: -1.9 },
    { ...makeFragmentBase(target, 'Shard', 'rectangle'), x: target.x + shardWidth * 0.32, y: target.y + shardHeight * 0.34, width: shardWidth, height: shardHeight, vx: 3.1, vy: -1.9 },
  ];
}

export function createDestructionFragments(target: SceneObject): SceneObject[] {
  if (
    target.locked ||
    target.kind === 'bomb' ||
    target.kind === 'fan' ||
    target.kind === 'tornado' ||
    target.kind === 'blackhole'
  ) {
    return [];
  }

  if (target.kind === 'circle') {
    const sourceRadius = target.radius ?? target.width / 2;
    const radius = Math.max(9, Math.floor(sourceRadius / 3));
    if (radius < 12) {
      return [];
    }

    const offsets: Array<[number, number]> = [
      [-1.15, -0.75],
      [0, -1.1],
      [1.1, -0.6],
      [-0.95, 0.2],
      [0.95, 0.2],
      [-0.45, 1.02],
      [0.45, 1.02],
    ];

    return offsets.map(([ox, oy], index) => ({
      ...makeFragmentBase(target, 'Orb Chip', 'circle'),
      x: target.x + ox * radius,
      y: target.y + oy * radius,
      width: radius * 2,
      height: radius * 2,
      radius,
      vx: ox * (3.4 + index * 0.18),
      vy: oy * 2.8 - 3.2,
    }));
  }

  if (target.kind === 'triangle') {
    const size = Math.max(18, Math.floor(target.width / 3));
    if (size < 22) {
      return [];
    }

    return [
      { ...makeFragmentBase(target, 'Tri Chip', 'triangle'), x: target.x - size * 0.7, y: target.y - size * 0.25, width: size, height: size, vx: -4.4, vy: -4.8 },
      { ...makeFragmentBase(target, 'Tri Chip', 'triangle'), x: target.x, y: target.y - size * 0.65, width: size, height: size, vx: 0, vy: -5.3 },
      { ...makeFragmentBase(target, 'Tri Chip', 'triangle'), x: target.x + size * 0.7, y: target.y - size * 0.25, width: size, height: size, vx: 4.4, vy: -4.8 },
      { ...makeFragmentBase(target, 'Tri Chip', 'triangle'), x: target.x - size * 0.35, y: target.y + size * 0.55, width: size, height: size, vx: -2.4, vy: -1.2 },
      { ...makeFragmentBase(target, 'Tri Chip', 'triangle'), x: target.x + size * 0.35, y: target.y + size * 0.55, width: size, height: size, vx: 2.4, vy: -1.2 },
    ];
  }

  const shardWidth = Math.max(14, Math.floor(target.width / 3.2));
  const shardHeight = Math.max(14, Math.floor(target.height / 3.2));
  if (shardWidth < 18 || shardHeight < 18) {
    return [];
  }

  const offsets: Array<[number, number]> = [
    [-1, -1],
    [0, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [0, 1],
    [1, 1],
  ];

  return offsets.map(([ox, oy], index) => ({
    ...makeFragmentBase(target, 'Shard', 'rectangle'),
    x: target.x + ox * shardWidth * 0.72,
    y: target.y + oy * shardHeight * 0.72,
    width: shardWidth,
    height: shardHeight,
    vx: ox * (3.2 + (index % 3) * 0.55),
    vy: oy * 2.3 - 3.1,
  }));
}

const BALLOON_COLORS = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#8b5cf6', '#ec4899'];

export function createObject(
  kind: SceneObjectKind,
  offset: number,
  spawnX?: number,
  spawnY?: number,
): SceneObject {
  const x = spawnX ?? 220 + offset;
  const y = spawnY ?? 60;

  if (kind === 'circle') {
    return {
      id: makeId('ball'), label: 'Ball', kind, x, y,
      width: 72, height: 72, radius: 36, angle: 0,
      vx: 0, vy: 0, mass: 0.6, restitution: 0.86,
      friction: 0.03, density: 0.001, locked: false, fill: '#6c78ff',
    };
  }

  if (kind === 'triangle') {
    return {
      id: makeId('tri'), label: 'Triangle', kind, x, y,
      width: 96, height: 96, angle: 0,
      vx: 0, vy: 0, mass: 0.9, restitution: 0.38,
      friction: 0.42, density: 0.0013, locked: false, fill: '#ffb86b',
    };
  }

  if (kind === 'pill') {
    return {
      id: makeId('pill'), label: 'Pill', kind, x, y,
      width: 148, height: 68, angle: 0,
      vx: 0, vy: 0, mass: 1, restitution: 0.32,
      friction: 0.38, density: 0.0014, locked: false, fill: '#8dd3c7',
    };
  }

  if (kind === 'bomb') {
    return {
      id: makeId('bomb'), label: 'Cartoon Bomb', kind, x, y,
      width: 74, height: 74, radius: 37, angle: 0,
      vx: 0, vy: 0, mass: 1.24, restitution: 0.24,
      friction: 0.44, density: 0.0019, locked: false, fill: '#111827',
      armedAt: Date.now(),
    };
  }

  if (kind === 'fan') {
    return {
      id: makeId('fan'), label: 'Desk Fan', kind, x, y,
      width: 104, height: 104, angle: 0,
      vx: 0, vy: 0, mass: 1.45, restitution: 0.22,
      friction: 0.48, density: 0.0019, locked: false, fill: '#cbd5e1',
    };
  }

  if (kind === 'tornado') {
    return {
      id: makeId('tornado'), label: 'Tornado', kind, x, y,
      width: 60, height: 60, angle: 0,
      vx: 0, vy: 0, mass: 0, restitution: 0,
      friction: 0, density: 0, locked: true, fill: 'transparent',
    };
  }

  if (kind === 'blackhole') {
    return {
      id: makeId('blackhole'), label: 'Black Hole', kind, x, y,
      width: 80, height: 80, angle: 0,
      vx: 0, vy: 0, mass: 0, restitution: 0,
      friction: 0, density: 0, locked: true, fill: 'transparent',
    };
  }

  return {
    id: makeId('box'), label: 'Box', kind, x, y,
    width: 110, height: 110, angle: 0,
    vx: 0, vy: 0, mass: 1, restitution: 0.24,
    friction: 0.5, density: 0.0014, locked: false, fill: '#15151a',
  };
}

export const useSceneStore = create<SceneState>((set) => ({
  objects: initialObjects(),
  balloons: [],
  gravityScale: 0.8,
  seedObjects: () => set({ objects: initialObjects(), balloons: [] }),
  addSceneObject: (object) =>
    set((state) => ({
      objects: [...state.objects, object],
    })),
  addObject: (kind, x, y) =>
    set((state) => {
      const offset = state.objects.length * 14;
      return { objects: [...state.objects, createObject(kind, offset, x, y)] };
    }),
  removeObject: (id) =>
    set((state) => ({
      objects: state.objects.filter((o) => o.id !== id),
      balloons: state.balloons.filter((b) => b.parentId !== id),
    })),
  updateObjects: (objects) => set({ objects }),
  setGravityScale: (gravityScale) => set({ gravityScale }),
  resetScene: () => set({ objects: initialObjects(), gravityScale: 0.8, balloons: [] }),
  addBalloon: (parentId) =>
    set((state) => {
      const color =
        BALLOON_COLORS[Math.floor(Math.random() * BALLOON_COLORS.length)] ?? '#ef4444';
      const balloon: BalloonData = {
        id: makeId('balloon'),
        parentId,
        color,
        offsetX: (Math.random() - 0.5) * 28,
        offsetY: -72 - Math.random() * 26,
        createdAt: Date.now(),
        popped: false,
      };
      return { balloons: [...state.balloons, balloon] };
    }),
  popBalloon: (balloonId) =>
    set((state) => ({
      balloons: state.balloons.map((b) =>
        b.id === balloonId ? { ...b, popped: true } : b,
      ),
    })),
  updateBalloon: (balloonId, update) =>
    set((state) => ({
      balloons: state.balloons.map((b) =>
        b.id === balloonId ? { ...b, ...update } : b,
      ),
    })),
}));
