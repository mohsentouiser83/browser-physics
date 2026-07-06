/* ───────────────────────────────────────────────────────────────
   Tornado Tool

   Creates a tornado at the click position with:
   • Visible funnel shape drawn on canvas
   • Rotating particle effects inside the funnel
   • Strong circular wind field that pulls objects inward
   • Distance‑based rotation speed (objects orbit)
   • Mass‑based lift (light objects lift first)
   • Dust particles at the base
   • Smooth fade in / out
   ─────────────────────────────────────────────────────────────── */

import { Body, Vector, type Body as MatterBody, type Render } from 'matter-js';
import {
  type ParticleEmitter,
  createEmitter,
  updateEmitter,
  drawEmitter,
} from '@/effects/particle-engine';
import type { AudioManager } from '@/audio/audio-manager';
import {
  getDistanceFalloff,
  getInertiaResponse,
  getMassResponse,
  getProjectedAreaScale,
} from '@/physics/lib/material-response';

/* ── constants ────────────────────────────────────────────────── */

const TORNADO_RADIUS = 200;
const TORNADO_HEIGHT = 320;
const LIFT_FORCE = 0.0021;
const ORBIT_FORCE = 6.4;
const INWARD_FORCE = 0.0048;
const WIND_RESPONSE = 0.00018;
const FADE_DURATION = 800;

/* ── Tornado instance ─────────────────────────────────────────── */

export type TornadoInstance = {
  id: string;
  x: number;
  y: number;
  createdAt: number;
  fadingOut: boolean;
  fadeStart: number;
  opacity: number;
  dustEmitter: ParticleEmitter;
  funnelParticles: ParticleEmitter[];
  whirlSound: ReturnType<AudioManager['startLoop']> | null;
};

function createDustEmitter(x: number, y: number): ParticleEmitter {
  return createEmitter({
    x: x + (Math.random() - 0.5) * 60,
    y: y + Math.random() * 20,
    rate: 20,
    spread: 40,
    speed: 0.8,
    speedVariance: 0.6,
    angle: -Math.PI / 2,
    angleVariance: Math.PI * 0.6,
    life: 1.5,
    lifeVariance: 0.8,
    size: 3,
    sizeEnd: 10,
    color: ['#a3866a', '#8b7355', '#c4a77d', '#9e8c74'],
    opacity: 0.4,
    opacityEnd: 0,
    gravity: -0.15,
    friction: 0.99,
    rotationSpeed: 3,
    shape: 'circle',
    maxParticles: 60,
  });
}

export function createTornado(
  x: number,
  y: number,
  _audio: AudioManager,
): TornadoInstance {
  void _audio;
  const dustEmitter = createDustEmitter(x, y);

  // Funnel spinning particles (5 small emitters at different heights)
  const funnelParticles: ParticleEmitter[] = [];
  for (let i = 0; i < 7; i++) {
    const heightRatio = (i + 1) / 8;
    const radiusAtHeight =
      TORNADO_RADIUS * 0.15 + TORNADO_RADIUS * 0.85 * (1 - heightRatio);
    funnelParticles.push(
      createEmitter({
        x: x + (Math.random() - 0.5) * radiusAtHeight,
        y: y - TORNADO_HEIGHT * heightRatio,
        rate: 15,
        spread: radiusAtHeight * 0.3,
        speed: 2.6 + (1 - heightRatio) * 3.6,
        speedVariance: 1,
        angle: Math.PI / 2,
        angleVariance: Math.PI,
        life: 0.8,
        lifeVariance: 0.4,
        size: 5 + (1 - heightRatio) * 5,
        sizeEnd: 1,
        color: ['#94a3b8', '#64748b', '#cbd5e1', '#a1a1aa'],
        opacity: 0.52,
        opacityEnd: 0,
        gravity: 0.1,
        friction: 0.97,
        rotationSpeed: 4,
        shape: 'circle',
        maxParticles: 30,
      }),
    );
  }

  return {
    id: `tornado-${Date.now()}`,
    x,
    y,
    createdAt: Date.now(),
    fadingOut: false,
    fadeStart: 0,
    opacity: 0,
    dustEmitter,
    funnelParticles,
    whirlSound: null,
  };
}

/* ── Physics: apply tornado forces ───────────────────────────── */

export function applyTornadoForces(
  tornado: TornadoInstance,
  bodies: MatterBody[],
): void {
  if (tornado.opacity < 0.1) return;

  const tx = tornado.x;
  const ty = tornado.y;

  bodies.forEach((body) => {
    if (body.isStatic || body.label?.startsWith('tornado')) return;

    const offset = Vector.sub(body.position, { x: tx, y: ty });
    const distance = Vector.magnitude(offset);
    if (distance > TORNADO_RADIUS * 1.5 || distance < 1) return;

    const direction = Vector.normalise(offset);
    const tangent = { x: -direction.y, y: direction.x };
    const normalizedDistance = Math.min(1.35, distance / TORNADO_RADIUS);
    const radialFalloff = getDistanceFalloff(
      distance,
      TORNADO_RADIUS * 1.5,
      1.15,
    );
    const heightBias =
      Math.max(0.12, 1 - normalizedDistance * 0.7) * radialFalloff;
    const massResponse = getMassResponse(body);
    const inertiaResponse = getInertiaResponse(body);
    const desiredVelocity = {
      x:
        tangent.x * ORBIT_FORCE * heightBias -
        direction.x * INWARD_FORCE * 900 * heightBias,
      y:
        tangent.y * ORBIT_FORCE * heightBias -
        direction.y * INWARD_FORCE * 900 * heightBias -
        LIFT_FORCE * 1200 * heightBias * massResponse,
    };
    const velocityDelta = Vector.sub(desiredVelocity, body.velocity);
    const projectedArea = getProjectedAreaScale(body);

    Body.applyForce(body, body.position, {
      x:
        velocityDelta.x *
        WIND_RESPONSE *
        projectedArea *
        tornado.opacity *
        massResponse,
      y:
        velocityDelta.y *
        WIND_RESPONSE *
        projectedArea *
        tornado.opacity *
        massResponse,
    });

    body.torque +=
      (desiredVelocity.x - body.velocity.x) * 0.00022 * inertiaResponse;
  });
}

/* ── Update ──────────────────────────────────────────────────── */

export function updateTornado(
  tornado: TornadoInstance,
  dt: number,
  now: number,
): void {
  // Fade in
  if (!tornado.fadingOut) {
    const age = now - tornado.createdAt;
    tornado.opacity = Math.min(1, age / FADE_DURATION);
  } else {
    const fadeElapsed = now - tornado.fadeStart;
    tornado.opacity = Math.max(0, 1 - fadeElapsed / FADE_DURATION);
  }

  // Update dust emitter position with slight wander
  tornado.dustEmitter.config.x = tornado.x + Math.sin(now * 0.002) * 20;
  tornado.dustEmitter.config.y = tornado.y + Math.cos(now * 0.003) * 8;
  updateEmitter(tornado.dustEmitter, dt);

  // Update funnel particles with circular motion
  tornado.funnelParticles.forEach((emitter, i) => {
    const heightRatio = (i + 1) / 8;
    const radiusAtHeight =
      TORNADO_RADIUS * 0.15 + TORNADO_RADIUS * 0.85 * (1 - heightRatio);
    const angle = (now * 0.003 * (1 + i * 0.3)) % (Math.PI * 2);
    emitter.config.x = tornado.x + Math.cos(angle) * radiusAtHeight * 0.4;
    emitter.config.y = tornado.y - TORNADO_HEIGHT * heightRatio;
    updateEmitter(emitter, dt);
  });

  tornado.whirlSound?.setIntensity(0.55 + tornado.opacity * 0.45);
}

/* ── Draw ───────────────────────────────────────────────────── */

export function drawTornado(
  render: Render,
  tornado: TornadoInstance,
  time: number,
): void {
  if (tornado.opacity < 0.01) return;

  const ctx = render.context;
  const { x, y, opacity } = tornado;

  ctx.save();
  ctx.globalAlpha = opacity;

  // Draw funnel cone
  const segments = 30;
  const baseWidth = TORNADO_RADIUS * 0.85;
  const topWidth = TORNADO_RADIUS * 0.15;
  const height = TORNADO_HEIGHT;

  // Outer funnel (grey semi-transparent)
  ctx.beginPath();
  ctx.moveTo(x - baseWidth, y);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const w = baseWidth + (topWidth - baseWidth) * t;
    const sway = Math.sin(time * 0.004 + t * 4) * (10 + t * 15);
    ctx.lineTo(x + sway - w, y - height * t);
  }
  for (let i = segments; i >= 0; i--) {
    const t = i / segments;
    const w = baseWidth + (topWidth - baseWidth) * t;
    const sway = Math.sin(time * 0.004 + t * 4 + 0.5) * (10 + t * 15);
    ctx.lineTo(x + sway + w, y - height * t);
  }
  ctx.closePath();

  const funnelGrad = ctx.createLinearGradient(x, y, x, y - height);
  funnelGrad.addColorStop(0, 'rgba(100, 116, 139, 0.25)');
  funnelGrad.addColorStop(0.4, 'rgba(148, 163, 184, 0.15)');
  funnelGrad.addColorStop(1, 'rgba(203, 213, 225, 0.08)');
  ctx.fillStyle = funnelGrad;
  ctx.fill();

  const coreGrad = ctx.createLinearGradient(x, y, x, y - height);
  coreGrad.addColorStop(0, 'rgba(226, 232, 240, 0.18)');
  coreGrad.addColorStop(0.45, 'rgba(148, 163, 184, 0.12)');
  coreGrad.addColorStop(1, 'rgba(226, 232, 240, 0.02)');
  ctx.beginPath();
  ctx.moveTo(x - baseWidth * 0.48, y);
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const w = baseWidth * 0.48 + (topWidth * 0.65 - baseWidth * 0.48) * t;
    const sway = Math.sin(time * 0.006 + t * 7) * (8 + t * 18);
    ctx.lineTo(x + sway - w, y - height * t);
  }
  for (let i = segments; i >= 0; i--) {
    const t = i / segments;
    const w = baseWidth * 0.48 + (topWidth * 0.65 - baseWidth * 0.48) * t;
    const sway = Math.sin(time * 0.006 + t * 7 + 0.7) * (8 + t * 18);
    ctx.lineTo(x + sway + w, y - height * t);
  }
  ctx.closePath();
  ctx.fillStyle = coreGrad;
  ctx.fill();

  // Inner spiral lines
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.2)';
  ctx.lineWidth = 1.5;
  for (let s = 0; s < 5; s++) {
    ctx.beginPath();
    for (let i = 0; i <= segments; i++) {
      const t = i / segments;
      const w = baseWidth + (topWidth - baseWidth) * t;
      const spiralAngle =
        time * 0.006 + s * ((Math.PI * 2) / 3) + t * Math.PI * 3;
      const spiralX = Math.cos(spiralAngle) * w * 0.5;
      const sway = Math.sin(time * 0.004 + t * 4) * (10 + t * 15);
      const px = x + sway + spiralX;
      const py = y - height * t;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }

  // Draw funnel particles
  tornado.funnelParticles.forEach((emitter) => {
    drawEmitter(ctx, emitter, time);
  });

  // Draw dust at base
  drawEmitter(ctx, tornado.dustEmitter, time);

  // Base swirl glow
  const baseGlow = ctx.createRadialGradient(x, y, 0, x, y, baseWidth * 0.82);
  baseGlow.addColorStop(0, `rgba(226, 232, 240, ${0.16 * opacity})`);
  baseGlow.addColorStop(0.38, `rgba(148, 163, 184, ${0.14 * opacity})`);
  baseGlow.addColorStop(1, 'rgba(148, 163, 184, 0)');
  ctx.beginPath();
  ctx.arc(x, y, baseWidth * 0.82, 0, Math.PI * 2);
  ctx.fillStyle = baseGlow;
  ctx.fill();

  ctx.restore();
}

/* ── Cleanup check ───────────────────────────────────────────── */

export function isTornadoDead(tornado: TornadoInstance): boolean {
  return tornado.fadingOut && tornado.opacity <= 0;
}

export function startTornadoFade(tornado: TornadoInstance): void {
  if (tornado.fadingOut) return;
  tornado.fadingOut = true;
  tornado.fadeStart = Date.now();
  if (tornado.whirlSound) {
    tornado.whirlSound.stop();
    tornado.whirlSound = null;
  }
}

export function destroyTornado(tornado: TornadoInstance): void {
  if (tornado.whirlSound) {
    tornado.whirlSound.stop();
  }
  tornado.dustEmitter.active = false;
  tornado.funnelParticles.forEach((e) => {
    e.active = false;
  });
}
