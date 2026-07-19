import {
  Bodies,
  Body,
  Composite,
  Constraint,
  Engine,
  Events,
  Mouse,
  Query,
  Render,
  Runner,
  Vector,
  type Body as MatterBody,
} from 'matter-js';
import { useEffect, useRef, type MutableRefObject } from 'react';
import { getAirResistanceForKind } from '@/physics/lib/material-response';
import {
  DUMMY_PART_LABEL,
  findObjectForBodyLabel,
} from '@/physics/lib/body-labels';
import {
  clampVector,
  findInteractableTarget,
  getCanvasPoint,
  wakeAndStabilizeBody,
  type HeldObject,
  type InteractableTarget,
} from '@/physics/lib/interaction';
import { serializeScene } from '@/physics/lib/scene-serialization';
import { WEAPONS } from '@/game/weapons';
import { useSceneStore, type SceneObject } from '@/store/scene-store';
import { useGameStore } from '@/store/game-store';
import { useUiStore, type EffectPulse } from '@/store/ui-store';
import { getAudioManager, type AudioManager } from '@/audio/audio-manager';
import type {
  BodyPartId,
  WeaponDefinition,
  WeaponId,
  ShotOutcome,
} from '@/game/game-types';

type GunshotTrace = {
  id: string;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  createdAt: number;
  duration: number;
};

type BulletProjectile = {
  id: string;
  x: number;
  y: number;
  prevX: number;
  prevY: number;
  vx: number;
  vy: number;
  startX: number;
  startY: number;
  maxDistance: number;
  distanceTravelled: number;
  direction: Vector;
  weapon: WeaponDefinition;
  createdAt: number;
  resolved: boolean;
};

type MuzzleFlash = {
  id: string;
  x: number;
  y: number;
  angle: number;
  createdAt: number;
  duration: number;
};

type ImpactBurst = {
  id: string;
  x: number;
  y: number;
  radius: number;
  color: string;
  createdAt: number;
  duration: number;
};

type BloodParticle = {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  createdAt: number;
  duration: number;
};

type BloodDecal = {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  angle: number;
  alpha: number;
  createdAt: number;
};

type BleedEmitter = {
  id: string;
  bodyLabel: string;
  intensity: number;
  createdAt: number;
  duration: number;
  lastDropAt: number;
};

type ShellCasing = {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  createdAt: number;
  duration: number;
};

type SmokeParticle = {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  createdAt: number;
  duration: number;
};

type CinematicImpulse = {
  id: string;
  x: number;
  y: number;
  createdAt: number;
  duration: number;
};

type FloatingScoreText = {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  createdAt: number;
  duration: number;
};

type ShotResult = {
  muzzle: Vector;
  impact: Vector;
  direction: Vector;
  outcome: ShotOutcome;
  hitObjectId: string | null;
  hitBodyLabel: string | null;
  damage: number;
  weapon: WeaponDefinition;
  bodyPart: BodyPartId | null;
  detached: boolean;
  headshot: boolean;
};

type DummyPartName =
  | 'torso'
  | 'head'
  | 'leftUpperArm'
  | 'rightUpperArm'
  | 'leftLowerArm'
  | 'rightLowerArm'
  | 'leftUpperLeg'
  | 'rightUpperLeg'
  | 'leftLowerLeg'
  | 'rightLowerLeg';

type DummyRig = {
  parentId: string;
  bodies: Map<DummyPartName, MatterBody>;
  constraints: Constraint[];
};

type BodyPartRuntime = {
  hp: number;
  maxHp: number;
  detached: boolean;
};

type HumanoidRuntime = {
  parentId: string;
  parts: Map<DummyPartName, BodyPartRuntime>;
};

type UseSandboxPhysicsArgs = {
  effectPulse: { type: EffectPulse; seq: number } | null;
  enabled: boolean;
  gravityScale: number;
  objects: SceneObject[];
  selectObject: (objectId: string | null) => void;
  onShake: (intensity: number, duration: number) => void;
  onFlash: () => void;
};

type TimedEffect = {
  type: EffectPulse;
  framesLeft: number;
};

const WALL = 128;
const HELD_BODY_LERP = 0.42;
const HELD_MAX_SPEED = 30;

const PRESENTATION_ENABLED = true;
const MAX_BULLETS = 80;
const MAX_BLOOD_PARTICLES = 420;
const MAX_BLOOD_DECALS = 160;
const MAX_SMOKE_PARTICLES = 90;
const MAX_SHELLS = 70;
const MAX_FLOATING_TEXTS = 14;
const MAX_IMPACT_BURSTS = 60;
const SILENT_AUDIO: AudioManager = {
  play() {},
  startLoop() {
    return { stop() {}, setIntensity() {} };
  },
  setMasterVolume() {},
  setEffectsVolume() {},
  setUiVolume() {},
  toggleMute() {},
  masterVolume: 0,
  effectsVolume: 0,
  uiVolume: 0,
  muted: true,
};

declare global {
  interface Window {
    render_game_to_text?: () => string;
    advanceTime?: (ms: number) => string;
  }
}

function isWeaponObjectKind(kind: SceneObject['kind']) {
  return kind === 'colt' || kind === 'shotgun' || kind === 'sniper';
}

function getWeaponIdForObjectKind(kind: SceneObject['kind']): WeaponId | null {
  if (kind === 'colt') return 'colt_1911';
  if (kind === 'shotgun') return 'pump_shotgun';
  if (kind === 'sniper') return 'sniper_rifle';
  return null;
}

function getWeaponMuzzle(body: MatterBody, object: SceneObject) {
  const forward = Vector.rotate({ x: 1, y: 0 }, body.angle);
  const muzzleOffset =
    object.width / 2 +
    (object.kind === 'sniper' ? 18 : object.kind === 'shotgun' ? 12 : 10);
  return Vector.add(body.position, Vector.mult(forward, muzzleOffset));
}

function aimWeaponAtPoint(body: MatterBody, point: Vector) {
  const angle = Math.atan2(
    point.y - body.position.y,
    point.x - body.position.x,
  );
  Body.setAngle(body, angle);
  Body.setAngularVelocity(body, 0);
}

function makeDummyPartLabel(parentId: string, part: DummyPartName) {
  return `${parentId}${DUMMY_PART_LABEL}${part}`;
}

function getDummyPartNameFromLabel(label: string): DummyPartName {
  const separatorIndex = label.indexOf(DUMMY_PART_LABEL);
  return separatorIndex === -1
    ? 'torso'
    : (label.slice(separatorIndex + DUMMY_PART_LABEL.length) as DummyPartName);
}

function toScoreBodyPart(part: DummyPartName): BodyPartId {
  if (part === 'head') return 'head';
  if (part === 'torso') return 'torso';
  if (part === 'leftUpperArm' || part === 'rightUpperArm') return 'upperArm';
  if (part === 'leftLowerArm' || part === 'rightLowerArm') return 'forearm';
  return 'leg';
}

function createHumanoidRuntime(parentId: string): HumanoidRuntime {
  const hpByPart: Record<DummyPartName, number> = {
    torso: 135,
    head: 62,
    leftUpperArm: 54,
    rightUpperArm: 54,
    leftLowerArm: 42,
    rightLowerArm: 42,
    leftUpperLeg: 78,
    rightUpperLeg: 78,
    leftLowerLeg: 58,
    rightLowerLeg: 58,
  };

  return {
    parentId,
    parts: new Map(
      Object.entries(hpByPart).map(([part, hp]) => [
        part as DummyPartName,
        { hp, maxHp: hp, detached: false },
      ]),
    ),
  };
}

function getDamageMultiplier(part: DummyPartName) {
  if (part === 'head') return 1.9;
  if (part === 'torso') return 1.0;
  if (part === 'leftLowerArm' || part === 'rightLowerArm') return 1.25;
  if (part === 'leftUpperArm' || part === 'rightUpperArm') return 0.9;
  if (part === 'leftLowerLeg' || part === 'rightLowerLeg') return 1.05;
  return 0.95;
}

function getDetachDamageThreshold(part: DummyPartName) {
  if (part === 'head') return 118;
  if (part === 'leftLowerArm' || part === 'rightLowerArm') return 48;
  if (part === 'leftUpperArm' || part === 'rightUpperArm') return 72;
  if (part === 'leftLowerLeg' || part === 'rightLowerLeg') return 68;
  if (part === 'leftUpperLeg' || part === 'rightUpperLeg') return 94;
  return Number.POSITIVE_INFINITY;
}

function shouldDetachPart(
  part: DummyPartName,
  weapon: WeaponDefinition,
  appliedDamage: number,
  remainingHp: number,
) {
  if (part === 'torso') return false;
  if (part === 'head' && weapon.id === 'sniper_rifle' && appliedDamage > 95)
    return true;
  if (
    weapon.id === 'pump_shotgun' &&
    appliedDamage > getDetachDamageThreshold(part) * 0.78
  )
    return true;
  return (
    remainingHp <= 0 && appliedDamage >= getDetachDamageThreshold(part) * 0.42
  );
}

function detachDummyPart(engine: Engine, rig: DummyRig, part: DummyPartName) {
  rig.constraints = rig.constraints.filter((constraint) => {
    if (
      constraint.bodyA?.label === makeDummyPartLabel(rig.parentId, part) ||
      constraint.bodyB?.label === makeDummyPartLabel(rig.parentId, part)
    ) {
      Composite.remove(engine.world, constraint);
      return false;
    }
    if (part === 'torso') return true;
    const body = rig.bodies.get(part);
    if (body && (constraint.bodyA === body || constraint.bodyB === body)) {
      Composite.remove(engine.world, constraint);
      return false;
    }
    return true;
  });
}

function buildDummyRig(object: SceneObject): DummyRig {
  const group = Body.nextGroup(true);
  const common = {
    restitution: object.restitution,
    friction: object.friction,
    frictionAir: Math.max(getAirResistanceForKind(object.kind), 0.032),
    density: object.density,
    isStatic: object.locked,
    sleepThreshold: 40,
    collisionFilter: { group },
    render: {
      fillStyle: 'rgba(0,0,0,0.01)',
      strokeStyle: 'rgba(0,0,0,0)',
      lineWidth: 0,
    },
  };
  const x = object.x;
  const y = object.y;

  const torso = Bodies.rectangle(x, y + 4, 26, 70, {
    ...common,
    chamfer: { radius: 12 },
  });
  torso.label = object.id;

  const head = Bodies.circle(x, y - 52, 16, common);
  head.label = makeDummyPartLabel(object.id, 'head');

  const leftUpperArm = Bodies.rectangle(x - 24, y - 18, 16, 42, {
    ...common,
    chamfer: { radius: 8 },
  });
  leftUpperArm.label = makeDummyPartLabel(object.id, 'leftUpperArm');

  const rightUpperArm = Bodies.rectangle(x + 24, y - 18, 16, 42, {
    ...common,
    chamfer: { radius: 8 },
  });
  rightUpperArm.label = makeDummyPartLabel(object.id, 'rightUpperArm');

  const leftLowerArm = Bodies.rectangle(x - 28, y + 18, 14, 40, {
    ...common,
    chamfer: { radius: 7 },
  });
  leftLowerArm.label = makeDummyPartLabel(object.id, 'leftLowerArm');

  const rightLowerArm = Bodies.rectangle(x + 28, y + 18, 14, 40, {
    ...common,
    chamfer: { radius: 7 },
  });
  rightLowerArm.label = makeDummyPartLabel(object.id, 'rightLowerArm');

  const leftUpperLeg = Bodies.rectangle(x - 10, y + 52, 18, 46, {
    ...common,
    chamfer: { radius: 8 },
  });
  leftUpperLeg.label = makeDummyPartLabel(object.id, 'leftUpperLeg');

  const rightUpperLeg = Bodies.rectangle(x + 10, y + 52, 18, 46, {
    ...common,
    chamfer: { radius: 8 },
  });
  rightUpperLeg.label = makeDummyPartLabel(object.id, 'rightUpperLeg');

  const leftLowerLeg = Bodies.rectangle(x - 10, y + 94, 16, 46, {
    ...common,
    chamfer: { radius: 8 },
  });
  leftLowerLeg.label = makeDummyPartLabel(object.id, 'leftLowerLeg');

  const rightLowerLeg = Bodies.rectangle(x + 10, y + 94, 16, 46, {
    ...common,
    chamfer: { radius: 8 },
  });
  rightLowerLeg.label = makeDummyPartLabel(object.id, 'rightLowerLeg');

  const bodies = new Map<DummyPartName, MatterBody>([
    ['torso', torso],
    ['head', head],
    ['leftUpperArm', leftUpperArm],
    ['rightUpperArm', rightUpperArm],
    ['leftLowerArm', leftLowerArm],
    ['rightLowerArm', rightLowerArm],
    ['leftUpperLeg', leftUpperLeg],
    ['rightUpperLeg', rightUpperLeg],
    ['leftLowerLeg', leftLowerLeg],
    ['rightLowerLeg', rightLowerLeg],
  ]);

  const link = (
    bodyA: MatterBody,
    pointA: Vector,
    bodyB: MatterBody,
    pointB: Vector,
    stiffness = 0.9,
    damping = 0.18,
  ) =>
    Constraint.create({
      bodyA,
      pointA,
      bodyB,
      pointB,
      length: 0,
      stiffness,
      damping,
      render: { visible: false },
    });

  const constraints = [
    link(torso, { x: 0, y: -36 }, head, { x: 0, y: 14 }, 0.92, 0.22),
    link(torso, { x: -14, y: -24 }, leftUpperArm, { x: 0, y: -18 }, 0.88, 0.18),
    link(torso, { x: 14, y: -24 }, rightUpperArm, { x: 0, y: -18 }, 0.88, 0.18),
    link(
      leftUpperArm,
      { x: 0, y: 18 },
      leftLowerArm,
      { x: 0, y: -18 },
      0.84,
      0.18,
    ),
    link(
      rightUpperArm,
      { x: 0, y: 18 },
      rightLowerArm,
      { x: 0, y: -18 },
      0.84,
      0.18,
    ),
    link(torso, { x: -8, y: 32 }, leftUpperLeg, { x: 0, y: -20 }, 0.92, 0.14),
    link(torso, { x: 8, y: 32 }, rightUpperLeg, { x: 0, y: -20 }, 0.92, 0.14),
    link(
      leftUpperLeg,
      { x: 0, y: 20 },
      leftLowerLeg,
      { x: 0, y: -20 },
      0.9,
      0.12,
    ),
    link(
      rightUpperLeg,
      { x: 0, y: 20 },
      rightLowerLeg,
      { x: 0, y: -20 },
      0.9,
      0.12,
    ),
  ];

  const velocity = { x: object.vx, y: object.vy };
  bodies.forEach((body) => {
    Body.setAngle(body, object.angle);
    Body.setVelocity(body, velocity);
  });

  return {
    parentId: object.id,
    bodies,
    constraints,
  };
}

function applyDummyRigProperties(rig: DummyRig, object: SceneObject) {
  rig.bodies.forEach((body) => {
    body.restitution = object.restitution;
    body.friction = object.friction;
    body.frictionAir = getAirResistanceForKind(object.kind);
    body.render.fillStyle = 'rgba(0,0,0,0)';
    body.render.strokeStyle = 'rgba(0,0,0,0)';
    Body.setDensity(body, object.density);
    Body.setStatic(body, object.locked);
  });
}

function removeDummyRig(
  engine: Engine,
  rig: DummyRig,
  bodies: Map<string, MatterBody>,
) {
  rig.constraints.forEach((constraint) =>
    Composite.remove(engine.world, constraint),
  );
  rig.bodies.forEach((body) => {
    Composite.remove(engine.world, body);
    bodies.delete(body.label);
  });
}

function buildBody(object: SceneObject): MatterBody {
  if (object.kind === 'dummy') {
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
          fillStyle: 'rgba(0,0,0,0.01)',
          strokeStyle: 'rgba(0,0,0,0)',
          lineWidth: 0,
        },
      },
    );
    body.label = object.id;
    Body.setAngle(body, object.angle);
    Body.setVelocity(body, { x: object.vx, y: object.vy });
    return body;
  }

  if (isWeaponObjectKind(object.kind)) {
    const chamfer = object.kind === 'colt' ? 14 : 18;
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
        chamfer: { radius: chamfer },
        render: {
          fillStyle: 'rgba(0,0,0,0.01)',
          strokeStyle: 'rgba(0,0,0,0)',
          lineWidth: 0,
        },
      },
    );
    body.label = object.id;
    Body.setAngle(body, object.angle);
    Body.setVelocity(body, { x: object.vx, y: object.vy });
    Body.setAngularVelocity(body, 0);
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

function drawDummySegment(
  ctx: CanvasRenderingContext2D,
  body: MatterBody,
  width: number,
  height: number,
  fillStyle: string,
) {
  ctx.save();
  ctx.translate(body.position.x, body.position.y);
  ctx.rotate(body.angle);
  ctx.fillStyle = fillStyle;
  ctx.beginPath();
  ctx.roundRect(
    -width / 2,
    -height / 2,
    width,
    height,
    Math.min(width, height) / 2,
  );
  ctx.fill();
  ctx.restore();
}

function drawLinearMan(render: Render, rig: DummyRig) {
  const ctx = render.context;
  const skin = '#d8b08b';
  const shirt = '#7a5a43';
  const pants = '#4b5563';

  drawDummySegment(ctx, rig.bodies.get('torso')!, 28, 72, shirt);
  drawDummySegment(ctx, rig.bodies.get('leftUpperArm')!, 18, 44, skin);
  drawDummySegment(ctx, rig.bodies.get('rightUpperArm')!, 18, 44, skin);
  drawDummySegment(ctx, rig.bodies.get('leftLowerArm')!, 16, 42, skin);
  drawDummySegment(ctx, rig.bodies.get('rightLowerArm')!, 16, 42, skin);
  drawDummySegment(ctx, rig.bodies.get('leftUpperLeg')!, 20, 48, pants);
  drawDummySegment(ctx, rig.bodies.get('rightUpperLeg')!, 20, 48, pants);
  drawDummySegment(ctx, rig.bodies.get('leftLowerLeg')!, 18, 48, pants);
  drawDummySegment(ctx, rig.bodies.get('rightLowerLeg')!, 18, 48, pants);

  const head = rig.bodies.get('head');
  if (!head) {
    return;
  }

  ctx.save();
  ctx.fillStyle = skin;
  ctx.translate(head.position.x, head.position.y);
  ctx.rotate(head.angle);
  ctx.beginPath();
  ctx.arc(0, 0, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(62, 36, 25, 0.88)';
  ctx.beginPath();
  ctx.arc(-5, -2, 1.8, 0, Math.PI * 2);
  ctx.arc(5, -2, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawColtGun(render: Render, body: MatterBody) {
  const ctx = render.context;
  const x = body.position.x;
  const y = body.position.y;

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(body.angle);
  const steel = ctx.createLinearGradient(-52, -18, 84, 18);
  steel.addColorStop(0, '#121417');
  steel.addColorStop(0.2, '#3b4148');
  steel.addColorStop(0.42, '#a3adb7');
  steel.addColorStop(0.62, '#666d76');
  steel.addColorStop(0.82, '#2a2f35');
  steel.addColorStop(1, '#111317');

  const steelDark = '#1b1e22';
  const steelMid = '#5f6870';
  const steelLight = 'rgba(255,255,255,0.22)';
  const gripWood = ctx.createLinearGradient(-28, 10, 6, 46);
  gripWood.addColorStop(0, '#7a4d30');
  gripWood.addColorStop(0.5, '#5f3924');
  gripWood.addColorStop(1, '#3d2418');

  ctx.strokeStyle = 'rgba(5, 7, 10, 0.88)';
  ctx.lineWidth = 1.35;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  ctx.fillStyle = steel;

  // Barrel
  ctx.beginPath();
  ctx.roundRect(10, -6.5, 76, 13, 4);
  ctx.fill();
  ctx.stroke();

  // Front sight
  ctx.beginPath();
  ctx.moveTo(72, -8);
  ctx.lineTo(77, -8);
  ctx.lineTo(75, -14);
  ctx.closePath();
  ctx.fillStyle = steelDark;
  ctx.fill();

  // Ejector housing
  ctx.fillStyle = steelMid;
  ctx.beginPath();
  ctx.roundRect(18, 7, 52, 4.5, 2);
  ctx.fill();

  // Top strap and frame
  ctx.fillStyle = steel;
  ctx.beginPath();
  ctx.moveTo(-34, -14);
  ctx.lineTo(14, -14);
  ctx.quadraticCurveTo(20, -14, 22, -8);
  ctx.lineTo(22, 7);
  ctx.quadraticCurveTo(20, 12, 12, 13);
  ctx.lineTo(-18, 13);
  ctx.quadraticCurveTo(-33, 12, -38, 2);
  ctx.lineTo(-38, -8);
  ctx.quadraticCurveTo(-38, -12, -34, -14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cylinder
  ctx.fillStyle = steel;
  ctx.beginPath();
  ctx.arc(-1, 0, 14.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = steelDark;
  for (let index = 0; index < 6; index += 1) {
    const theta = (Math.PI * 2 * index) / 6 - Math.PI / 6;
    ctx.beginPath();
    ctx.arc(
      -1 + Math.cos(theta) * 6.1,
      Math.sin(theta) * 6.1,
      1.7,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(-1, 0, 2.4, 0, Math.PI * 2);
  ctx.fillStyle = '#0d1014';
  ctx.fill();

  // Cylinder pin
  ctx.strokeStyle = steelLight;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-12, 0);
  ctx.lineTo(10, 0);
  ctx.stroke();

  // Recoil shield / rear frame
  ctx.fillStyle = steelDark;
  ctx.strokeStyle = 'rgba(5, 7, 10, 0.88)';
  ctx.lineWidth = 1.35;
  ctx.beginPath();
  ctx.roundRect(-41, -11, 15, 23, 5);
  ctx.fill();
  ctx.stroke();

  // Trigger guard
  ctx.beginPath();
  ctx.moveTo(-13, 12);
  ctx.quadraticCurveTo(4, 11, 4, 22);
  ctx.quadraticCurveTo(1, 31, -11, 31);
  ctx.quadraticCurveTo(-23, 30, -23, 20);
  ctx.quadraticCurveTo(-22, 14, -13, 12);
  ctx.stroke();

  // Trigger
  ctx.beginPath();
  ctx.moveTo(-7, 14);
  ctx.quadraticCurveTo(-1, 18, -4, 25);
  ctx.stroke();

  // Hammer
  ctx.fillStyle = steelDark;
  ctx.beginPath();
  ctx.moveTo(-31, -12);
  ctx.lineTo(-23, -11);
  ctx.lineTo(-18, -22);
  ctx.lineTo(-26, -24);
  ctx.closePath();
  ctx.fill();

  // Grip frame
  ctx.fillStyle = steelDark;
  ctx.beginPath();
  ctx.moveTo(-26, 11);
  ctx.lineTo(-14, 11);
  ctx.lineTo(-8, 17);
  ctx.lineTo(-14, 38);
  ctx.lineTo(-29, 40);
  ctx.lineTo(-34, 24);
  ctx.closePath();
  ctx.fill();

  // Wooden grip
  ctx.fillStyle = gripWood;
  ctx.beginPath();
  ctx.moveTo(-28, 12);
  ctx.quadraticCurveTo(-14, 14, -10, 23);
  ctx.lineTo(-14, 43);
  ctx.quadraticCurveTo(-27, 45, -34, 36);
  ctx.lineTo(-36, 24);
  ctx.quadraticCurveTo(-35, 15, -28, 12);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(38, 20, 11, 0.72)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Grip checkering
  ctx.strokeStyle = 'rgba(255, 226, 196, 0.12)';
  ctx.lineWidth = 0.8;
  for (let row = 0; row < 4; row += 1) {
    ctx.beginPath();
    ctx.moveTo(-30 + row * 3.2, 18);
    ctx.lineTo(-21 + row * 3.2, 37);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-14 - row * 3.2, 18);
    ctx.lineTo(-23 - row * 3.2, 37);
    ctx.stroke();
  }

  // Highlights
  ctx.strokeStyle = steelLight;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(18, -2.5);
  ctx.lineTo(64, -2.5);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-30, -8);
  ctx.lineTo(10, -8);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(-1, -4, 10.5, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();

  // Muzzle opening
  ctx.fillStyle = '#090b0e';
  ctx.beginPath();
  ctx.ellipse(85, 0, 3.2, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

function drawShotgun(render: Render, body: MatterBody) {
  const ctx = render.context;
  ctx.save();
  ctx.translate(body.position.x, body.position.y);
  ctx.rotate(body.angle);
  const steel = ctx.createLinearGradient(-92, -18, 146, 18);
  steel.addColorStop(0, '#0b0f14');
  steel.addColorStop(0.28, '#323d46');
  steel.addColorStop(0.5, '#76818a');
  steel.addColorStop(0.72, '#222a31');
  steel.addColorStop(1, '#06080b');
  const polymer = ctx.createLinearGradient(-130, -24, 18, 34);
  polymer.addColorStop(0, '#1a1d20');
  polymer.addColorStop(0.5, '#38414a');
  polymer.addColorStop(1, '#11161c');
  const grip = ctx.createLinearGradient(-20, 6, 70, 32);
  grip.addColorStop(0, '#4a2d1f');
  grip.addColorStop(0.55, '#8b5632');
  grip.addColorStop(1, '#2c1a13');

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(5, 7, 10, 0.9)';
  ctx.lineWidth = 1.7;

  // Heavy tactical stock
  ctx.fillStyle = polymer;
  ctx.beginPath();
  ctx.moveTo(-130, -15);
  ctx.lineTo(-84, -18);
  ctx.quadraticCurveTo(-58, -12, -50, 2);
  ctx.lineTo(-70, 25);
  ctx.lineTo(-116, 24);
  ctx.quadraticCurveTo(-132, 17, -140, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Receiver
  ctx.fillStyle = steel;
  ctx.beginPath();
  ctx.roundRect(-60, -16, 94, 32, 8);
  ctx.fill();
  ctx.stroke();

  // Rib and twin barrel structure
  ctx.fillStyle = '#10161d';
  ctx.beginPath();
  ctx.roundRect(24, -13, 124, 9, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = steel;
  ctx.beginPath();
  ctx.roundRect(22, -4, 132, 8, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#121820';
  ctx.beginPath();
  ctx.roundRect(24, 6, 112, 8, 3);
  ctx.fill();
  ctx.stroke();

  // Pump grip
  ctx.fillStyle = grip;
  ctx.beginPath();
  ctx.roundRect(-2, 15, 68, 18, 7);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 226, 190, 0.22)';
  ctx.lineWidth = 1;
  for (let i = 0; i < 8; i += 1) {
    ctx.beginPath();
    ctx.moveTo(5 + i * 7, 17);
    ctx.lineTo(-2 + i * 7, 31);
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(5, 7, 10, 0.9)';
  ctx.lineWidth = 1.7;
  // Trigger guard and trigger
  ctx.beginPath();
  ctx.moveTo(-28, 13);
  ctx.quadraticCurveTo(-10, 16, -15, 31);
  ctx.quadraticCurveTo(-33, 34, -44, 20);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-15, 14);
  ctx.quadraticCurveTo(-8, 20, -12, 27);
  ctx.stroke();

  // Accent cuts and chamber pins
  ctx.fillStyle = 'rgba(245, 158, 11, 0.85)';
  ctx.beginPath();
  ctx.roundRect(-46, -4, 20, 4, 2);
  ctx.roundRect(-14, -4, 18, 4, 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.roundRect(34, -1, 86, 2, 1);
  ctx.fill();

  // Muzzle openings
  ctx.fillStyle = '#05070a';
  ctx.beginPath();
  ctx.ellipse(154, -8.5, 4, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(154, 9.5, 4, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawSniperRifle(render: Render, body: MatterBody) {
  const ctx = render.context;
  ctx.save();
  ctx.translate(body.position.x, body.position.y);
  ctx.rotate(body.angle);
  const polymer = ctx.createLinearGradient(-148, -28, 52, 32);
  polymer.addColorStop(0, '#0d1218');
  polymer.addColorStop(0.44, '#2b3540');
  polymer.addColorStop(1, '#111821');
  const steel = ctx.createLinearGradient(-30, -10, 214, 9);
  steel.addColorStop(0, '#1f2933');
  steel.addColorStop(0.36, '#77848f');
  steel.addColorStop(0.66, '#303b44');
  steel.addColorStop(1, '#070a0f');
  const glow = 'rgba(103, 232, 249, 0.88)';

  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = 'rgba(3, 5, 7, 0.92)';
  ctx.lineWidth = 1.6;

  // Skeletonized futuristic stock
  ctx.fillStyle = polymer;
  ctx.beginPath();
  ctx.moveTo(-152, -8);
  ctx.lineTo(-118, -20);
  ctx.lineTo(-68, -15);
  ctx.lineTo(-36, -2);
  ctx.lineTo(-54, 18);
  ctx.lineTo(-108, 21);
  ctx.lineTo(-150, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.beginPath();
  ctx.roundRect(-118, -6, 42, 12, 5);
  ctx.fill();
  ctx.globalCompositeOperation = 'source-over';

  // Receiver and long barrel assembly
  ctx.fillStyle = steel;
  ctx.beginPath();
  ctx.roundRect(-54, -12, 94, 24, 6);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(32, -5, 176, 8, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0c1118';
  ctx.beginPath();
  ctx.roundRect(202, -4, 36, 6, 2);
  ctx.fill();
  ctx.stroke();

  // Rail and scope
  ctx.fillStyle = '#080b0f';
  ctx.beginPath();
  ctx.roundRect(-34, -30, 110, 7, 3);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(-2, -42, 62, 18, 8);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.roundRect(60, -38, 26, 10, 5);
  ctx.roundRect(-22, -38, 24, 10, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(70, -33, 2.6, 0, Math.PI * 2);
  ctx.fill();

  // Magazine, grip, trigger guard
  ctx.fillStyle = '#111821';
  ctx.beginPath();
  ctx.moveTo(-12, 11);
  ctx.lineTo(14, 13);
  ctx.lineTo(9, 52);
  ctx.lineTo(-20, 51);
  ctx.lineTo(-24, 24);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, 11);
  ctx.quadraticCurveTo(20, 15, 12, 32);
  ctx.quadraticCurveTo(-7, 34, -14, 19);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(13, 11);
  ctx.lineTo(28, 28);
  ctx.lineTo(19, 31);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Vent cuts, barrel highlight, muzzle
  ctx.strokeStyle = 'rgba(190, 244, 255, 0.45)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(48, -1.4);
  ctx.lineTo(190, -1.4);
  ctx.stroke();
  ctx.fillStyle = glow;
  for (let i = 0; i < 5; i += 1) {
    ctx.beginPath();
    ctx.roundRect(58 + i * 22, 5, 9, 3, 1.5);
    ctx.fill();
  }
  ctx.fillStyle = '#05070a';
  ctx.beginPath();
  ctx.ellipse(240, -1, 4, 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWeaponProp(
  render: Render,
  body: MatterBody,
  kind: SceneObject['kind'],
) {
  if (kind === 'shotgun') {
    drawShotgun(render, body);
    return;
  }
  if (kind === 'sniper') {
    drawSniperRifle(render, body);
    return;
  }
  drawColtGun(render, body);
}

function drawInteractionCue(
  render: Render,
  target: InteractableTarget | null,
  selectedId: string | null,
) {
  if (!target) {
    return;
  }
  const ctx = render.context;
  const body = target.body;
  const width = body.bounds.max.x - body.bounds.min.x;
  const height = body.bounds.max.y - body.bounds.min.y;
  const radius = Math.max(36, Math.min(140, Math.hypot(width, height) * 0.46));
  const selected = selectedId === target.object.id;

  ctx.save();
  ctx.translate(body.position.x, body.position.y);
  ctx.rotate(body.angle);
  ctx.strokeStyle = selected
    ? 'rgba(251, 191, 36, 0.92)'
    : 'rgba(125, 211, 252, 0.82)';
  ctx.fillStyle = selected
    ? 'rgba(251, 191, 36, 0.08)'
    : 'rgba(125, 211, 252, 0.07)';
  ctx.lineWidth = selected ? 3 : 2;
  ctx.setLineDash([10, 7]);
  ctx.beginPath();
  ctx.roundRect(-radius, -radius * 0.42, radius * 2, radius * 0.84, 12);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = selected
    ? 'rgba(251, 191, 36, 0.96)'
    : 'rgba(125, 211, 252, 0.92)';
  ctx.beginPath();
  ctx.arc(-radius + 8, -radius * 0.42 + 8, 3, 0, Math.PI * 2);
  ctx.arc(radius - 8, -radius * 0.42 + 8, 3, 0, Math.PI * 2);
  ctx.arc(-radius + 8, radius * 0.42 - 8, 3, 0, Math.PI * 2);
  ctx.arc(radius - 8, radius * 0.42 - 8, 3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawGunshotTrace(render: Render, trace: GunshotTrace, now: number) {
  const life = Math.min(1, (now - trace.createdAt) / trace.duration);
  const alpha = 0.95 * (1 - life);
  const ctx = render.context;
  const angle = Math.atan2(trace.toY - trace.fromY, trace.toX - trace.fromX);
  const length = Math.hypot(trace.toX - trace.fromX, trace.toY - trace.fromY);

  ctx.save();
  ctx.translate(trace.fromX, trace.fromY);
  ctx.rotate(angle);
  const gradient = ctx.createLinearGradient(0, 0, length, 0);
  gradient.addColorStop(0, `rgba(255, 248, 202, ${alpha * 0.15})`);
  gradient.addColorStop(0.08, `rgba(255, 235, 170, ${alpha * 0.95})`);
  gradient.addColorStop(0.78, `rgba(255, 164, 72, ${alpha * 0.72})`);
  gradient.addColorStop(1, `rgba(255, 164, 72, 0)`);
  ctx.strokeStyle = gradient;
  ctx.lineWidth = 4.6 - life * 2.4;
  ctx.shadowColor = 'rgba(255, 186, 76, 0.92)';
  ctx.shadowBlur = 18;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(length, 0);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255,255,255,${alpha * 0.7})`;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(length * 0.04, 0);
  ctx.lineTo(length * 0.42, 0);
  ctx.stroke();
  ctx.restore();
}

function drawBulletProjectile(
  render: Render,
  projectile: BulletProjectile,
  now: number,
) {
  const life = Math.min(1, (now - projectile.createdAt) / 900);
  const ctx = render.context;
  const angle = Math.atan2(projectile.vy, projectile.vx);
  const length =
    projectile.weapon.id === 'sniper_rifle'
      ? 18
      : projectile.weapon.id === 'pump_shotgun'
        ? 10
        : 12;

  ctx.save();
  ctx.translate(projectile.x, projectile.y);
  ctx.rotate(angle);
  ctx.fillStyle = `rgba(255, 239, 187, ${1 - life * 0.22})`;
  ctx.shadowColor = 'rgba(255, 200, 96, 0.95)';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.ellipse(0, 0, length, 2.3, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = `rgba(255,255,255,${0.78 - life * 0.2})`;
  ctx.beginPath();
  ctx.ellipse(-1.5, 0, 3.2, 1.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawMuzzleFlash(render: Render, flash: MuzzleFlash, now: number) {
  const life = Math.min(1, (now - flash.createdAt) / flash.duration);
  const alpha = 1 - life;
  const scale = 1 + life * 0.85;
  const ctx = render.context;

  ctx.save();
  ctx.translate(flash.x, flash.y);
  ctx.rotate(flash.angle);
  ctx.scale(scale, scale);
  ctx.globalCompositeOperation = 'screen';
  ctx.fillStyle = `rgba(255, 242, 187, ${alpha})`;
  ctx.shadowColor = 'rgba(255, 183, 77, 0.95)';
  ctx.shadowBlur = 28;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(18, -5);
  ctx.lineTo(34, 0);
  ctx.lineTo(18, 5);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-2, 0);
  ctx.lineTo(8, -11);
  ctx.lineTo(16, 0);
  ctx.lineTo(8, 11);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = `rgba(255,255,255,${alpha * 0.85})`;
  ctx.beginPath();
  ctx.arc(2, 0, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawImpactBurst(render: Render, burst: ImpactBurst, now: number) {
  const life = Math.min(1, (now - burst.createdAt) / burst.duration);
  const alpha = 1 - life;
  const radius = burst.radius * (0.4 + life * 1.2);
  const ctx = render.context;

  ctx.save();
  ctx.translate(burst.x, burst.y);
  ctx.strokeStyle = burst.color.replace('ALPHA', String(alpha));
  ctx.lineWidth = 5 * alpha;
  ctx.shadowColor = 'rgba(255, 231, 120, 0.8)';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = `rgba(255, 239, 122, ${alpha})`;
  for (let index = 0; index < 6; index += 1) {
    const angle = (Math.PI * 2 * index) / 6 + life * 0.4;
    ctx.beginPath();
    ctx.moveTo(
      Math.cos(angle) * radius * 0.45,
      Math.sin(angle) * radius * 0.45,
    );
    ctx.lineTo(
      Math.cos(angle) * radius * 0.88,
      Math.sin(angle) * radius * 0.88,
    );
    ctx.lineTo(
      Math.cos(angle + 0.18) * radius * 0.58,
      Math.sin(angle + 0.18) * radius * 0.58,
    );
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawSweatParticle(
  render: Render,
  particle: BloodParticle,
  now: number,
) {
  const life = Math.min(1, (now - particle.createdAt) / particle.duration);
  const x = particle.x + particle.vx * life * 44;
  const y = particle.y + particle.vy * life * 44 + life * life * 30;
  const alpha = 1 - life;
  const ctx = render.context;

  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = particle.color.replace('ALPHA', String(alpha));
  ctx.beginPath();
  ctx.ellipse(
    0,
    0,
    particle.radius * 0.75,
    particle.radius * 1.35,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();
  ctx.restore();
}

function drawBloodDecal(render: Render, decal: BloodDecal) {
  const ctx = render.context;
  ctx.save();
  ctx.translate(decal.x, decal.y);
  ctx.rotate(decal.angle);
  ctx.fillStyle = `rgba(82, 6, 12, ${decal.alpha})`;
  ctx.beginPath();
  ctx.ellipse(0, 0, decal.width, decal.height, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawShellCasing(render: Render, shell: ShellCasing, now: number) {
  const life = Math.min(1, (now - shell.createdAt) / shell.duration);
  const x = shell.x + shell.vx * life * 52;
  const y = shell.y + shell.vy * life * 52 + life * life * 36;
  const ctx = render.context;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(shell.angle + shell.spin * life);
  ctx.fillStyle = `rgba(204, 151, 72, ${1 - life * 0.35})`;
  ctx.strokeStyle = 'rgba(62, 40, 20, 0.6)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(-5, -2, 10, 4, 1.5);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawSmokeParticle(render: Render, smoke: SmokeParticle, now: number) {
  const life = Math.min(1, (now - smoke.createdAt) / smoke.duration);
  const x = smoke.x + smoke.vx * life * 30;
  const y = smoke.y + smoke.vy * life * 30 - life * 12;
  const ctx = render.context;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = `rgba(190, 196, 196, ${0.22 * (1 - life)})`;
  ctx.beginPath();
  ctx.arc(0, 0, smoke.radius * (1 + life * 1.8), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawCinematicImpulse(
  render: Render,
  impulse: CinematicImpulse,
  now: number,
) {
  const life = Math.min(1, (now - impulse.createdAt) / impulse.duration);
  const ctx = render.context;
  ctx.save();
  ctx.translate(impulse.x, impulse.y);
  ctx.strokeStyle = `rgba(255, 255, 255, ${0.35 * (1 - life)})`;
  ctx.lineWidth = 4 * (1 - life);
  ctx.beginPath();
  ctx.arc(0, 0, 34 + life * 90, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawFloatingScoreText(
  render: Render,
  cue: FloatingScoreText,
  now: number,
) {
  const life = Math.min(1, (now - cue.createdAt) / cue.duration);
  const alpha = 1 - life;
  const ctx = render.context;

  ctx.save();
  ctx.translate(cue.x, cue.y - life * 34);
  ctx.globalAlpha = alpha;
  ctx.font = '700 18px Avenir Next, sans-serif';
  ctx.textAlign = 'center';
  ctx.lineWidth = 4;
  ctx.strokeStyle = 'rgba(4, 8, 15, 0.88)';
  ctx.fillStyle = cue.color;
  ctx.strokeText(cue.text, 0, 0);
  ctx.fillText(cue.text, 0, 0);
  ctx.restore();
}

function createImpactBursts(
  x: number,
  y: number,
  outcome: ShotOutcome,
): ImpactBurst[] {
  const color =
    outcome === 'hit-human' || outcome === 'knockdown'
      ? 'rgba(255, 239, 122, ALPHA)'
      : 'rgba(148, 163, 184, ALPHA)';
  return Array.from(
    { length: outcome === 'knockdown' ? 3 : 1 },
    (_, index) => ({
      id: `burst-${Date.now()}-${index}`,
      x: x + (Math.random() - 0.5) * 14,
      y: y + (Math.random() - 0.5) * 14,
      radius: 18 + Math.random() * 16 + index * 8,
      color,
      createdAt: Date.now(),
      duration: 360 + index * 90,
    }),
  );
}

function createBloodSpray(
  point: Vector,
  direction: Vector,
  weapon: WeaponDefinition,
  bodyPart: BodyPartId | null,
  detached: boolean,
): BloodParticle[] {
  const baseCount =
    weapon.id === 'pump_shotgun' ? 28 : weapon.id === 'sniper_rifle' ? 20 : 12;
  const count =
    baseCount + (bodyPart === 'head' ? 14 : 0) + (detached ? 12 : 0);
  const spreadAngle = weapon.id === 'pump_shotgun' ? 1.25 : 0.72;
  return Array.from({ length: Math.min(54, count) }, (_, index) => {
    const spread = (Math.random() - 0.5) * spreadAngle;
    const speed =
      0.65 + Math.random() * (weapon.id === 'pump_shotgun' ? 1.9 : 1.35);
    const sprayDirection = Vector.rotate(direction, spread);
    return {
      id: `blood-${Date.now()}-${index}`,
      x: point.x + (Math.random() - 0.5) * 10,
      y: point.y + (Math.random() - 0.5) * 10,
      vx: sprayDirection.x * speed,
      vy: sprayDirection.y * speed - Math.random() * 0.35,
      radius: 1.6 + Math.random() * (weapon.id === 'pump_shotgun' ? 3.8 : 2.7),
      color:
        Math.random() > 0.25
          ? 'rgba(132, 8, 18, ALPHA)'
          : 'rgba(84, 6, 13, ALPHA)',
      createdAt: Date.now(),
      duration: 560 + Math.random() * 540,
    };
  });
}

function createBloodDecals(
  point: Vector,
  weapon: WeaponDefinition,
  bodyPart: BodyPartId | null,
): BloodDecal[] {
  const count = Math.min(
    12,
    (weapon.id === 'pump_shotgun' ? 7 : 3) + (bodyPart === 'head' ? 4 : 0),
  );
  return Array.from({ length: count }, (_, index) => ({
    id: `decal-${Date.now()}-${index}`,
    x:
      point.x +
      (Math.random() - 0.5) * (weapon.id === 'pump_shotgun' ? 92 : 46),
    y: point.y + 40 + Math.random() * 95,
    width: 5 + Math.random() * (weapon.id === 'pump_shotgun' ? 15 : 9),
    height: 2 + Math.random() * 6,
    angle: Math.random() * Math.PI,
    alpha: 0.22 + Math.random() * 0.38,
    createdAt: Date.now(),
  }));
}

function createShellCasings(
  muzzle: Vector,
  direction: Vector,
  weapon: WeaponDefinition,
): ShellCasing[] {
  return Array.from({ length: weapon.shellEjection.count }, (_, index) => {
    const eject = Vector.rotate(
      Vector.neg(direction),
      weapon.shellEjection.angleRadians + (Math.random() - 0.5) * 0.4,
    );
    return {
      id: `shell-${Date.now()}-${index}`,
      x: muzzle.x - direction.x * 16,
      y: muzzle.y - 8,
      vx: eject.x * weapon.shellEjection.velocity * (0.7 + Math.random() * 0.5),
      vy: eject.y * weapon.shellEjection.velocity - 2.2 - Math.random() * 1.8,
      angle: Math.random() * Math.PI,
      spin: (Math.random() - 0.5) * 18,
      createdAt: Date.now(),
      duration: 1900,
    };
  });
}

function createSmoke(
  muzzle: Vector,
  direction: Vector,
  weapon: WeaponDefinition,
): SmokeParticle[] {
  const count = weapon.smoke === 'heavy' ? 12 : weapon.smoke === 'thin' ? 5 : 7;
  return Array.from({ length: count }, (_, index) => ({
    id: `smoke-${Date.now()}-${index}`,
    x: muzzle.x + direction.x * 22,
    y: muzzle.y + direction.y * 22,
    vx: direction.x * (0.7 + Math.random()) + (Math.random() - 0.5) * 0.8,
    vy: direction.y * (0.7 + Math.random()) - Math.random() * 0.5,
    radius: 5 + Math.random() * (weapon.smoke === 'heavy' ? 8 : 5),
    createdAt: Date.now(),
    duration: weapon.smoke === 'heavy' ? 780 : 520,
  }));
}

function commitShotVisuals(
  shot: ShotResult,
  gunshotTraces: MutableRefObject<GunshotTrace[]>,
  muzzleFlashes: MutableRefObject<MuzzleFlash[]>,
  impactBursts: MutableRefObject<ImpactBurst[]>,
  bloodSpray: MutableRefObject<BloodParticle[]>,
  bloodDecals: MutableRefObject<BloodDecal[]>,
  bleedEmitters: MutableRefObject<BleedEmitter[]>,
  floatingTexts: MutableRefObject<FloatingScoreText[]>,
  cinematicImpulses: MutableRefObject<CinematicImpulse[]>,
) {
  gunshotTraces.current.push({
    id: `shot-${Date.now()}`,
    fromX: shot.muzzle.x,
    fromY: shot.muzzle.y,
    toX: shot.impact.x,
    toY: shot.impact.y,
    createdAt: Date.now(),
    duration: 140,
  });

  const scoreEvent = useGameStore.getState().recordShot({
    outcome: shot.outcome,
    weaponId: shot.weapon.id,
    objectId: shot.hitObjectId,
    damage: shot.damage,
    bodyPart: shot.bodyPart,
  });

  impactBursts.current.push(
    ...createImpactBursts(shot.impact.x, shot.impact.y, shot.outcome),
  );
  if (shot.outcome === 'hit-human' || shot.outcome === 'knockdown') {
    bloodSpray.current.push(
      ...createBloodSpray(
        shot.impact,
        shot.direction,
        shot.weapon,
        shot.bodyPart,
        shot.detached,
      ),
    );
    bloodDecals.current.push(
      ...createBloodDecals(shot.impact, shot.weapon, shot.bodyPart),
    );
    if (shot.hitBodyLabel) {
      bleedEmitters.current.push({
        id: `bleed-${Date.now()}`,
        bodyLabel: shot.hitBodyLabel,
        intensity: shot.detached ? 1.4 : shot.bodyPart === 'head' ? 1.1 : 0.62,
        createdAt: Date.now(),
        duration: shot.detached ? 5000 : 2600,
        lastDropAt: 0,
      });
    }
    if (shot.headshot) {
      cinematicImpulses.current.push({
        id: `cinematic-${Date.now()}`,
        x: shot.impact.x,
        y: shot.impact.y,
        createdAt: Date.now(),
        duration: 520,
      });
    }
  }
  floatingTexts.current.push({
    id: `score-${Date.now()}`,
    x: shot.impact.x,
    y: shot.impact.y - 18,
    text:
      scoreEvent.points > 0
        ? `${scoreEvent.label} +${scoreEvent.points}`
        : scoreEvent.label,
    color: shot.outcome === 'hit-prop' ? '#cbd5e1' : '#fde68a',
    createdAt: Date.now(),
    duration: 780,
  });

  impactBursts.current = impactBursts.current.slice(-MAX_IMPACT_BURSTS);
  bloodSpray.current = bloodSpray.current.slice(-MAX_BLOOD_PARTICLES);
  bloodDecals.current = bloodDecals.current.slice(-MAX_BLOOD_DECALS);
  floatingTexts.current = floatingTexts.current.slice(0, MAX_FLOATING_TEXTS);
}

function createProjectileShot({
  weaponBody,
  weaponObject,
  targetPoint,
  muzzleFlashes,
  shellCasings,
  smokeParticles,
  onShake,
}: {
  weaponBody: MatterBody;
  weaponObject: SceneObject;
  targetPoint: Vector;
  muzzleFlashes: MutableRefObject<MuzzleFlash[]>;
  shellCasings: MutableRefObject<ShellCasing[]>;
  smokeParticles: MutableRefObject<SmokeParticle[]>;
  onShake: (intensity: number, duration: number) => void;
}) {
  const game = useGameStore.getState();
  if (game.phase !== 'sandbox') {
    return null;
  }

  const weaponId = getWeaponIdForObjectKind(weaponObject.kind);
  if (!weaponId) {
    return null;
  }

  const weapon = WEAPONS[weaponId];
  aimWeaponAtPoint(weaponBody, targetPoint);
  const muzzle = getWeaponMuzzle(weaponBody, weaponObject);
  const rawDirection = Vector.normalise(
    Vector.rotate({ x: 1, y: 0 }, weaponBody.angle),
  );
  const spread =
    weapon.spreadRadians === 0
      ? 0
      : (Math.random() - 0.5) * weapon.spreadRadians;
  const direction = Vector.rotate(rawDirection, spread);
  const speedScale =
    weapon.id === 'sniper_rifle'
      ? 1.55
      : weapon.id === 'pump_shotgun'
        ? 0.92
        : 1.08;
  const pixelsPerSecond = weapon.muzzleVelocity * speedScale;

  Body.applyForce(weaponBody, weaponBody.position, {
    x: -direction.x * weapon.recoil.kick * 0.045,
    y: -direction.y * weapon.recoil.kick * 0.045 - weapon.recoil.climb * 0.006,
  });
  Body.setAngularVelocity(weaponBody, 0);
  onShake(weapon.shake, 140);
  muzzleFlashes.current.push({
    id: `flash-${Date.now()}`,
    x: muzzle.x,
    y: muzzle.y,
    angle: Math.atan2(direction.y, direction.x),
    createdAt: Date.now(),
    duration: weapon.muzzleFlash === 'wide' ? 120 : 85,
  });
  shellCasings.current.push(...createShellCasings(muzzle, direction, weapon));
  smokeParticles.current.push(...createSmoke(muzzle, direction, weapon));
  shellCasings.current = shellCasings.current.slice(-MAX_SHELLS);
  smokeParticles.current = smokeParticles.current.slice(-MAX_SMOKE_PARTICLES);

  return {
    id: `bullet-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    x: muzzle.x,
    y: muzzle.y,
    prevX: muzzle.x,
    prevY: muzzle.y,
    vx: direction.x * pixelsPerSecond,
    vy: direction.y * pixelsPerSecond,
    startX: muzzle.x,
    startY: muzzle.y,
    maxDistance: weapon.range,
    distanceTravelled: 0,
    direction,
    weapon,
    createdAt: Date.now(),
    resolved: false,
  };
}

function resolveProjectileHit({
  projectile,
  hitBody,
  sceneObjects,
  humanoidRuntime,
  dummyRigMap,
  engine,
  audio,
  onShake,
  onFlash,
}: {
  projectile: BulletProjectile;
  hitBody: MatterBody | null;
  sceneObjects: SceneObject[];
  humanoidRuntime: Map<string, HumanoidRuntime>;
  dummyRigMap: Map<string, DummyRig>;
  engine: Engine;
  audio: AudioManager;
  onShake: (intensity: number, duration: number) => void;
  onFlash: () => void;
}): ShotResult {
  const weapon = projectile.weapon;
  const impact = hitBody
    ? { x: projectile.x, y: projectile.y }
    : { x: projectile.x, y: projectile.y };
  const hitObject = hitBody
    ? (findObjectForBodyLabel(sceneObjects, hitBody.label) ?? null)
    : null;
  const isHumanTarget =
    hitObject?.kind === 'dummy' && hitObject.targetable !== false;
  const part =
    hitBody && isHumanTarget ? getDummyPartNameFromLabel(hitBody.label) : null;
  const bodyPart = part ? toScoreBodyPart(part) : null;
  let detached = false;
  let damage = 0;
  let outcome: ShotOutcome = isHumanTarget
    ? 'hit-human'
    : hitBody
      ? 'hit-prop'
      : 'miss';

  if (hitBody && !hitBody.isStatic) {
    const hitPower = isHumanTarget ? weapon.impulse : weapon.impulse * 0.52;
    Body.applyForce(hitBody, hitBody.position, {
      x: projectile.direction.x * hitPower,
      y: projectile.direction.y * hitPower - 0.03,
    });
    Body.setAngularVelocity(
      hitBody,
      hitBody.angularVelocity +
        (projectile.direction.x > 0 ? 0.34 : -0.34) * weapon.recoil.kick,
    );
  }

  if (isHumanTarget && hitObject && part) {
    const runtime =
      humanoidRuntime.get(hitObject.id) ?? createHumanoidRuntime(hitObject.id);
    humanoidRuntime.set(hitObject.id, runtime);
    const partState = runtime.parts.get(part);
    if (partState) {
      const distance = Vector.magnitude(
        Vector.sub(impact, { x: projectile.startX, y: projectile.startY }),
      );
      const falloffRange = Math.max(
        1,
        weapon.rangeFalloffEnd - weapon.rangeFalloffStart,
      );
      const falloff =
        distance <= weapon.rangeFalloffStart
          ? 1
          : Math.max(
              0.42,
              1 - ((distance - weapon.rangeFalloffStart) / falloffRange) * 0.58,
            );
      damage = Math.round(weapon.damage * getDamageMultiplier(part) * falloff);
      partState.hp = Math.max(0, partState.hp - damage);
      detached =
        !partState.detached &&
        shouldDetachPart(part, weapon, damage, partState.hp);
      if (detached) {
        partState.detached = true;
        const rig = dummyRigMap.get(hitObject.id);
        if (rig) {
          detachDummyPart(engine, rig, part);
          Body.setAngularVelocity(
            hitBody,
            hitBody.angularVelocity + (Math.random() - 0.5) * 1.6,
          );
        }
      }
      outcome = detached || partState.hp <= 0 ? 'knockdown' : 'hit-human';
    }
  }

  if (outcome === 'hit-human' || outcome === 'knockdown') {
    audio.play(weapon.audio.hit);
  } else if (outcome === 'miss') {
    audio.play(weapon.audio.miss);
  }

  const headshot =
    bodyPart === 'head' && (outcome === 'hit-human' || outcome === 'knockdown');
  if (headshot) {
    onShake(Math.max(weapon.shake, 6.5), 300);
    onFlash();
  } else if (isHumanTarget || weapon.id === 'pump_shotgun') {
    onFlash();
  }

  return {
    muzzle: { x: projectile.startX, y: projectile.startY },
    impact,
    direction: projectile.direction,
    outcome,
    hitObjectId: hitObject?.id ?? null,
    hitBodyLabel: hitBody?.label ?? null,
    damage,
    weapon,
    bodyPart,
    detached,
    headshot,
  };
}

export function useSandboxPhysics({
  effectPulse,
  enabled,
  gravityScale,
  objects,
  selectObject,
  onShake,
  onFlash,
}: UseSandboxPhysicsArgs) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<Engine | null>(null);
  const renderRef = useRef<Render | null>(null);
  const runnerRef = useRef<Runner | null>(null);
  const mouseRef = useRef<Mouse | null>(null);
  const mapRef = useRef<Map<string, MatterBody>>(new Map());
  const dummyRigMapRef = useRef<Map<string, DummyRig>>(new Map());
  const humanoidRuntimeRef = useRef<Map<string, HumanoidRuntime>>(new Map());
  const wallRef = useRef<MatterBody[]>([]);
  const frameRef = useRef<number | null>(null);
  const fpsClockRef = useRef({ last: 0, frames: 0 });
  const heldObjectRef = useRef<HeldObject | null>(null);
  const selectedWeaponRef = useRef<{
    object: SceneObject;
    body: MatterBody;
  } | null>(null);
  const hoverTargetRef = useRef<InteractableTarget | null>(null);
  const pointerDownRef = useRef<{
    x: number;
    y: number;
    targetId: string | null;
    targetIsWeapon: boolean;
    moved: boolean;
  } | null>(null);
  const lastShotAtRef = useRef(0);
  const timedEffectRef = useRef<TimedEffect | null>(null);
  const gunshotTracesRef = useRef<GunshotTrace[]>([]);
  const bulletProjectilesRef = useRef<BulletProjectile[]>([]);
  const muzzleFlashesRef = useRef<MuzzleFlash[]>([]);
  const impactBurstsRef = useRef<ImpactBurst[]>([]);
  const bloodSprayRef = useRef<BloodParticle[]>([]);
  const bloodDecalsRef = useRef<BloodDecal[]>([]);
  const bleedEmittersRef = useRef<BleedEmitter[]>([]);
  const shellCasingsRef = useRef<ShellCasing[]>([]);
  const smokeParticlesRef = useRef<SmokeParticle[]>([]);
  const cinematicImpulsesRef = useRef<CinematicImpulse[]>([]);
  const floatingTextsRef = useRef<FloatingScoreText[]>([]);
  const lastTickTimeRef = useRef<number>(0);

  const audio = useRef(PRESENTATION_ENABLED ? getAudioManager() : SILENT_AUDIO);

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

    render.mouse = mouse;
    engineRef.current = engine;
    renderRef.current = render;
    runnerRef.current = runner;
    mouseRef.current = mouse;

    Render.run(render);
    Runner.run(runner, engine);

    const bodies = mapRef.current;
    const dummyRigMap = dummyRigMapRef.current;
    const humanoidRuntimeMap = humanoidRuntimeRef.current;

    const fireWeaponAtPoint = (
      weaponTarget: { object: SceneObject; body: MatterBody } | null,
      point: Vector,
    ) => {
      if (!weaponTarget) {
        return;
      }
      const currentObject = useSceneStore
        .getState()
        .objects.find((object) => object.id === weaponTarget.object.id);
      const currentBody = bodies.get(weaponTarget.object.id);
      if (
        !currentObject ||
        !currentBody ||
        !isWeaponObjectKind(currentObject.kind)
      ) {
        selectedWeaponRef.current = null;
        heldObjectRef.current = null;
        return;
      }
      const weaponId = getWeaponIdForObjectKind(currentObject.kind);
      if (!weaponId) {
        return;
      }
      const weapon = WEAPONS[weaponId];
      const now = Date.now();
      if (now - lastShotAtRef.current < weapon.cooldownMs) {
        return;
      }
      lastShotAtRef.current = now;

      const projectile = createProjectileShot({
        weaponBody: currentBody,
        weaponObject: currentObject,
        targetPoint: point,
        muzzleFlashes: muzzleFlashesRef,
        shellCasings: shellCasingsRef,
        smokeParticles: smokeParticlesRef,
        onShake,
      });
      if (!projectile) {
        return;
      }
      audio.current.play(projectile.weapon.audio.fire);
      bulletProjectilesRef.current.push(projectile);
      bulletProjectilesRef.current =
        bulletProjectilesRef.current.slice(-MAX_BULLETS);
      selectedWeaponRef.current = { object: currentObject, body: currentBody };
      wakeAndStabilizeBody(currentBody, false);
      selectObject(currentObject.id);
    };

    const handlePointerDown = (event: PointerEvent) => {
      if (event.button !== 0) {
        return;
      }
      const point = getCanvasPoint(render, event);
      mouse.position.x = point.x;
      mouse.position.y = point.y;
      const scene = useSceneStore.getState();
      const target = findInteractableTarget(point, bodies, scene.objects);
      const targetId = target?.object.id ?? null;
      if (target) {
        const isWeapon = isWeaponObjectKind(target.object.kind);
        wakeAndStabilizeBody(target.body, isWeapon);
        heldObjectRef.current = {
          ...target,
          pointerOffset: Vector.sub(target.body.position, point),
          lastPointer: point,
          isWeapon,
        };
        hoverTargetRef.current = target;
        if (isWeapon) {
          const weaponBody = bodies.get(target.object.id) ?? target.body;
          selectedWeaponRef.current = {
            object: target.object,
            body: weaponBody,
          };
        }
        render.canvas.setPointerCapture(event.pointerId);
      }
      pointerDownRef.current = {
        x: point.x,
        y: point.y,
        targetId: targetId,
        targetIsWeapon: Boolean(
          target && isWeaponObjectKind(target.object.kind),
        ),
        moved: false,
      };
      selectObject(targetId);
    };

    const handlePointerMove = (event: PointerEvent) => {
      const point = getCanvasPoint(render, event);
      mouse.position.x = point.x;
      mouse.position.y = point.y;
      const heldObject = heldObjectRef.current;
      if (heldObject) {
        heldObject.lastPointer = point;
      } else {
        hoverTargetRef.current = findInteractableTarget(
          point,
          bodies,
          useSceneStore.getState().objects,
        );
      }
      const pointerDown = pointerDownRef.current;
      if (!pointerDown) {
        return;
      }
      if (Math.hypot(point.x - pointerDown.x, point.y - pointerDown.y) > 8) {
        pointerDown.moved = true;
      }
    };

    const handlePointerUp = (event: PointerEvent) => {
      const point = getCanvasPoint(render, event);
      mouse.position.x = point.x;
      mouse.position.y = point.y;
      const pointerDown = pointerDownRef.current;
      const heldObject = heldObjectRef.current;
      pointerDownRef.current = null;
      heldObjectRef.current = null;
      if (heldObject) {
        wakeAndStabilizeBody(heldObject.body, heldObject.isWeapon);
        if (heldObject.isWeapon) {
          const weaponBody =
            bodies.get(heldObject.object.id) ?? heldObject.body;
          selectedWeaponRef.current = {
            object: heldObject.object,
            body: weaponBody,
          };
        }
      }
      if (render.canvas.hasPointerCapture(event.pointerId)) {
        render.canvas.releasePointerCapture(event.pointerId);
      }
      hoverTargetRef.current = findInteractableTarget(
        point,
        bodies,
        useSceneStore.getState().objects,
      );
      if (!pointerDown || pointerDown.moved || pointerDown.targetIsWeapon) {
        return;
      }
      fireWeaponAtPoint(selectedWeaponRef.current, point);
    };

    const handleContextMenu = (event: MouseEvent) => {
      event.preventDefault();
      const point = getCanvasPoint(render, event);
      mouse.position.x = point.x;
      mouse.position.y = point.y;
      const heldWeapon = heldObjectRef.current?.isWeapon
        ? {
            object: heldObjectRef.current.object,
            body:
              bodies.get(heldObjectRef.current.object.id) ??
              heldObjectRef.current.body,
          }
        : null;
      fireWeaponAtPoint(heldWeapon ?? selectedWeaponRef.current, point);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code !== 'Space') {
        return;
      }
      const heldWeapon = heldObjectRef.current?.isWeapon
        ? {
            object: heldObjectRef.current.object,
            body:
              bodies.get(heldObjectRef.current.object.id) ??
              heldObjectRef.current.body,
          }
        : null;
      const weaponTarget = heldWeapon ?? selectedWeaponRef.current;
      if (!weaponTarget) {
        return;
      }
      event.preventDefault();
      fireWeaponAtPoint(weaponTarget, mouse.position);
    };

    render.canvas.addEventListener('pointerdown', handlePointerDown);
    render.canvas.addEventListener('pointermove', handlePointerMove);
    render.canvas.addEventListener('pointerup', handlePointerUp);
    render.canvas.addEventListener('pointercancel', handlePointerUp);
    render.canvas.addEventListener('contextmenu', handleContextMenu);
    window.addEventListener('keydown', handleKeyDown);

    const handleAfterRender = () => {
      const scene = useSceneStore.getState();
      const now = Date.now();
      const selectedId = useUiStore.getState().selectedObjectId;

      scene.objects
        .filter(
          (object) =>
            object.kind === 'dummy' || isWeaponObjectKind(object.kind),
        )
        .forEach((object) => {
          if (object.kind === 'dummy') {
            const rig = dummyRigMapRef.current.get(object.id);
            if (rig) {
              drawLinearMan(render, rig);
            }
            return;
          }
          const body = bodies.get(object.id);
          if (!body) {
            return;
          }
          drawWeaponProp(render, body, object.kind);
        });

      drawInteractionCue(
        render,
        heldObjectRef.current ?? hoverTargetRef.current,
        selectedId,
      );

      if (PRESENTATION_ENABLED) {
        gunshotTracesRef.current.forEach((trace) =>
          drawGunshotTrace(render, trace, now),
        );
        bulletProjectilesRef.current.forEach((projectile) =>
          drawBulletProjectile(render, projectile, now),
        );
        muzzleFlashesRef.current.forEach((flash) =>
          drawMuzzleFlash(render, flash, now),
        );
        bloodDecalsRef.current.forEach((decal) =>
          drawBloodDecal(render, decal),
        );
        shellCasingsRef.current.forEach((shell) =>
          drawShellCasing(render, shell, now),
        );
        smokeParticlesRef.current.forEach((smoke) =>
          drawSmokeParticle(render, smoke, now),
        );
        impactBurstsRef.current.forEach((burst) =>
          drawImpactBurst(render, burst, now),
        );
        bloodSprayRef.current.forEach((particle) =>
          drawSweatParticle(render, particle, now),
        );
        cinematicImpulsesRef.current.forEach((impulse) =>
          drawCinematicImpulse(render, impulse, now),
        );
        floatingTextsRef.current.forEach((cue) =>
          drawFloatingScoreText(render, cue, now),
        );
      }
    };

    Events.on(render, 'afterRender', handleAfterRender);

    return () => {
      Events.off(render, 'afterRender', handleAfterRender);
      render.canvas.removeEventListener('pointerdown', handlePointerDown);
      render.canvas.removeEventListener('pointermove', handlePointerMove);
      render.canvas.removeEventListener('pointerup', handlePointerUp);
      render.canvas.removeEventListener('pointercancel', handlePointerUp);
      render.canvas.removeEventListener('contextmenu', handleContextMenu);
      window.removeEventListener('keydown', handleKeyDown);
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
      dummyRigMap.clear();
      humanoidRuntimeMap.clear();
      wallRef.current = [];
      engineRef.current = null;
      renderRef.current = null;
      runnerRef.current = null;
      mouseRef.current = null;
      gunshotTracesRef.current = [];
      bulletProjectilesRef.current = [];
      muzzleFlashesRef.current = [];
      impactBurstsRef.current = [];
      bloodSprayRef.current = [];
      bloodDecalsRef.current = [];
      bleedEmittersRef.current = [];
      shellCasingsRef.current = [];
      smokeParticlesRef.current = [];
      cinematicImpulsesRef.current = [];
      floatingTextsRef.current = [];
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
    const rigMap = dummyRigMapRef.current;
    const ids = new Set(objects.map((object) => object.id));

    rigMap.forEach((rig, id) => {
      if (!ids.has(id)) {
        removeDummyRig(engine, rig, map);
        rigMap.delete(id);
        humanoidRuntimeRef.current.delete(id);
      }
    });

    map.forEach((body, id) => {
      if (id.includes(DUMMY_PART_LABEL)) {
        return;
      }
      if (!ids.has(id)) {
        Composite.remove(engine.world, body);
        map.delete(id);
      }
    });

    objects.forEach((object) => {
      if (object.kind === 'dummy') {
        const rig = rigMap.get(object.id);
        if (rig) {
          applyDummyRigProperties(rig, object);
          return;
        }

        const nextRig = buildDummyRig(object);
        rigMap.set(object.id, nextRig);
        if (!humanoidRuntimeRef.current.has(object.id)) {
          humanoidRuntimeRef.current.set(
            object.id,
            createHumanoidRuntime(object.id),
          );
        }
        nextRig.bodies.forEach((body) => {
          map.set(body.label, body);
          Composite.add(engine.world, body);
        });
        nextRig.constraints.forEach((constraint) =>
          Composite.add(engine.world, constraint),
        );
        return;
      }

      const body = map.get(object.id);
      if (body) {
        body.restitution = object.restitution;
        body.friction = object.friction;
        body.frictionAir = getAirResistanceForKind(object.kind);
        body.render.fillStyle =
          object.kind === 'dummy' || isWeaponObjectKind(object.kind)
            ? 'rgba(0,0,0,0)'
            : object.fill;
        body.render.strokeStyle =
          object.kind === 'dummy' || isWeaponObjectKind(object.kind)
            ? 'rgba(0,0,0,0)'
            : body.render.strokeStyle;
        Body.setDensity(body, object.density);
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
    window.render_game_to_text = () => serializeScene();
    window.advanceTime = (ms: number) => {
      const engine = engineRef.current;
      const runner = runnerRef.current;
      if (!engine) {
        return serializeScene();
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

      return serializeScene();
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
      const now = Date.now();
      const heldObject = heldObjectRef.current;

      if (heldObject) {
        const desiredPosition = Vector.add(
          heldObject.lastPointer,
          heldObject.pointerOffset,
        );
        const nextPosition = Vector.add(
          heldObject.body.position,
          Vector.mult(
            Vector.sub(desiredPosition, heldObject.body.position),
            HELD_BODY_LERP,
          ),
        );
        Body.setPosition(heldObject.body, nextPosition);
        Body.setVelocity(
          heldObject.body,
          clampVector(
            Vector.mult(
              Vector.sub(desiredPosition, heldObject.body.position),
              0.22,
            ),
            HELD_MAX_SPEED,
          ),
        );
        if (heldObject.isWeapon) {
          aimWeaponAtPoint(heldObject.body, heldObject.lastPointer);
          Body.setAngularVelocity(heldObject.body, 0);
        } else {
          Body.setAngularVelocity(
            heldObject.body,
            heldObject.body.angularVelocity * 0.12,
          );
        }
      }

      gunshotTracesRef.current = gunshotTracesRef.current.filter(
        (trace) => now - trace.createdAt < trace.duration,
      );
      const projectileBodies = Array.from(mapRef.current.values()).filter(
        (body) => body.label !== 'Mouse Constraint',
      );
      const resolvedProjectiles: ShotResult[] = [];
      bulletProjectilesRef.current.forEach((projectile) => {
        if (projectile.resolved) {
          return;
        }
        projectile.prevX = projectile.x;
        projectile.prevY = projectile.y;
        const stepX = projectile.vx * dt;
        const stepY = projectile.vy * dt;
        projectile.x += stepX;
        projectile.y += stepY;
        projectile.distanceTravelled += Math.hypot(stepX, stepY);

        const hits = Query.ray(
          projectileBodies,
          { x: projectile.prevX, y: projectile.prevY },
          { x: projectile.x, y: projectile.y },
          projectile.weapon.id === 'pump_shotgun' ? 12 : 7,
        ).filter((collision) => {
          const collisionBody = collision.bodyA.isStatic
            ? collision.bodyB
            : collision.bodyA;
          return collisionBody.label !== 'Mouse Constraint';
        });
        const firstHit = hits
          .sort((left, right) => {
            const leftBody = left.bodyA.isStatic ? left.bodyB : left.bodyA;
            const rightBody = right.bodyA.isStatic ? right.bodyB : right.bodyA;
            return (
              Vector.magnitude(
                Vector.sub(leftBody.position, {
                  x: projectile.prevX,
                  y: projectile.prevY,
                }),
              ) -
              Vector.magnitude(
                Vector.sub(rightBody.position, {
                  x: projectile.prevX,
                  y: projectile.prevY,
                }),
              )
            );
          })
          .at(0);

        if (firstHit) {
          const hitBody = firstHit.bodyA.isStatic
            ? firstHit.bodyB
            : firstHit.bodyA;
          projectile.x = hitBody.position.x;
          projectile.y = hitBody.position.y;
          projectile.resolved = true;
          resolvedProjectiles.push(
            resolveProjectileHit({
              projectile,
              hitBody,
              sceneObjects: state.objects,
              humanoidRuntime: humanoidRuntimeRef.current,
              dummyRigMap: dummyRigMapRef.current,
              engine: engineRef.current!,
              audio: audio.current,
              onShake,
              onFlash,
            }),
          );
          return;
        }

        if (
          projectile.distanceTravelled >= projectile.maxDistance ||
          now - projectile.createdAt > 1800
        ) {
          projectile.resolved = true;
          resolvedProjectiles.push(
            resolveProjectileHit({
              projectile,
              hitBody: null,
              sceneObjects: state.objects,
              humanoidRuntime: humanoidRuntimeRef.current,
              dummyRigMap: dummyRigMapRef.current,
              engine: engineRef.current!,
              audio: audio.current,
              onShake,
              onFlash,
            }),
          );
        }
      });
      bulletProjectilesRef.current = bulletProjectilesRef.current.filter(
        (projectile) => !projectile.resolved,
      );
      resolvedProjectiles.forEach((shot) =>
        commitShotVisuals(
          shot,
          gunshotTracesRef,
          muzzleFlashesRef,
          impactBurstsRef,
          bloodSprayRef,
          bloodDecalsRef,
          bleedEmittersRef,
          floatingTextsRef,
          cinematicImpulsesRef,
        ),
      );
      muzzleFlashesRef.current = muzzleFlashesRef.current.filter(
        (flash) => now - flash.createdAt < flash.duration,
      );
      impactBurstsRef.current = impactBurstsRef.current.filter(
        (burst) => now - burst.createdAt < burst.duration,
      );
      bloodSprayRef.current = bloodSprayRef.current.filter(
        (particle) => now - particle.createdAt < particle.duration,
      );
      bleedEmittersRef.current.forEach((emitter) => {
        const body = mapRef.current.get(emitter.bodyLabel);
        if (
          !body ||
          now - emitter.createdAt > emitter.duration ||
          now - emitter.lastDropAt < 120 / emitter.intensity
        ) {
          return;
        }
        emitter.lastDropAt = now;
        bloodSprayRef.current.push({
          id: `drip-${now}-${Math.random().toString(36).slice(2, 5)}`,
          x: body.position.x + (Math.random() - 0.5) * 10,
          y: body.position.y + 8,
          vx: (Math.random() - 0.5) * 0.3,
          vy: 0.55 + Math.random() * 0.45,
          radius: 1.8 + Math.random() * 2.2,
          color: 'rgba(104, 7, 15, ALPHA)',
          createdAt: now,
          duration: 900 + Math.random() * 500,
        });
      });
      bleedEmittersRef.current = bleedEmittersRef.current.filter(
        (emitter) =>
          now - emitter.createdAt < emitter.duration &&
          mapRef.current.has(emitter.bodyLabel),
      );
      bloodSprayRef.current = bloodSprayRef.current.slice(-MAX_BLOOD_PARTICLES);
      bloodDecalsRef.current = bloodDecalsRef.current.slice(-MAX_BLOOD_DECALS);
      shellCasingsRef.current = shellCasingsRef.current.filter(
        (shell) => now - shell.createdAt < shell.duration,
      );
      smokeParticlesRef.current = smokeParticlesRef.current.filter(
        (smoke) => now - smoke.createdAt < smoke.duration,
      );
      cinematicImpulsesRef.current = cinematicImpulsesRef.current.filter(
        (impulse) => now - impulse.createdAt < impulse.duration,
      );
      floatingTextsRef.current = floatingTextsRef.current.filter(
        (cue) => now - cue.createdAt < cue.duration,
      );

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
