import { Lock, Unlock } from 'lucide-react';
import { useRef } from 'react';
import { MATERIAL_PRESETS, type MaterialKind } from '@/physics/lib/materials';
import { Button } from '@/shared/components/ui/Button';
import { useSceneStore } from '@/store/scene-store';
import { useUiStore } from '@/store/ui-store';

const MATERIAL_OPTIONS = Object.entries(MATERIAL_PRESETS) as Array<
  [MaterialKind, (typeof MATERIAL_PRESETS)[MaterialKind]]
>;

export function ObjectInspector() {
  const sliderHistoryRef = useRef<Record<string, boolean>>({});
  const selectedObjectId = useUiStore((state) => state.selectedObjectId);
  const object = useSceneStore((state) =>
    state.objects.find((entry) => entry.id === selectedObjectId),
  );
  const updateObject = useSceneStore((state) => state.updateObject);
  const setObjectMaterial = useSceneStore((state) => state.setObjectMaterial);

  const beginSliderEdit = (key: string) => {
    sliderHistoryRef.current[key] = false;
  };

  const updateSliderValue = (
    key: string,
    update: Parameters<typeof updateObject>[1],
  ) => {
    const shouldRecord = !sliderHistoryRef.current[key];
    updateObject(object!.id, update, shouldRecord);
    sliderHistoryRef.current[key] = true;
  };

  const endSliderEdit = (key: string) => {
    delete sliderHistoryRef.current[key];
  };

  if (!object) {
    return (
      <div className="rounded-2xl border border-white/10 bg-slate-950/82 px-3 py-3 shadow-[0_20px_70px_rgba(0,0,0,0.32)] backdrop-blur-2xl">
        <p className="text-sm font-semibold text-white">Inspector</p>
        <p className="mt-2 text-sm text-white/60">
          Select a body in the sandbox to edit its material and physical
          response.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-2xl border border-white/10 bg-slate-950/82 px-3 py-3 shadow-[0_20px_70px_rgba(0,0,0,0.32)] backdrop-blur-2xl">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-white">
            {object.label}
          </p>
          <p className="text-xs text-white/55">
            {object.kind} • mass {object.mass.toFixed(2)}
          </p>
        </div>
        <Button
          aria-label={object.locked ? 'Unlock object' : 'Lock object'}
          className="h-9 w-9 shrink-0 px-0 py-0"
          onClick={() => updateObject(object.id, { locked: !object.locked })}
        >
          {object.locked ? <Unlock size={16} /> : <Lock size={16} />}
        </Button>
      </div>

      <label className="mb-3 block">
        <span className="mb-1 block text-sm text-white/64">Material</span>
        <select
          className="w-full rounded-xl border border-white/10 bg-slate-900 px-3 py-2 text-sm text-white"
          value={object.material}
          onChange={(event) =>
            setObjectMaterial(object.id, event.target.value as MaterialKind)
          }
        >
          {MATERIAL_OPTIONS.map(([value, preset]) => (
            <option key={value} value={value}>
              {preset.label}
            </option>
          ))}
        </select>
      </label>

      <label className="mb-3 block">
        <div className="mb-1 flex items-center justify-between text-sm text-white/64">
          <span>Friction</span>
          <span>{object.friction.toFixed(2)}</span>
        </div>
        <input
          className="w-full accent-indigo-500"
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={object.friction}
          onPointerDown={() => beginSliderEdit('friction')}
          onPointerUp={() => endSliderEdit('friction')}
          onChange={(event) =>
            updateSliderValue('friction', {
              friction: Number(event.target.value),
            })
          }
        />
      </label>

      <label className="mb-3 block">
        <div className="mb-1 flex items-center justify-between text-sm text-white/64">
          <span>Bounce</span>
          <span>{object.restitution.toFixed(2)}</span>
        </div>
        <input
          className="w-full accent-indigo-500"
          type="range"
          min="0"
          max="1"
          step="0.01"
          value={object.restitution}
          onPointerDown={() => beginSliderEdit('restitution')}
          onPointerUp={() => endSliderEdit('restitution')}
          onChange={(event) =>
            updateSliderValue('restitution', {
              restitution: Number(event.target.value),
            })
          }
        />
      </label>

      <label className="mb-3 block">
        <div className="mb-1 flex items-center justify-between text-sm text-white/64">
          <span>Density</span>
          <span>{object.density.toFixed(4)}</span>
        </div>
        <input
          className="w-full accent-indigo-500"
          type="range"
          min="0.0004"
          max="0.003"
          step="0.0001"
          value={object.density}
          onPointerDown={() => beginSliderEdit('density')}
          onPointerUp={() => endSliderEdit('density')}
          onChange={(event) =>
            updateSliderValue('density', {
              density: Number(event.target.value),
            })
          }
        />
      </label>

      <label className="flex items-center justify-between text-sm text-white/64">
        <span>Breakable</span>
        <input
          className="accent-indigo-500"
          type="checkbox"
          checked={object.breakable}
          onChange={(event) =>
            updateObject(object.id, { breakable: event.target.checked })
          }
        />
      </label>
    </div>
  );
}
