import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type EffectPulse =
  | 'quake'
  | 'screen-flash';

type UiState = {
  selectedObjectId: string | null;
  physicsRunning: boolean;
  effectPulse: { type: EffectPulse; seq: number } | null;
  selectObject: (objectId: string | null) => void;
  togglePhysics: () => void;
  triggerEffect: (type: EffectPulse) => void;
};

export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      selectedObjectId: null,
      physicsRunning: true,
      effectPulse: null,
      selectObject: (selectedObjectId) => set({ selectedObjectId }),
      togglePhysics: () => set((state) => ({ physicsRunning: !state.physicsRunning })),
      triggerEffect: (type) => set({ effectPulse: { type, seq: (get().effectPulse?.seq ?? 0) + 1 } }),
    }),
    { name: 'browser-physics-ui' },
  ),
);
