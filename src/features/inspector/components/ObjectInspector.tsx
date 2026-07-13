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
      <div className="border-border rounded-2xl border bg-slate-50/70 px-3 py-3">
        <p className="text-primary text-sm font-medium">Inspector</p>
        <p className="text-secondary mt-2 text-sm">
          Select a body in the sandbox to edit its material and physical response.
        </p>
      </div>
    );
  }

  return (
    <div className="border-border rounded-2xl border bg-slate-50/70 px-3 py-3">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-primary text-sm font-medium">{object.label}</p>
          <p className="text-secondary text-xs">
            {object.kind} • mass {object.mass.toFixed(2)}
          </p>
        </div>
        <Button
          className="px-2 py-1 text-xs"
          onClick={() => updateObject(object.id, { locked: !object.locked })}
        >
          {object.locked ? 'Unlock' : 'Lock'}
        </Button>
      </div>

      <label className="mb-3 block">
        <span className="text-secondary mb-1 block text-sm">Material</span>
        <select
          className="border-border text-primary w-full rounded-xl border bg-white px-3 py-2 text-sm"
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
        <div className="text-secondary mb-1 flex items-center justify-between text-sm">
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
        <div className="text-secondary mb-1 flex items-center justify-between text-sm">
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
        <div className="text-secondary mb-1 flex items-center justify-between text-sm">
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

      <label className="flex items-center justify-between text-sm text-secondary">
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
