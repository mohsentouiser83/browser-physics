import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { calculateAccuracy, scoreShot } from '@/game/scoring';
import { cycleWeapon, WEAPON_ORDER } from '@/game/weapons';
import { useSceneStore } from '@/store/scene-store';
import type { GamePhase, ScoreEvent, ShotScoreInput, WeaponId } from '@/game/game-types';

type GameEvent = ScoreEvent & {
  id: string;
  at: number;
};

type SandboxStats = {
  bestScore: number;
  bestAccuracy: number;
};

type RuntimeState = {
  phase: GamePhase;
  activeWeapon: WeaponId;
  score: number;
  shotsFired: number;
  humanHits: number;
  startedAt: number;
  recentEvents: GameEvent[];
  weaponUsage: Record<WeaponId, number>;
  fpsDebug: boolean;
};

type PersistedState = {
  sandboxStats: SandboxStats;
};

type GameState = RuntimeState & PersistedState & {
  setActiveWeapon: (weapon: WeaponId) => void;
  cycleActiveWeapon: (direction: 1 | -1) => void;
  recordShot: (input: Omit<ShotScoreInput, 'now'>) => ScoreEvent;
  resetSandbox: () => void;
  clearSandbox: () => void;
  toggleFpsDebug: () => void;
};

function emptyWeaponUsage(): Record<WeaponId, number> {
  return Object.fromEntries(WEAPON_ORDER.map((weapon) => [weapon, 0])) as Record<WeaponId, number>;
}

function createRuntime(): RuntimeState {
  return {
    phase: 'sandbox',
    activeWeapon: 'colt_1911',
    score: 0,
    shotsFired: 0,
    humanHits: 0,
    startedAt: Date.now(),
    recentEvents: [],
    weaponUsage: emptyWeaponUsage(),
    fpsDebug: false,
  };
}

function saveSandboxBest(state: GameState) {
  const accuracy = calculateAccuracy(state.humanHits, state.shotsFired);
  if (state.score <= state.sandboxStats.bestScore) {
    return state.sandboxStats;
  }

  return {
    bestScore: state.score,
    bestAccuracy: accuracy,
  };
}

export const useGameStore = create<GameState>()(
  persist(
    (set) => ({
      ...createRuntime(),
      sandboxStats: { bestScore: 0, bestAccuracy: 0 },
      setActiveWeapon: (activeWeapon) => set({ activeWeapon }),
      cycleActiveWeapon: (direction) => set((state) => ({ activeWeapon: cycleWeapon(state.activeWeapon, direction) })),
      recordShot: (input) => {
        const now = Date.now();
        let event: ScoreEvent = { points: 0, combo: 0, label: 'MISS' };

        set((state) => {
          const shotsFired = state.shotsFired + 1;
          const humanHits = state.humanHits + (input.outcome === 'hit-human' || input.outcome === 'knockdown' ? 1 : 0);
          event = scoreShot({ ...input, now }, 0);
          const score = state.score + event.points;
          const weaponUsage = {
            ...state.weaponUsage,
            [input.weaponId]: state.weaponUsage[input.weaponId] + 1,
          };
          const recentEvents = [
            { ...event, id: `${now}-${Math.random().toString(36).slice(2, 7)}`, at: now },
            ...state.recentEvents,
          ].slice(0, 5);

          return {
            score,
            shotsFired,
            humanHits,
            weaponUsage,
            recentEvents,
            sandboxStats: saveSandboxBest({ ...state, score, shotsFired, humanHits, weaponUsage }),
          };
        });

        return event;
      },
      resetSandbox: () => {
        useSceneStore.getState().resetScene();
        set((state) => ({
          ...createRuntime(),
          sandboxStats: state.sandboxStats,
        }));
      },
      clearSandbox: () => {
        useSceneStore.getState().clearScene();
        set((state) => ({
          ...createRuntime(),
          sandboxStats: state.sandboxStats,
        }));
      },
      toggleFpsDebug: () => set((state) => ({ fpsDebug: !state.fpsDebug })),
    }),
    {
      name: 'browser-physics-sandbox-session',
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ sandboxStats: state.sandboxStats }),
    },
  ),
);
