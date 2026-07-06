import {
  Circle,
  Pause,
  Pill,
  Play,
  RotateCcw,
  Square,
  Triangle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { getAudioManager } from '@/audio/audio-manager';
import { useSandboxPhysics } from '@/physics/hooks/useSandboxPhysics';
import { Button } from '@/shared/components/ui/Button';
import { Panel } from '@/shared/components/ui/Panel';
import { useSceneStore } from '@/store/scene-store';
import { useUiStore } from '@/store/ui-store';

export function PhysicsViewport() {
  const audio = getAudioManager();
  const objects = useSceneStore((state) => state.objects);
  const balloons = useSceneStore((state) => state.balloons);
  const gravityScale = useSceneStore((state) => state.gravityScale);
  const addObject = useSceneStore((state) => state.addObject);
  const resetScene = useSceneStore((state) => state.resetScene);
  const setGravityScale = useSceneStore((state) => state.setGravityScale);

  const activeTool = useUiStore((state) => state.activeTool);
  const effectPulse = useUiStore((state) => state.effectPulse);
  const physicsRunning = useUiStore((state) => state.physicsRunning);
  const selectObject = useUiStore((state) => state.selectObject);
  const togglePhysics = useUiStore((state) => state.togglePhysics);

  // Camera shake state
  const [shakeOffset, setShakeOffset] = useState({ x: 0, y: 0 });
  const shakeRef = useRef<{
    active: boolean;
    intensity: number;
    endTime: number;
    duration: number;
    offsetX: number;
    offsetY: number;
    velocityX: number;
    velocityY: number;
  }>({
    active: false,
    intensity: 0,
    endTime: 0,
    duration: 0,
    offsetX: 0,
    offsetY: 0,
    velocityX: 0,
    velocityY: 0,
  });

  // Screen flash state
  const [flashOpacity, setFlashOpacity] = useState(0);
  const [masterVolume, setMasterVolumeState] = useState(audio.masterVolume);
  const [effectsVolume, setEffectsVolumeState] = useState(audio.effectsVolume);
  const [uiVolume, setUiVolumeState] = useState(audio.uiVolume);
  const [muted, setMuted] = useState(audio.muted);

  const handleShake = useCallback((intensity: number, duration: number) => {
    const now = Date.now();
    shakeRef.current = {
      active: true,
      intensity: Math.max(shakeRef.current.intensity, intensity),
      endTime: now + duration,
      duration,
      offsetX: shakeRef.current.offsetX,
      offsetY: shakeRef.current.offsetY,
      velocityX:
        shakeRef.current.velocityX + (Math.random() - 0.5) * intensity * 0.35,
      velocityY: shakeRef.current.velocityY - intensity * 0.28,
    };
  }, []);

  const handleFlash = useCallback(() => {
    setFlashOpacity(0.6);
    setTimeout(() => setFlashOpacity(0), 150);
  }, []);

  const setMasterVolume = useCallback(
    (value: number) => {
      audio.setMasterVolume(value);
      setMasterVolumeState(audio.masterVolume);
    },
    [audio],
  );

  const setEffectsVolume = useCallback(
    (value: number) => {
      audio.setEffectsVolume(value);
      setEffectsVolumeState(audio.effectsVolume);
    },
    [audio],
  );

  const setUiVolume = useCallback(
    (value: number) => {
      audio.setUiVolume(value);
      setUiVolumeState(audio.uiVolume);
    },
    [audio],
  );

  const toggleMute = useCallback(() => {
    audio.toggleMute();
    setMuted(audio.muted);
  }, [audio]);

  // Run shake animation in rAF
  useEffect(() => {
    let frame: number;
    const animate = () => {
      const shake = shakeRef.current;
      const now = Date.now();
      if (shake.active) {
        if (now > shake.endTime) {
          shakeRef.current.active = false;
          shakeRef.current.offsetX = 0;
          shakeRef.current.offsetY = 0;
          shakeRef.current.velocityX = 0;
          shakeRef.current.velocityY = 0;
          setShakeOffset({ x: 0, y: 0 });
        } else {
          const remaining = Math.max(0, shake.endTime - now);
          const decay = Math.min(1, remaining / Math.max(1, shake.duration));
          const spring = 0.18;
          const damping = 0.78;
          const impulseX =
            (Math.random() - 0.5) * shake.intensity * 0.12 * decay;
          const impulseY =
            (Math.random() - 0.5) * shake.intensity * 0.09 * decay;
          shake.velocityX += -shake.offsetX * spring + impulseX;
          shake.velocityY += -shake.offsetY * spring + impulseY;
          shake.velocityX *= damping;
          shake.velocityY *= damping;
          shake.offsetX += shake.velocityX;
          shake.offsetY += shake.velocityY;
          setShakeOffset({
            x: shake.offsetX,
            y: shake.offsetY,
          });
        }
      }
      frame = requestAnimationFrame(animate);
    };
    frame = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(frame);
  }, []);

  const { hostRef } = useSandboxPhysics({
    activeTool,
    effectPulse,
    enabled: physicsRunning,
    gravityScale,
    objects,
    balloons,
    selectObject,
    onShake: handleShake,
    onFlash: handleFlash,
  });

  return (
    <div className="grid h-full min-h-0 gap-4 p-4 lg:grid-cols-[minmax(0,1fr)_19rem]">
      <Panel className="relative h-full min-h-[40rem] overflow-hidden p-0">
        <div className="absolute inset-0 bg-[linear-gradient(rgba(122,140,168,0.12)_1px,transparent_1px),linear-gradient(90deg,rgba(122,140,168,0.12)_1px,transparent_1px)] bg-[size:40px_40px]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,rgba(95,111,255,0.1),transparent_28%)]" />

        {/* Camera shake wrapper */}
        <div
          className="relative h-full min-h-[40rem] overflow-hidden transition-transform"
          style={{
            transform: `translate(${shakeOffset.x}px, ${shakeOffset.y}px)`,
          }}
        >
          <div
            ref={hostRef}
            className="relative h-full min-h-[40rem] overflow-hidden"
          />
        </div>

        {/* Screen flash overlay */}
        <div
          className="pointer-events-none absolute inset-0 z-30 transition-opacity duration-150"
          style={{
            backgroundColor: 'rgba(255, 247, 237, 0.8)',
            opacity: flashOpacity,
          }}
        />
      </Panel>
      <Panel className="panel-grid h-full content-start">
        <div>
          <p className="section-label">Realism First</p>
          <h2 className="text-primary mt-2 text-lg font-semibold">
            Physics laboratory
          </h2>
          <p className="text-secondary mt-2 text-sm">
            Every interaction should read as believable mass, drag, momentum,
            collision, and aftermath.
          </p>
        </div>
        <div className="border-border rounded-2xl border bg-slate-50/70 px-3 py-3">
          <div className="text-secondary mb-2 flex items-center justify-between text-sm">
            <span>Gravity</span>
            <span>{gravityScale.toFixed(2)}</span>
          </div>
          <input
            aria-label="Gravity"
            className="w-full accent-indigo-500"
            type="range"
            min="0"
            max="1.5"
            step="0.05"
            value={gravityScale}
            onChange={(event) => setGravityScale(Number(event.target.value))}
          />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => addObject('rectangle')}>
            <Square size={16} />
            Box
          </Button>
          <Button onClick={() => addObject('circle')}>
            <Circle size={16} />
            Ball
          </Button>
          <Button onClick={() => addObject('triangle')}>
            <Triangle size={16} />
            Triangle
          </Button>
          <Button onClick={() => addObject('pill')}>
            <Pill size={16} />
            Pill
          </Button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={togglePhysics}>
            {physicsRunning ? <Pause size={16} /> : <Play size={16} />}
            {physicsRunning ? 'Pause' : 'Resume'}
          </Button>
          <Button onClick={resetScene}>
            <RotateCcw size={16} />
            Reset
          </Button>
        </div>
        <div className="border-border text-secondary rounded-2xl border bg-slate-50/70 px-3 py-2.5 text-sm">
          {`Tool: ${activeTool}`}
        </div>

        <div className="border-border rounded-2xl border bg-slate-50/70 px-3 py-3">
          <div className="mb-3 flex items-center justify-between">
            <p className="text-primary text-sm font-medium">Audio</p>
            <Button className="px-2 py-1 text-xs" onClick={toggleMute}>
              {muted ? 'Unmute' : 'Mute'}
            </Button>
          </div>
          <div className="text-secondary space-y-3 text-sm">
            <label className="block">
              <div className="mb-1 flex items-center justify-between">
                <span>Master</span>
                <span>{Math.round(masterVolume * 100)}%</span>
              </div>
              <input
                aria-label="Master volume"
                className="w-full accent-indigo-500"
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={masterVolume}
                onChange={(event) =>
                  setMasterVolume(Number(event.target.value))
                }
              />
            </label>
            <label className="block">
              <div className="mb-1 flex items-center justify-between">
                <span>Effects</span>
                <span>{Math.round(effectsVolume * 100)}%</span>
              </div>
              <input
                aria-label="Effects volume"
                className="w-full accent-indigo-500"
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={effectsVolume}
                onChange={(event) =>
                  setEffectsVolume(Number(event.target.value))
                }
              />
            </label>
            <label className="block">
              <div className="mb-1 flex items-center justify-between">
                <span>UI</span>
                <span>{Math.round(uiVolume * 100)}%</span>
              </div>
              <input
                aria-label="UI volume"
                className="w-full accent-indigo-500"
                type="range"
                min="0"
                max="1"
                step="0.01"
                value={uiVolume}
                onChange={(event) => setUiVolume(Number(event.target.value))}
              />
            </label>
          </div>
        </div>
      </Panel>
    </div>
  );
}
