/* ───────────────────────────────────────────────────────────────
   Black Hole Tool

   Creates a black hole with:
   • Animated event horizon (dark core with distortion)
   • Glowing accretion disk (rotating ring of light)
   • Rotating particles spiralling inward
   • Strong gravitational pull (inverse‑square‑ish)
   • Force increases as objects approach
   • Objects rotate while falling inward
   • Objects disappear after reaching the centre
   • Ambient deep‑space drone sound
   • Smooth fade in / out
   ─────────────────────────────────────────────────────────────── */

import { Body, Vector, type Body as MatterBody, type Render } from 'matter-js';
import {
  type ParticleEmitter,
  createEmitter,
  updateEmitter,
  drawEmitter,
  accretionParticleEmitter,
} from '@/effects/particle-engine';
import type { AudioManager } from '@/audio/audio-manager';
import {
  getDistanceFalloff,
  getInertiaResponse,
  getMassResponse,
} from '@/physics/lib/material-response';

/* ── constants ────────────────────────────────────────────────── */

const EVENT_HORIZON_RADIUS = 22;
const ACCRETION_INNER = 28;
const ACCRETION_OUTER = 80;
const GRAVITY_STRENGTH = 0.0014;
const MAX_PULL_RADIUS = 340;
const DESTROY_RADIUS = 18;
const FADE_DURATION = 1200;
const SPIRAL_SPEED = 0.004;
const SPIRAL_PULL_RATIO = 0.52;

/* ── Black hole instance ──────────────────────────────────────── */

export type BlackHoleInstance = {
  id: string;
  x: number;
  y: number;
  createdAt: number;
  fadingOut: boolean;
  fadeStart: number;
  opacity: number;
  accretionDiskAngle: number;
  accretionEmitter: ParticleEmitter;
  hazeEmitter: ParticleEmitter;
  ambientSound: ReturnType<AudioManager['startLoop']> | null;
  destroyedBodyIds: string[];
};

export function createBlackHole(
  x: number,
  y: number,
  _audio: AudioManager,
): BlackHoleInstance {
  void _audio;
  const accretionEmitter = accretionParticleEmitter(x, y);
  const hazeEmitter = createEmitter({
    x,
    y,
    rate: 22,
    spread: 18,
    speed: 1.2,
    speedVariance: 0.9,
    angle: -Math.PI / 2,
    angleVariance: Math.PI,
    life: 2.8,
    lifeVariance: 1.2,
    size: 16,
    sizeEnd: 46,
    color: [
      'rgba(30, 41, 59, 0.85)',
      'rgba(51, 65, 85, 0.82)',
      'rgba(88, 28, 135, 0.45)',
    ],
    opacity: 0.26,
    opacityEnd: 0,
    gravity: -0.06,
    friction: 0.985,
    rotationSpeed: 0.7,
    shape: 'circle',
    maxParticles: 120,
  });

  return {
    id: `blackhole-${Date.now()}`,
    x,
    y,
    createdAt: Date.now(),
    fadingOut: false,
    fadeStart: 0,
    opacity: 0,
    accretionDiskAngle: 0,
    accretionEmitter,
    hazeEmitter,
    ambientSound: null,
    destroyedBodyIds: [],
  };
}

/* ── Physics: gravitational pull ─────────────────────────────── */

export function applyBlackHoleForces(
  blackHole: BlackHoleInstance,
  bodies: MatterBody[],
  audio: AudioManager,
): string[] {
  if (blackHole.opacity < 0.1) return [];

  const destroyed: string[] = [];
  const bx = blackHole.x;
  const by = blackHole.y;

  bodies.forEach((body) => {
    if (body.isStatic || body.label?.startsWith('blackhole')) return;

    const offset = Vector.sub(body.position, { x: bx, y: by });
    const distance = Math.max(Vector.magnitude(offset), 1);

    // Destroy objects that reach the centre
    if (distance < DESTROY_RADIUS) {
      destroyed.push(body.label ?? '');
      audio.play('blackhole-devour');
      return;
    }

    if (distance > MAX_PULL_RADIUS) return;

    // Gravitational force: stronger when closer (inverse-square-ish)
    const normalizedDist = Math.max(0.08, distance / MAX_PULL_RADIUS);
    const radialFalloff =
      0.22 + getDistanceFalloff(distance, MAX_PULL_RADIUS, 0.9);
    const forceMagnitude =
      GRAVITY_STRENGTH *
      (1 / (normalizedDist * normalizedDist + 0.03)) *
      radialFalloff *
      blackHole.opacity;
    const clampedForce = Math.min(forceMagnitude, 0.018);
    const massResponse = getMassResponse(body);
    const inertiaResponse = getInertiaResponse(body);

    // Pull towards centre
    const direction = Vector.normalise(offset);
    Body.applyForce(body, body.position, {
      x: -direction.x * clampedForce * massResponse,
      y: -direction.y * clampedForce * massResponse,
    });

    // Tangential force (spiral)
    const tangent = { x: -direction.y, y: direction.x };
    const spiralStrength =
      clampedForce * SPIRAL_PULL_RATIO * Math.max(0.3, normalizedDist);
    Body.applyForce(body, body.position, {
      x: tangent.x * spiralStrength * massResponse,
      y: tangent.y * spiralStrength * massResponse,
    });

    body.torque +=
      (tangent.x * body.velocity.x + tangent.y * body.velocity.y) *
      0.00018 *
      inertiaResponse;
  });

  return destroyed;
}

/* ── Update ──────────────────────────────────────────────────── */

export function updateBlackHole(
  blackHole: BlackHoleInstance,
  dt: number,
  now: number,
): void {
  // Fade in / out
  if (!blackHole.fadingOut) {
    const age = now - blackHole.createdAt;
    blackHole.opacity = Math.min(1, age / FADE_DURATION);
  } else {
    const fadeElapsed = now - blackHole.fadeStart;
    blackHole.opacity = Math.max(0, 1 - fadeElapsed / FADE_DURATION);
  }

  // Rotate accretion disk
  blackHole.accretionDiskAngle += SPIRAL_SPEED * dt * 60;

  // Update accretion particles
  blackHole.accretionEmitter.config.x = blackHole.x;
  blackHole.accretionEmitter.config.y = blackHole.y;
  updateEmitter(blackHole.accretionEmitter, dt);
  blackHole.hazeEmitter.config.x = blackHole.x + Math.cos(now * 0.0024) * 8;
  blackHole.hazeEmitter.config.y = blackHole.y + Math.sin(now * 0.0018) * 8;
  updateEmitter(blackHole.hazeEmitter, dt);
  blackHole.ambientSound?.setIntensity(0.5 + blackHole.opacity * 0.5);
}

/* ── Draw ───────────────────────────────────────────────────── */

export function drawBlackHole(
  render: Render,
  blackHole: BlackHoleInstance,
  time: number,
): void {
  if (blackHole.opacity < 0.01) return;

  const ctx = render.context;
  const { x, y, opacity, accretionDiskAngle } = blackHole;

  ctx.save();
  ctx.globalAlpha = opacity;

  // Outer gravitational distortion rings
  for (let ring = 5; ring >= 0; ring--) {
    const ringRadius = ACCRETION_OUTER + ring * 26;
    const ringOpacity = 0.035 + Math.sin(time * 0.0022 + ring) * 0.02;
    ctx.beginPath();
    ctx.arc(x, y, ringRadius, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(139, 92, 246, ${ringOpacity})`;
    ctx.lineWidth = 1.5 + ring * 0.12;
    ctx.stroke();
  }

  // Space distortion effect (radial warp lines)
  ctx.strokeStyle = `rgba(99, 102, 241, ${0.08 * opacity})`;
  ctx.lineWidth = 1;
  for (let i = 0; i < 18; i++) {
    const angle = ((Math.PI * 2) / 18) * i + time * 0.0012;
    const innerR = ACCRETION_INNER;
    const outerR = MAX_PULL_RADIUS * 0.72;
    const wobble = Math.sin(time * 0.003 + i) * 12;
    ctx.beginPath();
    ctx.moveTo(
      x + Math.cos(angle) * innerR + wobble,
      y + Math.sin(angle) * innerR + wobble,
    );
    ctx.quadraticCurveTo(
      x + Math.cos(angle + 0.2) * (innerR + outerR) * 0.5,
      y + Math.sin(angle + 0.2) * (innerR + outerR) * 0.5,
      x + Math.cos(angle) * outerR,
      y + Math.sin(angle) * outerR,
    );
    ctx.stroke();
  }

  // Accretion disk glow
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(accretionDiskAngle);

  // Outer glow
  const diskGlow = ctx.createRadialGradient(
    0,
    0,
    ACCRETION_INNER,
    0,
    0,
    ACCRETION_OUTER + 20,
  );
  diskGlow.addColorStop(0, 'rgba(168, 85, 247, 0.4)');
  diskGlow.addColorStop(0.4, 'rgba(139, 92, 246, 0.2)');
  diskGlow.addColorStop(0.7, 'rgba(99, 102, 241, 0.1)');
  diskGlow.addColorStop(1, 'rgba(99, 102, 241, 0)');
  ctx.beginPath();
  ctx.arc(0, 0, ACCRETION_OUTER + 20, 0, Math.PI * 2);
  ctx.fillStyle = diskGlow;
  ctx.fill();

  // Accretion disk ring (drawn as ellipse for 3D feel)
  const diskSegments = 60;
  for (let layer = 0; layer < 3; layer++) {
    ctx.beginPath();
    for (let i = 0; i <= diskSegments; i++) {
      const angle = ((Math.PI * 2) / diskSegments) * i;
      const r =
        ACCRETION_INNER +
        (ACCRETION_OUTER - ACCRETION_INNER) *
          ((Math.sin(angle * 2 + time * 0.005 + layer) + 1) / 2);
      const px = Math.cos(angle) * r;
      const py = Math.sin(angle) * r * 0.35; // Flattened for perspective
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    const colors = [
      `rgba(251, 191, 36, ${0.15 + layer * 0.05})`,
      `rgba(251, 146, 60, ${0.12 + layer * 0.04})`,
      `rgba(168, 85, 247, ${0.1 + layer * 0.03})`,
    ] as const;
    const strokeColor = colors[layer] ?? 'rgba(168, 85, 247, 0.18)';
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 3 - layer * 0.5;
    ctx.shadowColor = strokeColor;
    ctx.shadowBlur = 10;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }

  ctx.restore();

  drawEmitter(ctx, blackHole.hazeEmitter, time);
  // Draw accretion particles
  drawEmitter(ctx, blackHole.accretionEmitter, time);

  // Event horizon (dark core)
  const coreGrad = ctx.createRadialGradient(
    x,
    y,
    0,
    x,
    y,
    EVENT_HORIZON_RADIUS + 8,
  );
  coreGrad.addColorStop(0, '#000000');
  coreGrad.addColorStop(0.7, '#000000');
  coreGrad.addColorStop(0.85, 'rgba(88, 28, 135, 0.3)');
  coreGrad.addColorStop(1, 'rgba(139, 92, 246, 0)');
  ctx.beginPath();
  ctx.arc(x, y, EVENT_HORIZON_RADIUS + 8, 0, Math.PI * 2);
  ctx.fillStyle = coreGrad;
  ctx.fill();

  // Inner event horizon ring (photon sphere)
  const photonRing = ctx.createRadialGradient(
    x,
    y,
    EVENT_HORIZON_RADIUS - 2,
    x,
    y,
    EVENT_HORIZON_RADIUS + 3,
  );
  photonRing.addColorStop(0, 'rgba(251, 191, 36, 0)');
  photonRing.addColorStop(0.5, `rgba(251, 191, 36, ${0.35 * opacity})`);
  photonRing.addColorStop(1, 'rgba(251, 191, 36, 0)');
  ctx.beginPath();
  ctx.arc(x, y, EVENT_HORIZON_RADIUS + 1, 0, Math.PI * 2);
  ctx.fillStyle = photonRing;
  ctx.fill();

  ctx.restore();
}

/* ── Cleanup ────────────────────────────────────────────────── */

export function isBlackHoleDead(blackHole: BlackHoleInstance): boolean {
  return blackHole.fadingOut && blackHole.opacity <= 0;
}

export function startBlackHoleFade(blackHole: BlackHoleInstance): void {
  if (blackHole.fadingOut) return;
  blackHole.fadingOut = true;
  blackHole.fadeStart = Date.now();
  if (blackHole.ambientSound) {
    blackHole.ambientSound.stop();
    blackHole.ambientSound = null;
  }
}

export function destroyBlackHole(blackHole: BlackHoleInstance): void {
  if (blackHole.ambientSound) {
    blackHole.ambientSound.stop();
  }
  blackHole.accretionEmitter.active = false;
  blackHole.hazeEmitter.active = false;
}
