import {
  Bodies,
  Body,
  Composite,
  Engine,
  Events,
  Mouse,
  MouseConstraint,
  Query,
  Render,
  Runner,
  Vector,
  type Body as MatterBody,
} from 'matter-js';
import { useEffect, useRef } from 'react';
import { drawBombs } from '@/physics/lib/bomb-effects';
import { applyFanForces, drawFans } from '@/physics/lib/fan-effects';
import {
  getAirResistanceForKind,
  getDistanceFalloff,
  getMassResponse,
} from '@/physics/lib/material-response';
import {
  createHammerFragments,
  createDestructionFragments,
  createObject,
  useSceneStore,
  type SceneObject,
  type BalloonData,
} from '@/store/scene-store';
import type { ActiveTool, EffectPulse } from '@/store/ui-store';
import { getAudioManager } from '@/audio/audio-manager';

import {
  type TornadoInstance,
  createTornado,
  applyTornadoForces,
  updateTornado,
  drawTornado,
  isTornadoDead,
  startTornadoFade,
  destroyTornado,
} from '@/features/tools/tornado/tornado-tool';

import {
  type MeteorInstance,
  createMeteor,
  updateMeteor,
  drawMeteor,
  applyMeteorImpact,
  isMeteorDone,
  destroyMeteor,
} from '@/features/tools/meteor/meteor-tool';

import {
  type BlackHoleInstance,
  createBlackHole,
  applyBlackHoleForces,
  updateBlackHole,
  drawBlackHole,
  isBlackHoleDead,
  startBlackHoleFade,
  destroyBlackHole,
} from '@/features/tools/blackHole/blackhole-tool';

import {
  type BalloonPopEffect,
  applyBalloonForces,
  updateBalloonPopEffects,
  drawBalloons,
  triggerBalloonPop,
  shouldAutoPop,
} from '@/features/tools/balloon/balloon-tool';

type UseSandboxPhysicsArgs = {
  activeTool: ActiveTool;
  effectPulse: { type: EffectPulse; seq: number } | null;
  enabled: boolean;
  gravityScale: number;
  objects: SceneObject[];
  balloons: BalloonData[];
  selectObject: (objectId: string | null) => void;
  onShake: (intensity: number, duration: number) => void;
  onFlash: () => void;
};

type TimedEffect = {
  type: EffectPulse;
  framesLeft: number;
};

const WALL = 128;

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (ms: number) => string;
  }
}

function serializeScene(activeTool: ActiveTool) {
  const scene = useSceneStore.getState();
  const activeBalloons = scene.balloons.filter((balloon) => !balloon.popped);
  return JSON.stringify({
    coordinateSystem: 'origin: top-left, +x right, +y down',
    gravityScale: scene.gravityScale,
    activeTool,
    objectCount: scene.objects.length,
    balloonCount: activeBalloons.length,
    objects: scene.objects.map((object) => ({
      id: object.id,
      kind: object.kind,
      x: Number(object.x.toFixed(1)),
      y: Number(object.y.toFixed(1)),
      vx: Number(object.vx.toFixed(2)),
      vy: Number(object.vy.toFixed(2)),
      angle: Number(object.angle.toFixed(2)),
      mass: Number(object.mass.toFixed(2)),
      locked: object.locked,
    })),
    balloons: activeBalloons.map((balloon) => ({
      id: balloon.id,
      parentId: balloon.parentId,
      offsetX: Number(balloon.offsetX.toFixed(1)),
      offsetY: Number(balloon.offsetY.toFixed(1)),
    })),
  });
}

function buildBody(object: SceneObject): MatterBody {
  if (object.kind === 'circle' || object.kind === 'bomb') {
    const body = Bodies.circle(
      object.x,
      object.y,
      object.radius ?? object.width / 2,
      {
        restitution: object.restitution,
        friction: object.friction,
        frictionAir: getAirResistanceForKind(object.kind),
        density: object.density,
        isStatic: object.locked,
        render: {
          fillStyle:
            object.kind === 'bomb' ? 'rgba(255,255,255,0.01)' : object.fill,
          strokeStyle:
            object.kind === 'bomb' ? 'rgba(71,85,105,0.14)' : '#8c99ff',
          lineWidth: object.kind === 'bomb' ? 1 : 2,
        },
      },
    );
    body.label = object.id;
    Body.setAngle(body, object.angle);
    Body.setVelocity(body, { x: object.vx, y: object.vy });
    return body;
  }

  if (object.kind === 'triangle') {
    const body = Bodies.polygon(object.x, object.y, 3, object.width / 2, {
      restitution: object.restitution,
      friction: object.friction,
      frictionAir: getAirResistanceForKind(object.kind),
      density: object.density,
      isStatic: object.locked,
      render: {
        fillStyle: object.fill,
        strokeStyle: '#d58f3a',
        lineWidth: 2,
      },
    });
    body.label = object.id;
    Body.setAngle(body, object.angle);
    Body.setVelocity(body, { x: object.vx, y: object.vy });
    return body;
  }

  if (object.kind === 'pill') {
    const body = Bodies.rectangle(
      object.x,
      object.y,
      object.width,
      object.height,
      {
        restitution: object.restitution,
        friction: object.friction,
        frictionAir: getAirResistanceForKind(object.kind),
        density: object.density,
        isStatic: object.locked,
        chamfer: { radius: object.height / 2 },
        render: {
          fillStyle: object.fill,
          strokeStyle: '#66b3a7',
          lineWidth: 2,
        },
      },
    );
    body.label = object.id;
    Body.setAngle(body, object.angle);
    Body.setVelocity(body, { x: object.vx, y: object.vy });
    return body;
  }

  if (object.kind === 'fan') {
    const body = Bodies.circle(object.x, object.y, object.width / 2.35, {
      restitution: object.restitution,
      friction: object.friction,
      frictionAir: getAirResistanceForKind(object.kind),
      density: object.density,
      isStatic: object.locked,
      render: {
        fillStyle: 'rgba(255,255,255,0.01)',
        strokeStyle: 'rgba(148,163,184,0.18)',
        lineWidth: 1,
      },
    });
    body.label = object.id;
    Body.setAngle(body, object.angle);
    Body.setVelocity(body, { x: object.vx, y: object.vy });
    return body;
  }

  // tornado & blackhole: invisible static body used as position marker
  if (object.kind === 'tornado' || object.kind === 'blackhole') {
    const body = Bodies.circle(object.x, object.y, 2, {
      isStatic: true,
      render: { visible: false },
      collisionFilter: { mask: 0 }, // no physical collision
    });
    body.label = object.id;
    return body;
  }

  const body = Bodies.rectangle(
    object.x,
    object.y,
    object.width,
    object.height,
    {
      restitution: object.restitution,
      friction: object.friction,
      frictionAir: getAirResistanceForKind(object.kind),
      density: object.density,
      isStatic: object.locked,
      chamfer: { radius: 28 },
      render: {
        fillStyle: object.fill,
        strokeStyle: '#c4cede',
        lineWidth: 2,
      },
    },
  );
  body.label = object.id;
  Body.setAngle(body, object.angle);
  Body.setVelocity(body, { x: object.vx, y: object.vy });
  return body;
}

function blastBodies(
  bodies: MatterBody[],
  x: number,
  y: number,
  power: number,
  radius: number,
  excludedId?: string,
) {
  bodies.forEach((body) => {
    if (body.isStatic || body.label === excludedId) {
      return;
    }
    const offset = Vector.sub(body.position, { x, y });
    const distance = Math.max(Vector.magnitude(offset), 12);
    if (distance > radius) {
      return;
    }
    const direction = Vector.normalise(offset);
    const strength =
      getDistanceFalloff(distance, radius, 1.4) * power * getMassResponse(body);
    Body.applyForce(body, body.position, {
      x: direction.x * strength,
      y: direction.y * strength,
    });
  });
}

function shakeBodies(bodies: MatterBody[]) {
  bodies.forEach((body, index) => {
    if (body.isStatic) {
      return;
    }
    const horizontal = index % 2 === 0 ? 0.07 : -0.07;
    const vertical = -0.03 - Math.random() * 0.015;
    Body.applyForce(body, body.position, { x: horizontal, y: vertical });
  });
}

function isBreakableObject(object: SceneObject) {
  return (
    !object.locked &&
    !['bomb', 'fan', 'tornado', 'blackhole'].includes(object.kind)
  );
}

export function useSandboxPhysics({
  activeTool,
  effectPulse,
  enabled,
  gravityScale,
  objects,
  balloons,
  selectObject,
  onShake,
  onFlash,
}: UseSandboxPhysicsArgs) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const renderRef = useRef<Render | null>(null);
  const runnerRef = useRef<Runner | null>(null);
  const mouseConstraintRef = useRef<MouseConstraint | null>(null);
  const mapRef = useRef<Map<string, MatterBody>>(new Map());
  const wallRef = useRef<MatterBody[]>([]);
  const frameRef = useRef<number | null>(null);
  const fpsClockRef = useRef({ last: 0, frames: 0 });
  const activeToolRef = useRef<ActiveTool>(activeTool);
  const timedEffectRef = useRef<TimedEffect | null>(null);

  // Active tool instances
  const tornadoesRef = useRef<TornadoInstance[]>([]);
  const meteorsRef = useRef<MeteorInstance[]>([]);
  const blackHolesRef = useRef<BlackHoleInstance[]>([]);
  const balloonPopEffectsRef = useRef<BalloonPopEffect[]>([]);
  const lastTickTimeRef = useRef<number>(0);

  const audio = useRef(getAudioManager());
  void balloons;

  useEffect(() => {
    activeToolRef.current = activeTool;
    const mouseConstraint = mouseConstraintRef.current;
    if (mouseConstraint) {
      mouseConstraint.collisionFilter.mask =
        activeTool === 'grab' ? 0xffffffff : 0;
    }
  }, [activeTool]);

  useEffect(() => {
    if (!hostRef.current) {
      return;
    }

    const host = hostRef.current;
    const engine = Engine.create({
      gravity: { x: 0, y: gravityScale, scale: 0.001 },
    });
    const render = Render.create({
      element: host,
      engine,
      options: {
        width: host.clientWidth,
        height: host.clientHeight,
        background: 'transparent',
        wireframes: false,
        showAngleIndicator: false,
      },
    });
    const runner = Runner.create();
    const mouse = Mouse.create(render.canvas);
    const mouseConstraint = MouseConstraint.create(engine, {
      mouse,
      collisionFilter: {
        mask: activeToolRef.current === 'grab' ? 0xffffffff : 0,
      },
      constraint: {
        stiffness: 0.16,
        render: { visible: false },
      },
    });

    render.mouse = mouse;
    engineRef.current = engine;
    renderRef.current = render;
    runnerRef.current = runner;
    mouseConstraintRef.current = mouseConstraint;

    Render.run(render);
    Runner.run(runner, engine);
    Composite.add(engine.world, mouseConstraint);

    const bodies = mapRef.current;

    const handlePointerDown = () => {
      const point = mouseConstraint.mouse.position;
      const hit =
        Query.point(Array.from(bodies.values()), point).at(-1) ?? null;

      if (activeToolRef.current === 'grab') {
        selectObject(hit?.label ?? null);
        return;
      }

      if (activeToolRef.current === 'hammer' && hit) {
        const scene = useSceneStore.getState();
        const target = scene.objects.find((object) => object.id === hit.label);

        if (!target) {
          return;
        }

        audio.current.play('hammer-impact');

        const fragments = createHammerFragments(target);
        if (fragments.length > 0) {
          selectObject(null);
          scene.updateObjects(
            scene.objects.flatMap((object) =>
              object.id === target.id ? fragments : [object],
            ),
          );
          return;
        }

        selectObject(hit.label);
        Body.applyForce(hit, hit.position, { x: 0, y: -0.24 });
        Body.setAngularVelocity(hit, hit.angularVelocity + 0.28);
      }

      // Tornado: spawn at click position
      if (activeToolRef.current === 'tornado') {
        const tornado = createTornado(point.x, point.y, audio.current);
        tornado.whirlSound = audio.current.startLoop('tornado-wind');
        tornadoesRef.current.push(tornado);
        const scene = useSceneStore.getState();
        const marker = createObject('tornado', 0, point.x, point.y);
        scene.addSceneObject({ ...marker, id: tornado.id });
      }

      // Meteor: spawn above click position
      if (activeToolRef.current === 'meteor') {
        const targetY = point.y;
        const meteor = createMeteor(point.x, targetY, audio.current);
        meteorsRef.current.push(meteor);
      }

      // Black hole: spawn at click position
      if (activeToolRef.current === 'blackhole') {
        const blackHole = createBlackHole(point.x, point.y, audio.current);
        blackHole.ambientSound = audio.current.startLoop('blackhole-ambient');
        blackHolesRef.current.push(blackHole);
        const scene = useSceneStore.getState();
        const marker = createObject('blackhole', 0, point.x, point.y);
        scene.addSceneObject({ ...marker, id: blackHole.id });
      }

      // Balloon: attach to clicked object
      if (activeToolRef.current === 'balloon' && hit) {
        const scene = useSceneStore.getState();
        audio.current.play('balloon-inflate');
        scene.addBalloon(hit.label);
      }
    };

    // Right-click: pop balloon on the clicked object
    const handleContextMenu = (e: MouseEvent) => {
      if (activeToolRef.current !== 'balloon') return;
      e.preventDefault();
      const point = { x: e.offsetX, y: e.offsetY };
      const hit =
        Query.point(Array.from(bodies.values()), point).at(-1) ?? null;
      if (!hit) return;
      const scene = useSceneStore.getState();
      const balloonOnBody = scene.balloons.find(
        (b) => b.parentId === hit.label && !b.popped,
      );
      if (balloonOnBody) {
        const popEffect = triggerBalloonPop(
          balloonOnBody,
          bodies,
          audio.current,
        );
        if (popEffect) {
          balloonPopEffectsRef.current.push(popEffect);
          scene.popBalloon(balloonOnBody.id);
        }
      }
    };

    Events.on(mouseConstraint, 'mousedown', handlePointerDown);
    render.canvas.addEventListener('contextmenu', handleContextMenu);

    const handleAfterRender = () => {
      const scene = useSceneStore.getState();
      const now = performance.now();

      const fanBodies = scene.objects
        .filter((object) => object.kind === 'fan')
        .map((object) => bodies.get(object.id))
        .filter((body): body is MatterBody => Boolean(body));
      const bombs = scene.objects
        .filter((object) => object.kind === 'bomb')
        .map((object) => {
          const body = bodies.get(object.id);
          return body ? { object, body } : null;
        })
        .filter((entry): entry is { object: SceneObject; body: MatterBody } =>
          Boolean(entry),
        );

      if (fanBodies.length > 0) {
        drawFans(render, fanBodies, now);
      }
      if (bombs.length > 0) {
        drawBombs(render, bombs, now);
      }

      // Draw tornadoes
      tornadoesRef.current.forEach((t) => drawTornado(render, t, now));

      // Draw meteors
      meteorsRef.current.forEach((m) => drawMeteor(render, m, now));

      // Draw black holes
      blackHolesRef.current.forEach((bh) => drawBlackHole(render, bh, now));

      // Draw balloons
      if (scene.balloons.length > 0) {
        drawBalloons(
          render,
          scene.balloons,
          bodies,
          now,
          balloonPopEffectsRef.current,
        );
      }
    };

    Events.on(render, 'afterRender', handleAfterRender);

    return () => {
      Events.off(mouseConstraint, 'mousedown', handlePointerDown);
      render.canvas.removeEventListener('contextmenu', handleContextMenu);
      Events.off(render, 'afterRender', handleAfterRender);
      if (frameRef.current) {
        cancelAnimationFrame(frameRef.current);
      }
      Render.stop(render);
      Runner.stop(runner);
      Composite.clear(engine.world, false);
      Engine.clear(engine);
      render.canvas.remove();
      render.textures = {};
      bodies.clear();
      wallRef.current = [];
      engineRef.current = null;
      renderRef.current = null;
      runnerRef.current = null;
      mouseConstraintRef.current = null;

      // Cleanup tool instances
      tornadoesRef.current.forEach(destroyTornado);
      tornadoesRef.current = [];
      meteorsRef.current.forEach(destroyMeteor);
      meteorsRef.current = [];
      blackHolesRef.current.forEach(destroyBlackHole);
      blackHolesRef.current = [];
    };
  }, [gravityScale, selectObject, onShake, onFlash]);

  useEffect(() => {
    if (!engineRef.current || !renderRef.current || !hostRef.current) {
      return;
    }

    const width = hostRef.current.clientWidth;
    const height = hostRef.current.clientHeight;
    const render = renderRef.current;
    const engine = engineRef.current;

    render.canvas.width = width;
    render.canvas.height = height;
    render.options.width = width;
    render.options.height = height;
    render.bounds.max.x = width;
    render.bounds.max.y = height;

    wallRef.current.forEach((wall) => Composite.remove(engine.world, wall));
    wallRef.current = [
      Bodies.rectangle(width / 2, height + WALL / 2, width, WALL, {
        isStatic: true,
      }),
      Bodies.rectangle(width / 2, -WALL / 2, width, WALL, { isStatic: true }),
      Bodies.rectangle(-WALL / 2, height / 2, WALL, height * 2, {
        isStatic: true,
      }),
      Bodies.rectangle(width + WALL / 2, height / 2, WALL, height * 2, {
        isStatic: true,
      }),
    ];
    Composite.add(engine.world, wallRef.current);
  }, [gravityScale]);

  useEffect(() => {
    if (!engineRef.current) {
      return;
    }

    const engine = engineRef.current;
    const map = mapRef.current;
    const ids = new Set(objects.map((object) => object.id));

    map.forEach((body, id) => {
      if (!ids.has(id)) {
        Composite.remove(engine.world, body);
        map.delete(id);
      }
    });

    objects.forEach((object) => {
      const body = map.get(object.id);
      if (body) {
        body.restitution = object.restitution;
        body.friction = object.friction;
        body.frictionAir = getAirResistanceForKind(object.kind);
        body.render.fillStyle = object.fill;
        Body.setStatic(body, object.locked);
        return;
      }

      const nextBody = buildBody(object);
      map.set(object.id, nextBody);
      Composite.add(engine.world, nextBody);
    });
  }, [objects]);

  useEffect(() => {
    if (!engineRef.current) {
      return;
    }

    engineRef.current.gravity.y = gravityScale;
  }, [gravityScale]);

  useEffect(() => {
    if (!runnerRef.current) {
      return;
    }

    runnerRef.current.enabled = enabled;
  }, [enabled]);

  useEffect(() => {
    if (!effectPulse) {
      return;
    }

    timedEffectRef.current = {
      type: effectPulse.type,
      framesLeft: effectPulse.type === 'quake' ? 10 : 1,
    };
  }, [effectPulse]);

  useEffect(() => {
    window.render_game_to_text = () => serializeScene(activeToolRef.current);
    window.advanceTime = (ms: number) => {
      const engine = engineRef.current;
      const runner = runnerRef.current;
      if (!engine) {
        return serializeScene(activeToolRef.current);
      }

      const steps = Math.max(1, Math.round(ms / (1000 / 60)));
      const stepMs = ms / steps;
      const wasEnabled = runner?.enabled ?? false;
      if (runner) {
        runner.enabled = false;
      }

      for (let index = 0; index < steps; index += 1) {
        Engine.update(engine, stepMs);
      }

      if (runner) {
        runner.enabled = wasEnabled;
      }

      return serializeScene(activeToolRef.current);
    };

    return () => {
      delete window.render_game_to_text;
      delete window.advanceTime;
    };
  }, []);

  // Main physics tick
  useEffect(() => {
    const tick = (time: number) => {
      const dt = lastTickTimeRef.current
        ? Math.min((time - lastTickTimeRef.current) / 1000, 0.05)
        : 0.016;
      lastTickTimeRef.current = time;

      const state = useSceneStore.getState();
      const timedEffect = timedEffectRef.current;
      const allBodies = Array.from(mapRef.current.values());
      const fanBodies = state.objects
        .filter((object) => object.kind === 'fan')
        .map((object) => mapRef.current.get(object.id))
        .filter((body): body is MatterBody => Boolean(body));
      const now = Date.now();
      const replacementFragments = new Map<string, SceneObject[]>();
      const removedObjectIds = new Set<string>();

      // Fan forces
      if (fanBodies.length > 0) {
        applyFanForces(fanBodies, allBodies);
      }

      // Bomb explosions
      const nextObjects = state.objects.filter((object) => {
        if (
          object.kind !== 'bomb' ||
          !object.armedAt ||
          now - object.armedAt < 2000
        ) {
          return true;
        }
        blastBodies(allBodies, object.x, object.y, 0.58, 420, object.id);
        state.objects.forEach((candidate) => {
          if (candidate.id === object.id || !isBreakableObject(candidate)) {
            return;
          }
          const distance = Vector.magnitude(
            Vector.sub(
              { x: candidate.x, y: candidate.y },
              { x: object.x, y: object.y },
            ),
          );
          if (distance > 210) {
            return;
          }
          const fragments = createDestructionFragments(candidate);
          if (fragments.length === 0) {
            removedObjectIds.add(candidate.id);
            return;
          }
          replacementFragments.set(candidate.id, fragments);
        });
        audio.current.play('bomb-explosion');
        onShake(8, 300);
        onFlash();
        return false;
      });

      // Quake / shake effect
      if (timedEffect) {
        if (timedEffect.type === 'quake') {
          shakeBodies(allBodies);
          audio.current.play('quake-rumble');
        }
        timedEffect.framesLeft -= 1;
        if (timedEffect.framesLeft <= 0) {
          timedEffectRef.current = null;
        }
      }

      // ── Tornado updates ──
      tornadoesRef.current.forEach((tornado) => {
        updateTornado(tornado, dt, now);
        applyTornadoForces(tornado, allBodies);
      });

      // Auto-fade tornadoes after 8 seconds
      tornadoesRef.current = tornadoesRef.current.filter((t) => {
        if (isTornadoDead(t)) {
          destroyTornado(t);
          const scene = useSceneStore.getState();
          scene.removeObject(t.id);
          return false;
        }
        if (!t.fadingOut && now - t.createdAt > 8000) {
          startTornadoFade(t);
        }
        return true;
      });

      // ── Meteor updates ──
      meteorsRef.current.forEach((meteor) => {
        const { shake, flash } = updateMeteor(meteor, dt, now, audio.current);
        if (meteor.state === 'impact') {
          applyMeteorImpact(meteor, allBodies, audio.current);
        }
        if (shake) {
          onShake(shake.intensity, shake.duration);
        }
        if (flash) {
          onFlash();
        }
      });

      meteorsRef.current = meteorsRef.current.filter((m) => {
        if (isMeteorDone(m)) {
          destroyMeteor(m);
          return false;
        }
        return true;
      });

      // ── Black hole updates ──
      blackHolesRef.current.forEach((bh) => {
        updateBlackHole(bh, dt, now);
        const destroyed = applyBlackHoleForces(bh, allBodies, audio.current);
        destroyed.forEach((id) => {
          if (id) {
            const target = state.objects.find((object) => object.id === id);
            if (target) {
              const fragments = createDestructionFragments(target).map(
                (fragment) => ({
                  ...fragment,
                  x: fragment.x * 0.65 + bh.x * 0.35,
                  y: fragment.y * 0.65 + bh.y * 0.35,
                  vx: fragment.vx * 0.45,
                  vy: fragment.vy * 0.45,
                }),
              );
              if (fragments.length > 0) {
                replacementFragments.set(id, fragments);
              } else {
                removedObjectIds.add(id);
              }
            } else {
              removedObjectIds.add(id);
            }
            const body = mapRef.current.get(id);
            if (body && engineRef.current) {
              Composite.remove(engineRef.current.world, body);
              mapRef.current.delete(id);
            }
          }
        });
      });

      blackHolesRef.current = blackHolesRef.current.filter((bh) => {
        if (!bh.fadingOut && now - bh.createdAt > 10000) {
          startBlackHoleFade(bh);
        }
        if (isBlackHoleDead(bh)) {
          destroyBlackHole(bh);
          const scene = useSceneStore.getState();
          scene.removeObject(bh.id);
          return false;
        }
        return true;
      });

      // ── Balloon forces ──
      if (state.balloons.length > 0) {
        applyBalloonForces(state.balloons, mapRef.current, dt, now);

        // Check for auto-pop (too high)
        state.balloons.forEach((b) => {
          if (shouldAutoPop(b, mapRef.current)) {
            const popEffect = triggerBalloonPop(
              b,
              mapRef.current,
              audio.current,
            );
            if (popEffect) {
              balloonPopEffectsRef.current.push(popEffect);
              state.popBalloon(b.id);
            }
          }
        });
      }

      // ── Balloon pop effects ──
      balloonPopEffectsRef.current = updateBalloonPopEffects(
        balloonPopEffectsRef.current,
        dt,
      );

      // ── Sync body positions back to store ──
      state.updateObjects(
        nextObjects.flatMap((object) => {
          if (removedObjectIds.has(object.id)) {
            return [];
          }

          const fragments = replacementFragments.get(object.id);
          if (fragments) {
            return fragments;
          }

          const body = mapRef.current.get(object.id);
          if (
            !body ||
            object.kind === 'tornado' ||
            object.kind === 'blackhole'
          ) {
            return object;
          }

          return {
            ...object,
            x: Number(body.position.x.toFixed(2)),
            y: Number(body.position.y.toFixed(2)),
            angle: Number(body.angle.toFixed(3)),
            vx: Number(body.velocity.x.toFixed(2)),
            vy: Number(body.velocity.y.toFixed(2)),
            mass: Number(body.mass.toFixed(2)),
          };
        }),
      );

      // FPS tracking
      const fpsClock = fpsClockRef.current;
      if (fpsClock.last === 0) {
        fpsClock.last = time;
      }
      fpsClock.frames += 1;
      if (time - fpsClock.last >= 500) {
        fpsClock.last = time;
        fpsClock.frames = 0;
      }

      frameRef.current = requestAnimationFrame(tick);
    };

    frameRef.current = requestAnimationFrame(tick);

    return () => {
      const frame = frameRef.current;
      if (frame) {
        cancelAnimationFrame(frame);
      }
    };
  }, [onShake, onFlash]);

  return { hostRef };
}
