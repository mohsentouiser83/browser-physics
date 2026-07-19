import {
  Box,
  ChevronDown,
  ChevronUp,
  Crosshair,
  FolderOpen,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Save,
  Settings,
  SlidersHorizontal,
  Trash2,
  UserPlus,
  X,
  type LucideIcon,
} from 'lucide-react';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { WEAPON_ORDER, WEAPONS } from '@/game/weapons';
import { calculateAccuracy } from '@/game/scoring';
import { ObjectInspector } from '@/features/inspector/components/ObjectInspector';
import { useSandboxPhysics } from '@/physics/hooks/useSandboxPhysics';
import { Button } from '@/shared/components/ui/Button';
import { cn } from '@/shared/utils/cn';
import { useGameStore } from '@/store/game-store';
import {
  useSceneStore,
  type SceneObject,
  type SceneObjectKind,
} from '@/store/scene-store';
import { useUiStore } from '@/store/ui-store';
import type { WeaponId } from '@/game/game-types';

const WEAPON_OBJECT_KIND: Record<WeaponId, SceneObjectKind> = {
  colt_1911: 'colt',
  pump_shotgun: 'shotgun',
  sniper_rifle: 'sniper',
};

type DrawerCategory = 'stickman' | 'weapons' | 'props' | 'settings';

type SpawnDrag = {
  kind: SceneObjectKind;
  label: string;
  icon: LucideIcon;
  x: number;
  y: number;
};

const bottomCategories: Array<{
  id: DrawerCategory;
  label: string;
  icon: LucideIcon;
}> = [
  { id: 'stickman', label: 'Stickman', icon: UserPlus },
  { id: 'weapons', label: 'Weapons', icon: Crosshair },
  { id: 'props', label: 'Props', icon: Box },
  { id: 'settings', label: 'Settings', icon: Settings },
];

const PhysicsStage = memo(function PhysicsStage({
  effectPulse,
  enabled,
  gravityScale,
  objects,
  selectObject,
  shakeClass,
  flashKey,
  onShake,
  onFlash,
}: {
  effectPulse: ReturnType<typeof useUiStore.getState>['effectPulse'];
  enabled: boolean;
  gravityScale: number;
  objects: SceneObject[];
  selectObject: (objectId: string | null) => void;
  shakeClass: string;
  flashKey: number;
  onShake: (intensity: number, duration: number) => void;
  onFlash: () => void;
}) {
  const { hostRef } = useSandboxPhysics({
    effectPulse,
    enabled,
    gravityScale,
    objects,
    selectObject,
    onShake,
    onFlash,
  });

  return (
    <section
      className={cn(
        'stage-shell relative h-full min-h-0 overflow-hidden',
        shakeClass,
      )}
    >
      <div className="absolute inset-0 bg-[linear-gradient(rgba(255,255,255,0.055)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.055)_1px,transparent_1px)] bg-[size:56px_56px]" />
      <div className="absolute inset-x-0 top-0 h-48 bg-[radial-gradient(circle_at_top,rgba(242,196,126,0.2),transparent_66%)]" />
      <div className="absolute inset-x-0 bottom-0 h-52 bg-[linear-gradient(180deg,transparent,rgba(7,10,16,0.58))]" />
      <div
        key={flashKey}
        className="pointer-events-none absolute inset-0 z-20 animate-[stage-flash_180ms_ease-out] bg-white/0"
      />
      <div className="relative h-full min-h-0 overflow-hidden">
        <div
          ref={hostRef}
          className="relative h-full min-h-0 overflow-hidden"
        />
      </div>
    </section>
  );
});

function CategoryButton({
  active,
  icon: Icon,
  label,
  onClick,
}: {
  active: boolean;
  icon: LucideIcon;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        'sandbox-toolbar-button',
        active && 'sandbox-toolbar-button-active',
      )}
    >
      <Icon size={18} />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );
}

function SpawnTile({
  icon: Icon,
  label,
  detail,
  onPointerDown,
  disabled = false,
}: {
  icon: LucideIcon;
  label: string;
  detail: string;
  onPointerDown?: (event: React.PointerEvent<HTMLButtonElement>) => void;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onPointerDown={disabled ? undefined : onPointerDown}
      className={cn('spawn-tile', disabled && 'cursor-not-allowed opacity-45')}
    >
      <span className="spawn-tile-icon">
        <Icon size={18} />
      </span>
      <span className="min-w-0 text-left">
        <span className="block truncate text-sm font-semibold text-white">
          {label}
        </span>
        <span className="block truncate text-xs text-white/48">{detail}</span>
      </span>
    </button>
  );
}

export function PhysicsViewport() {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const gravityScale = useSceneStore((state) => state.gravityScale);
  const objects = useSceneStore((state) => state.objects);
  const addObject = useSceneStore((state) => state.addObject);
  const savedScenes = useSceneStore((state) => state.savedScenes);
  const setGravityScale = useSceneStore((state) => state.setGravityScale);
  const saveScene = useSceneStore((state) => state.saveScene);
  const loadScene = useSceneStore((state) => state.loadScene);

  const effectPulse = useUiStore((state) => state.effectPulse);
  const physicsRunning = useUiStore((state) => state.physicsRunning);
  const selectObject = useUiStore((state) => state.selectObject);
  const selectedObjectId = useUiStore((state) => state.selectedObjectId);
  const togglePhysics = useUiStore((state) => state.togglePhysics);

  const score = useGameStore((state) => state.score);
  const shotsFired = useGameStore((state) => state.shotsFired);
  const humanHits = useGameStore((state) => state.humanHits);
  const fpsDebug = useGameStore((state) => state.fpsDebug);
  const setActiveWeapon = useGameStore((state) => state.setActiveWeapon);
  const resetSandbox = useGameStore((state) => state.resetSandbox);
  const clearSandbox = useGameStore((state) => state.clearSandbox);
  const toggleFpsDebug = useGameStore((state) => state.toggleFpsDebug);

  const [activeDrawer, setActiveDrawer] = useState<DrawerCategory | null>(null);
  const [toolbarCollapsed, setToolbarCollapsed] = useState(false);
  const [spawnDrag, setSpawnDrag] = useState<SpawnDrag | null>(null);
  const [shakeClass, setShakeClass] = useState('');
  const [flashKey, setFlashKey] = useState(0);
  const [savedSlotPulse, setSavedSlotPulse] = useState<string | null>(null);
  const shakeTimerRef = useRef<number | null>(null);

  const accuracy = calculateAccuracy(humanHits, shotsFired);

  const onShake = useCallback((intensity: number, duration: number) => {
    setShakeClass(intensity >= 4 ? 'stage-hit-shake-heavy' : 'stage-hit-shake');
    if (shakeTimerRef.current) {
      window.clearTimeout(shakeTimerRef.current);
    }
    shakeTimerRef.current = window.setTimeout(
      () => setShakeClass(''),
      duration,
    );
  }, []);

  const onFlash = useCallback(() => {
    setFlashKey((value) => value + 1);
  }, []);

  const startSpawnDrag = useCallback(
    (
      event: React.PointerEvent<HTMLButtonElement>,
      kind: SceneObjectKind,
      label: string,
      icon: LucideIcon,
      weaponId?: WeaponId,
    ) => {
      event.preventDefault();
      if (weaponId) {
        setActiveWeapon(weaponId);
      }
      setSpawnDrag({
        kind,
        label,
        icon,
        x: event.clientX,
        y: event.clientY,
      });
    },
    [setActiveWeapon],
  );

  const saveSlot = useCallback(
    (slot: 'slot-1' | 'slot-2' | 'slot-3') => {
      saveScene(slot);
      setSavedSlotPulse(slot);
      window.setTimeout(() => setSavedSlotPulse(null), 900);
    },
    [saveScene],
  );

  useEffect(() => {
    if (!spawnDrag) {
      return;
    }

    const onPointerMove = (event: PointerEvent) => {
      setSpawnDrag((current) =>
        current ? { ...current, x: event.clientX, y: event.clientY } : current,
      );
    };

    const onPointerUp = (event: PointerEvent) => {
      const stage = stageRef.current;
      if (stage) {
        const rect = stage.getBoundingClientRect();
        const inside =
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom;
        if (inside) {
          addObject(
            spawnDrag.kind,
            event.clientX - rect.left,
            event.clientY - rect.top,
          );
          setActiveDrawer(null);
          setToolbarCollapsed(true);
        }
      }
      setSpawnDrag(null);
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp, { once: true });
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [addObject, spawnDrag]);

  useEffect(() => {
    if (!activeDrawer) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setActiveDrawer(null);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeDrawer]);

  return (
    <div className="relative h-screen overflow-hidden p-2 sm:p-3">
      <div ref={stageRef} className="h-full min-h-0">
        <PhysicsStage
          effectPulse={effectPulse}
          enabled={physicsRunning}
          gravityScale={gravityScale}
          objects={objects}
          selectObject={selectObject}
          shakeClass={shakeClass}
          flashKey={flashKey}
          onShake={onShake}
          onFlash={onFlash}
        />
      </div>

      <div className="pointer-events-none absolute top-5 left-5 z-30">
        <div className="minimal-hud-panel">
          <p className="section-label">Score</p>
          <p className="text-2xl font-black text-amber-200">
            {score.toLocaleString()}
          </p>
        </div>
      </div>

      <div className="pointer-events-none absolute top-5 right-5 z-30 flex gap-2">
        <div className="minimal-hud-panel text-right">
          <p className="section-label">Accuracy</p>
          <p className="text-lg font-black text-cyan-100">{accuracy}%</p>
        </div>
        {fpsDebug && (
          <div className="minimal-hud-panel text-right">
            <p className="section-label">Shots</p>
            <p className="text-lg font-black text-white">{shotsFired}</p>
          </div>
        )}
      </div>

      {activeDrawer && !toolbarCollapsed && (
        <>
          <button
            type="button"
            aria-label="Dismiss item drawer"
            className="absolute inset-0 z-[35] cursor-default bg-transparent"
            onClick={() => setActiveDrawer(null)}
          />
          <div className="absolute inset-x-0 bottom-24 z-40 flex justify-center px-3">
            <div
              className="bottom-sheet"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="mb-4 flex items-center justify-between gap-4">
                <div>
                  <p className="section-label">{activeDrawer}</p>
                  <h2 className="text-lg font-black text-white">
                    {activeDrawer === 'stickman'
                      ? 'Stickman'
                      : activeDrawer === 'weapons'
                        ? 'Weapons'
                        : activeDrawer === 'props'
                          ? 'Props'
                          : 'Settings'}
                  </h2>
                </div>
                <button
                  type="button"
                  aria-label="Close"
                  className="icon-button"
                  onClick={() => setActiveDrawer(null)}
                >
                  <X size={18} />
                </button>
              </div>

              {activeDrawer === 'stickman' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <SpawnTile
                    icon={UserPlus}
                    label="Stickman"
                    detail="Drag into the sandbox"
                    onPointerDown={(event) =>
                      startSpawnDrag(event, 'dummy', 'Stickman', UserPlus)
                    }
                  />
                </div>
              )}

              {activeDrawer === 'weapons' && (
                <div className="grid gap-3 sm:grid-cols-3">
                  {WEAPON_ORDER.map((weaponId) => {
                    const weapon = WEAPONS[weaponId];
                    return (
                      <SpawnTile
                        key={weaponId}
                        icon={Crosshair}
                        label={weapon.label}
                        detail={`${weapon.firearmClass} · ${weapon.damage} dmg`}
                        onPointerDown={(event) =>
                          startSpawnDrag(
                            event,
                            WEAPON_OBJECT_KIND[weaponId],
                            weapon.label,
                            Crosshair,
                            weaponId,
                          )
                        }
                      />
                    );
                  })}
                </div>
              )}

              {activeDrawer === 'props' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <SpawnTile
                    icon={Box}
                    label="Props"
                    detail="Coming later"
                    disabled
                  />
                </div>
              )}

              {activeDrawer === 'settings' && (
                <div className="grid gap-4">
                  <div className="grid gap-3 sm:grid-cols-4">
                    <Button
                      variant={physicsRunning ? 'secondary' : 'primary'}
                      onClick={togglePhysics}
                    >
                      {physicsRunning ? (
                        <Pause size={16} />
                      ) : (
                        <Play size={16} />
                      )}
                      {physicsRunning ? 'Pause' : 'Resume'}
                    </Button>
                    <Button onClick={resetSandbox}>
                      <RotateCcw size={16} />
                      Reset
                    </Button>
                    <Button onClick={clearSandbox}>
                      <Trash2 size={16} />
                      Clear
                    </Button>
                    <Button
                      variant={fpsDebug ? 'primary' : 'ghost'}
                      onClick={toggleFpsDebug}
                    >
                      <SlidersHorizontal size={16} />
                      {fpsDebug ? 'Debug On' : 'Debug Off'}
                    </Button>
                  </div>

                  <label className="grid gap-2 rounded-xl border border-white/10 bg-white/5 px-3 py-3">
                    <span className="flex items-center justify-between gap-3 text-sm text-white/72">
                      <span className="inline-flex items-center gap-2 font-semibold text-white">
                        <Gauge size={16} />
                        Gravity
                      </span>
                      <span>{gravityScale.toFixed(2)}</span>
                    </span>
                    <input
                      className="w-full accent-amber-300"
                      type="range"
                      min="0"
                      max="1.8"
                      step="0.05"
                      value={gravityScale}
                      onChange={(event) =>
                        setGravityScale(Number(event.target.value), false)
                      }
                    />
                  </label>

                  <div className="grid gap-2 sm:grid-cols-3">
                    {(['slot-1', 'slot-2', 'slot-3'] as const).map(
                      (slot, index) => {
                        const hasScene = Boolean(savedScenes[slot]);
                        return (
                          <div
                            key={slot}
                            className="grid gap-2 rounded-xl border border-white/10 bg-white/5 p-2"
                          >
                            <p className="section-label">Slot {index + 1}</p>
                            <div className="grid grid-cols-2 gap-2">
                              <Button onClick={() => saveSlot(slot)}>
                                <Save size={15} />
                                {savedSlotPulse === slot ? 'Saved' : 'Save'}
                              </Button>
                              <Button
                                disabled={!hasScene}
                                onClick={() => loadScene(slot)}
                                className={!hasScene ? 'opacity-45' : undefined}
                              >
                                <FolderOpen size={15} />
                                Load
                              </Button>
                            </div>
                          </div>
                        );
                      },
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <div className="absolute inset-x-0 bottom-5 z-50 flex justify-center px-3">
        {toolbarCollapsed ? (
          <button
            type="button"
            aria-label="Expand tools"
            className="sandbox-toolbar-fab"
            onClick={() => setToolbarCollapsed(false)}
          >
            <ChevronUp size={20} />
          </button>
        ) : (
          <div className="sandbox-toolbar">
            {bottomCategories.map(({ id, label, icon }) => (
              <CategoryButton
                key={id}
                active={activeDrawer === id}
                icon={icon}
                label={label}
                onClick={() =>
                  setActiveDrawer((current) => (current === id ? null : id))
                }
              />
            ))}
            <button
              type="button"
              aria-label="Collapse tools"
              className="sandbox-toolbar-collapse"
              onClick={() => {
                setActiveDrawer(null);
                setToolbarCollapsed(true);
              }}
            >
              <ChevronDown size={18} />
            </button>
          </div>
        )}
      </div>

      {selectedObjectId && !activeDrawer && !toolbarCollapsed && (
        <aside className="inspector-panel">
          <ObjectInspector />
        </aside>
      )}

      {spawnDrag && (
        <div
          className="spawn-drag-ghost"
          style={{
            transform: `translate3d(${spawnDrag.x}px, ${spawnDrag.y}px, 0)`,
          }}
        >
          {(() => {
            const Icon = spawnDrag.icon;
            return <Icon size={18} />;
          })()}
          <span>{spawnDrag.label}</span>
        </div>
      )}
    </div>
  );
}
