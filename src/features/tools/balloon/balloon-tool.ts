import { Body, Vector, type Body as MatterBody, type Render } from 'matter-js';
import type { BalloonData } from '@/store/scene-store';
import type { AudioManager } from '@/audio/audio-manager';
import { getMassResponse } from '@/physics/lib/material-response';

const BALLOON_RADIUS = 30;
const BASE_STRING_LENGTH = 78;
const STRING_STIFFNESS = 0.00065;
const STRING_DAMPING = 0.00022;
const BUOYANCY_FORCE = 0.00185;
const BODY_DRAG = 0.00008;
const POP_FORCE = 0.05;
const MAX_ALTITUDE = -220;
const MAX_STRETCH = 165;

type BalloonSimState = {
  x: number;
  y: number;
  vx: number;
  vy: number;
};

const balloonState = new Map<string, BalloonSimState>();

function parseColor(hex: string): { r: number; g: number; b: number } {
  const h = hex.replace('#', '');
  return {
    r: parseInt(h.slice(0, 2), 16),
    g: parseInt(h.slice(2, 4), 16),
    b: parseInt(h.slice(4, 6), 16),
  };
}

function lightenColor(hex: string, amount: number): string {
  const c = parseColor(hex);
  return `rgb(${Math.min(255, c.r + amount)},${Math.min(255, c.g + amount)},${Math.min(255, c.b + amount)})`;
}

function darkenColor(hex: string, amount: number): string {
  const c = parseColor(hex);
  return `rgb(${Math.max(0, c.r - amount)},${Math.max(0, c.g - amount)},${Math.max(0, c.b - amount)})`;
}

function getAnchorPoint(
  body: MatterBody,
  balloon: BalloonData,
  index: number,
  count: number,
) {
  const spread = (index - (count - 1) / 2) * 18;
  return {
    x: body.position.x + balloon.offsetX * 0.45 + spread,
    y: body.bounds.min.y + 10 + balloon.offsetY * 0.04,
  };
}

function getStringLength(index: number) {
  return BASE_STRING_LENGTH + index * 8;
}

function getBalloonState(
  balloon: BalloonData,
  anchor: { x: number; y: number },
  stringLength: number,
) {
  const existing = balloonState.get(balloon.id);
  if (existing) {
    return existing;
  }

  const next = {
    x: anchor.x,
    y: anchor.y - stringLength,
    vx: 0,
    vy: 0,
  };
  balloonState.set(balloon.id, next);
  return next;
}

function drawBalloonShape(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  radius: number,
  color: string,
  wobble: number,
) {
  ctx.save();
  ctx.translate(x, y);

  const scaleX = 1 + Math.sin(wobble * 1.4) * 0.05;
  const scaleY = 1 - Math.sin(wobble * 1.6) * 0.035;
  ctx.scale(scaleX, scaleY);

  ctx.beginPath();
  ctx.ellipse(
    4,
    radius * 0.38,
    radius * 0.72,
    radius * 0.84,
    0,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = 'rgba(15,23,42,0.1)';
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(0, 0, radius * 0.92, radius * 1.08, 0, 0, Math.PI * 2);
  const grad = ctx.createRadialGradient(
    -radius * 0.32,
    -radius * 0.36,
    radius * 0.12,
    0,
    0,
    radius,
  );
  grad.addColorStop(0, lightenColor(color, 52));
  grad.addColorStop(0.35, lightenColor(color, 18));
  grad.addColorStop(0.72, color);
  grad.addColorStop(1, darkenColor(color, 34));
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = darkenColor(color, 28);
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.ellipse(
    -radius * 0.26,
    -radius * 0.34,
    radius * 0.2,
    radius * 0.3,
    -0.4,
    0,
    Math.PI * 2,
  );
  ctx.fillStyle = 'rgba(255,255,255,0.48)';
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-4, radius * 0.98);
  ctx.lineTo(0, radius * 1.18);
  ctx.lineTo(4, radius * 0.98);
  ctx.closePath();
  ctx.fillStyle = darkenColor(color, 28);
  ctx.fill();

  ctx.restore();
}

export type PopFragment = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
};

export type BalloonPopEffect = {
  balloonId: string;
  fragments: PopFragment[];
  createdAt: number;
};

function createPopFragments(
  x: number,
  y: number,
  color: string,
): PopFragment[] {
  const frags: PopFragment[] = [];
  const count = 12;
  for (let i = 0; i < count; i++) {
    const angle = ((Math.PI * 2) / count) * i + Math.random() * 0.4;
    const speed = 3 + Math.random() * 4;
    frags.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 2,
      life: 0.6 + Math.random() * 0.3,
      maxLife: 0.6 + Math.random() * 0.3,
      color:
        i % 3 === 0
          ? lightenColor(color, 20)
          : i % 3 === 1
            ? color
            : darkenColor(color, 15),
      size: 4 + Math.random() * 5,
    });
  }
  return frags;
}

export function applyBalloonForces(
  balloons: BalloonData[],
  bodies: Map<string, MatterBody>,
  dt: number,
  now: number,
): void {
  const activeIds = new Set(balloons.filter((b) => !b.popped).map((b) => b.id));
  Array.from(balloonState.keys()).forEach((id) => {
    if (!activeIds.has(id)) {
      balloonState.delete(id);
    }
  });

  const grouped = new Map<string, BalloonData[]>();
  balloons.forEach((balloon) => {
    if (balloon.popped) {
      return;
    }
    const list = grouped.get(balloon.parentId) ?? [];
    list.push(balloon);
    grouped.set(balloon.parentId, list);
  });

  grouped.forEach((group) => {
    const body = bodies.get(group[0]!.parentId);
    if (!body || body.isStatic) {
      return;
    }

    const bodySpeed = Vector.magnitude(body.velocity);
    const liftScale = Math.min(1.9, 0.85 + group.length * 0.16);

    group.forEach((balloon, index) => {
      const stringLength = getStringLength(index);
      const anchor = getAnchorPoint(body, balloon, index, group.length);
      const state = getBalloonState(balloon, anchor, stringLength);
      const ambientSway =
        Math.sin(now * 0.0014 + index * 1.8 + balloon.createdAt * 0.002) * 10;
      const target = {
        x: anchor.x + ambientSway + body.velocity.x * 4.5,
        y: anchor.y - stringLength - Math.min(16, bodySpeed * 6),
      };

      const springX = target.x - state.x;
      const springY = target.y - state.y;
      state.vx += springX * 0.028 + body.velocity.x * 0.015 - state.vx * 0.09;
      state.vy += springY * 0.028 - 0.042 - state.vy * 0.09;
      state.x += state.vx * dt * 60;
      state.y += state.vy * dt * 60;

      const tether = Vector.sub(state, anchor);
      const distance = Math.max(Vector.magnitude(tether), 1);
      const direction = Vector.normalise(tether);
      const extension = Math.max(0, distance - stringLength);
      const relativeVelocity = {
        x: state.vx - body.velocity.x,
        y: state.vy - body.velocity.y,
      };
      const damping =
        relativeVelocity.x * direction.x + relativeVelocity.y * direction.y;
      const tension = extension * STRING_STIFFNESS + damping * STRING_DAMPING;
      const lift = BUOYANCY_FORCE * liftScale;
      const dragForce = {
        x: -body.velocity.x * BODY_DRAG * (1 + index * 0.15),
        y: -body.velocity.y * BODY_DRAG * 0.45,
      };
      const massResponse = getMassResponse(body);

      Body.applyForce(body, anchor, {
        x: direction.x * Math.max(0, tension) + dragForce.x,
        y:
          direction.y * Math.max(0, tension) -
          lift * massResponse +
          dragForce.y,
      });
    });
  });
}

export function updateBalloonPopEffects(
  effects: BalloonPopEffect[],
  dt: number,
): BalloonPopEffect[] {
  return effects
    .map((effect) => ({
      ...effect,
      fragments: effect.fragments
        .map((f) => ({
          ...f,
          x: f.x + f.vx * dt * 60,
          y: f.y + f.vy * dt * 60,
          vy: f.vy + 0.15 * dt * 60,
          life: f.life - dt,
          size: f.size * 0.97,
        }))
        .filter((f) => f.life > 0),
    }))
    .filter((e) => e.fragments.length > 0);
}

export function drawBalloons(
  render: Render,
  balloons: BalloonData[],
  bodies: Map<string, MatterBody>,
  time: number,
  popEffects: BalloonPopEffect[],
): void {
  const ctx = render.context;
  const grouped = new Map<string, BalloonData[]>();
  balloons.forEach((balloon) => {
    if (balloon.popped) {
      return;
    }
    const list = grouped.get(balloon.parentId) ?? [];
    list.push(balloon);
    grouped.set(balloon.parentId, list);
  });

  grouped.forEach((group) => {
    const body = bodies.get(group[0]!.parentId);
    if (!body) {
      return;
    }

    group.forEach((balloon, index) => {
      const stringLength = getStringLength(index);
      const anchor = getAnchorPoint(body, balloon, index, group.length);
      const state = getBalloonState(balloon, anchor, stringLength);
      const age = (Date.now() - balloon.createdAt) / 1000;
      const inflateScale = Math.min(1, age * 4);
      const stringMidX =
        anchor.x + (state.x - anchor.x) * 0.45 - state.vx * 0.6;
      const stringMidY =
        anchor.y + (state.y - anchor.y) * 0.55 + Math.abs(state.vx) * 0.4;

      ctx.save();
      ctx.strokeStyle = 'rgba(100, 116, 139, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(anchor.x, anchor.y);
      ctx.quadraticCurveTo(
        stringMidX,
        stringMidY,
        state.x,
        state.y + BALLOON_RADIUS * 0.96,
      );
      ctx.stroke();
      ctx.restore();

      ctx.save();
      if (inflateScale < 1) {
        ctx.translate(state.x, state.y);
        ctx.scale(inflateScale, inflateScale);
        ctx.translate(-state.x, -state.y);
      }
      drawBalloonShape(
        ctx,
        state.x,
        state.y,
        BALLOON_RADIUS,
        balloon.color,
        time * 0.003 + index,
      );
      ctx.restore();
    });
  });

  popEffects.forEach((effect) => {
    effect.fragments.forEach((f) => {
      ctx.save();
      ctx.globalAlpha = f.life / f.maxLife;
      ctx.fillStyle = f.color;
      ctx.beginPath();
      ctx.moveTo(f.x, f.y);
      ctx.lineTo(f.x - f.size * 0.5, f.y - f.size * 0.8);
      ctx.lineTo(f.x + f.size * 0.3, f.y - f.size * 0.4);
      ctx.lineTo(f.x + f.size * 0.6, f.y + f.size * 0.2);
      ctx.lineTo(f.x - f.size * 0.2, f.y + f.size * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    });
  });
}

export function triggerBalloonPop(
  balloon: BalloonData,
  bodies: Map<string, MatterBody>,
  audio: AudioManager,
): BalloonPopEffect | null {
  if (balloon.popped) {
    return null;
  }

  const body = bodies.get(balloon.parentId);
  const state = balloonState.get(balloon.id);
  const x = state?.x ?? (body ? body.position.x + balloon.offsetX : 0);
  const y = state?.y ?? (body ? body.position.y + balloon.offsetY : 0);

  audio.play('balloon-pop');
  balloonState.delete(balloon.id);

  if (body && !body.isStatic) {
    Body.applyForce(body, body.position, { x: 0, y: POP_FORCE });
  }

  return {
    balloonId: balloon.id,
    fragments: createPopFragments(x, y, balloon.color),
    createdAt: Date.now(),
  };
}

export function shouldAutoPop(
  balloon: BalloonData,
  bodies: Map<string, MatterBody>,
): boolean {
  if (balloon.popped) {
    return false;
  }

  const body = bodies.get(balloon.parentId);
  const state = balloonState.get(balloon.id);
  if (!body || !state) {
    return true;
  }

  const anchor = getAnchorPoint(body, balloon, 0, 1);
  const stretch = Vector.magnitude(Vector.sub(state, anchor));
  return state.y < MAX_ALTITUDE || stretch > MAX_STRETCH;
}
