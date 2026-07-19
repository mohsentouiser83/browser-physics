import { create } from 'zustand';
import {
  applyMaterialPreset,
  type MaterialKind,
} from '@/physics/lib/materials';

export type SceneObjectKind = 'dummy' | 'colt' | 'shotgun' | 'sniper';

export type SceneSnapshot = {
  objects: SceneObject[];
  gravityScale: number;
};

export type SavedSceneSlot = 'slot-1' | 'slot-2' | 'slot-3';

type HistoryState = {
  past: SceneSnapshot[];
  future: SceneSnapshot[];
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
  material: MaterialKind;
  breakable: boolean;
  locked: boolean;
  fill: string;
  targetable?: boolean;
  hp?: number;
  maxHp?: number;
  scoreValue?: number;
};

type SceneState = {
  objects: SceneObject[];
  gravityScale: number;
  history: HistoryState;
  savedScenes: Partial<Record<SavedSceneSlot, SceneSnapshot>>;
  seedObjects: () => void;
  addSceneObject: (object: SceneObject) => void;
  addObject: (kind: SceneObjectKind, x?: number, y?: number) => void;
  clearScene: () => void;
  removeObject: (id: string) => void;
  updateObjects: (objects: SceneObject[], recordHistory?: boolean) => void;
  updateObject: (
    id: string,
    update: Partial<SceneObject>,
    recordHistory?: boolean,
  ) => void;
  setObjectMaterial: (id: string, material: MaterialKind) => void;
  setGravityScale: (gravityScale: number, recordHistory?: boolean) => void;
  resetScene: () => void;
  undo: () => void;
  redo: () => void;
  saveScene: (slot: SavedSceneSlot) => void;
  loadScene: (slot: SavedSceneSlot) => void;
};

const STORAGE_KEY = 'browser-physics-scenes';
const HISTORY_LIMIT = 40;

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function getInitialLayout() {
  const width = typeof window === 'undefined' ? 1280 : window.innerWidth;
  const height = typeof window === 'undefined' ? 720 : window.innerHeight;
  const usableWidth = Math.max(320, width - 32);
  const compact = width < 640;
  const dummyX = clamp(usableWidth * 0.34, 138, usableWidth - 170);
  const dummyY = compact
    ? clamp(height * 0.38, 220, 320)
    : clamp(height * 0.56, 220, 420);
  const weaponX = clamp(
    dummyX + Math.min(150, usableWidth * 0.28),
    190,
    usableWidth - 92,
  );
  const weaponY = clamp(dummyY - 70, 116, 340);

  return { dummyX, dummyY, weaponX, weaponY };
}

const initialObjects = (): SceneObject[] => {
  const { dummyX, dummyY, weaponX, weaponY } = getInitialLayout();

  return [
    applyMaterialPreset(
      {
        id: 'dummy-1',
        label: 'Linear Man',
        kind: 'dummy',
        x: dummyX,
        y: dummyY,
        width: 62,
        height: 168,
        angle: 0.03,
        vx: 0,
        vy: 0,
        mass: 1.35,
        restitution: 0.18,
        friction: 0.64,
        density: 0.0022,
        material: 'wood',
        breakable: false,
        locked: false,
        fill: '#c49b74',
      },
      'wood',
    ),
    applyMaterialPreset(
      {
        id: 'colt-1',
        label: 'Colt Revolver',
        kind: 'colt',
        x: weaponX,
        y: weaponY,
        width: 152,
        height: 54,
        angle: -0.28,
        vx: 0,
        vy: 0,
        mass: 1.15,
        restitution: 0.2,
        friction: 0.54,
        density: 0.0024,
        material: 'metal',
        breakable: false,
        locked: false,
        fill: '#5f5a58',
      },
      'metal',
    ),
  ];
};

function makeId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

function cloneSnapshot(snapshot: SceneSnapshot): SceneSnapshot {
  return {
    objects: snapshot.objects.map((object) => ({ ...object })),
    gravityScale: snapshot.gravityScale,
  };
}

function createInitialSnapshot(): SceneSnapshot {
  return {
    objects: initialObjects(),
    gravityScale: 0.8,
  };
}

function getSnapshot(
  state: Pick<SceneState, 'objects' | 'gravityScale'>,
): SceneSnapshot {
  return cloneSnapshot({
    objects: state.objects,
    gravityScale: state.gravityScale,
  });
}

function withSnapshot(state: SceneState, snapshot: SceneSnapshot) {
  return {
    ...state,
    ...cloneSnapshot(snapshot),
  };
}

function pushHistory(state: SceneState): HistoryState {
  const nextPast = [...state.history.past, getSnapshot(state)].slice(
    -HISTORY_LIMIT,
  );
  return { past: nextPast, future: [] };
}

function loadSavedScenes(): Partial<Record<SavedSceneSlot, SceneSnapshot>> {
  if (typeof window === 'undefined') {
    return {};
  }

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return {};
    }
    const parsed = JSON.parse(raw) as Partial<
      Record<SavedSceneSlot, SceneSnapshot>
    >;
    return Object.fromEntries(
      Object.entries(parsed).map(([key, value]) => [key, cloneSnapshot(value)]),
    ) as Partial<Record<SavedSceneSlot, SceneSnapshot>>;
  } catch {
    return {};
  }
}

function persistSavedScenes(
  savedScenes: Partial<Record<SavedSceneSlot, SceneSnapshot>>,
) {
  if (typeof window === 'undefined') {
    return;
  }
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(savedScenes));
}

export function createObject(
  kind: SceneObjectKind,
  offset: number,
  spawnX?: number,
  spawnY?: number,
): SceneObject {
  const x = spawnX ?? 220 + offset;
  const y = spawnY ?? 60;

  if (kind === 'dummy') {
    return applyMaterialPreset(
      {
        id: makeId('dummy'),
        label: 'Linear Man',
        kind,
        x,
        y,
        width: 62,
        height: 168,
        angle: 0,
        vx: 0,
        vy: 0,
        mass: 1.35,
        restitution: 0.18,
        friction: 0.64,
        density: 0.0022,
        material: 'wood',
        breakable: false,
        locked: false,
        fill: '#c49b74',
      },
      'wood',
    );
  }

  if (kind === 'colt') {
    return applyMaterialPreset(
      {
        id: makeId('colt'),
        label: 'Colt 1911',
        kind,
        x,
        y,
        width: 138,
        height: 46,
        angle: -0.24,
        vx: 0,
        vy: 0,
        mass: 1.1,
        restitution: 0.18,
        friction: 0.58,
        density: 0.0026,
        material: 'metal',
        breakable: false,
        locked: false,
        fill: '#5f5a58',
      },
      'metal',
    );
  }

  if (kind === 'shotgun') {
    return applyMaterialPreset(
      {
        id: makeId('shotgun'),
        label: 'Pump Shotgun',
        kind,
        x,
        y,
        width: 242,
        height: 52,
        angle: -0.16,
        vx: 0,
        vy: 0,
        mass: 3.4,
        restitution: 0.11,
        friction: 0.66,
        density: 0.0034,
        material: 'metal',
        breakable: false,
        locked: false,
        fill: '#40352b',
      },
      'metal',
    );
  }

  if (kind === 'sniper') {
    return applyMaterialPreset(
      {
        id: makeId('sniper'),
        label: 'Sniper Rifle',
        kind,
        x,
        y,
        width: 292,
        height: 54,
        angle: -0.12,
        vx: 0,
        vy: 0,
        mass: 5.2,
        restitution: 0.08,
        friction: 0.72,
        density: 0.0038,
        material: 'metal',
        breakable: false,
        locked: false,
        fill: '#2e3439',
      },
      'metal',
    );
  }

  return createObject('dummy', offset, x, y);
}

export const useSceneStore = create<SceneState>((set) => {
  const initialSnapshot = createInitialSnapshot();
  const savedScenes = loadSavedScenes();

  return {
    ...cloneSnapshot(initialSnapshot),
    history: { past: [], future: [] },
    savedScenes,
    seedObjects: () =>
      set((state) => ({
        ...withSnapshot(state, createInitialSnapshot()),
        history: pushHistory(state),
      })),
    addSceneObject: (object) =>
      set((state) => ({
        objects: [...state.objects, object],
        history: pushHistory(state),
      })),
    addObject: (kind, x, y) =>
      set((state) => {
        const offset = state.objects.length * 14;
        return {
          objects: [...state.objects, createObject(kind, offset, x, y)],
          history: pushHistory(state),
        };
      }),
    clearScene: () =>
      set((state) => ({
        objects: [],
        history: pushHistory(state),
      })),
    removeObject: (id) =>
      set((state) => ({
        objects: state.objects.filter((o) => o.id !== id),
        history: pushHistory(state),
      })),
    updateObjects: (objects, recordHistory = false) =>
      set((state) => ({
        objects,
        history: recordHistory ? pushHistory(state) : state.history,
      })),
    updateObject: (id, update, recordHistory = true) =>
      set((state) => ({
        objects: state.objects.map((object) =>
          object.id === id ? { ...object, ...update } : object,
        ),
        history: recordHistory ? pushHistory(state) : state.history,
      })),
    setObjectMaterial: (id, material) =>
      set((state) => ({
        objects: state.objects.map((object) =>
          object.id === id ? applyMaterialPreset(object, material) : object,
        ),
        history: pushHistory(state),
      })),
    setGravityScale: (gravityScale, recordHistory = true) =>
      set((state) => ({
        gravityScale,
        history: recordHistory ? pushHistory(state) : state.history,
      })),
    resetScene: () =>
      set((state) => ({
        ...withSnapshot(state, createInitialSnapshot()),
        history: pushHistory(state),
      })),
    undo: () =>
      set((state) => {
        const previous = state.history.past.at(-1);
        if (!previous) {
          return state;
        }
        const current = getSnapshot(state);
        return {
          ...withSnapshot(state, previous),
          history: {
            past: state.history.past.slice(0, -1),
            future: [current, ...state.history.future].slice(0, HISTORY_LIMIT),
          },
        };
      }),
    redo: () =>
      set((state) => {
        const next = state.history.future[0];
        if (!next) {
          return state;
        }
        const current = getSnapshot(state);
        return {
          ...withSnapshot(state, next),
          history: {
            past: [...state.history.past, current].slice(-HISTORY_LIMIT),
            future: state.history.future.slice(1),
          },
        };
      }),
    saveScene: (slot) =>
      set((state) => {
        const nextSavedScenes = {
          ...state.savedScenes,
          [slot]: getSnapshot(state),
        };
        persistSavedScenes(nextSavedScenes);
        return { savedScenes: nextSavedScenes };
      }),
    loadScene: (slot) =>
      set((state) => {
        const snapshot = state.savedScenes[slot];
        if (!snapshot) {
          return state;
        }
        return {
          ...withSnapshot(state, snapshot),
          history: pushHistory(state),
        };
      }),
  };
});
