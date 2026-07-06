import { create } from 'zustand';
import { persist } from 'zustand/middleware';

export type ActiveTool =
  | 'grab'
  | 'hammer'
  | 'tornado'
  | 'meteor'
  | 'blackhole'
  | 'balloon';

export type EffectPulse = 'quake' | 'meteor-impact' | 'screen-flash';

type UiState = {
  activeTool: ActiveTool;
  selectedObjectId: string | null;
  physicsRunning: boolean;
  effectPulse: { type: EffectPulse; seq: number } | null;
  setActiveTool: (tool: ActiveTool) => void;
  selectObject: (objectId: string | null) => void;
  togglePhysics: () => void;
  triggerEffect: (type: EffectPulse) => void;
};

export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      activeTool: 'grab',
      selectedObjectId: null,
      physicsRunning: true,
      effectPulse: null,
      setActiveTool: (activeTool) => set({ activeTool }),
      selectObject: (selectedObjectId) => set({ selectedObjectId }),
      togglePhysics: () => set((state) => ({ physicsRunning: !state.physicsRunning })),
      triggerEffect: (type) => set({ effectPulse: { type, seq: (get().effectPulse?.seq ?? 0) + 1 } }),
    }),
    { name: 'browser-physics-ui' },
  ),
);
