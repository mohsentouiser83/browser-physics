/* ───────────────────────────────────────────────────────────────
   Meteor Strike Tool

   A cinematic meteor that falls from the sky, trails fire and
   smoke, impacts the ground with a massive explosion, shockwave,
   camera shake, debris, screen flash, and burn mark.
   ─────────────────────────────────────────────────────────────── */

import { Body, Vector, type Body as MatterBody, type Render } from 'matter-js';
import {
  type ParticleEmitter,
  updateEmitter,
  drawEmitter,
  meteorTrailEmitter,
  meteorSmokeEmitter,
  fireEmitter,
  smokeEmitter,
  sparkEmitter,
  debrisEmitter,
  explosionFlashEmitter,
  shockwaveRingEmitter,
} from '@/effects/particle-engine';
import type { AudioManager } from '@/audio/audio-manager';
import {
  getDistanceFalloff,
  getMassResponse,
} from '@/physics/lib/material-response';

/* ── constants ────────────────────────────────────────────────── */

const METEOR_RADIUS = 30;
const METEOR_SPEED = 8;
const METEOR_ACCELERATION = 0.42;
const METEOR_DRAG = 0.0009;
const EXPLOSION_RADIUS = 350;
const EXPLOSION_POWER = 0.11;
const BURN_MARK_RADIUS = 80;
const SHAKE_DURATION = 600;
const SHAKE_INTENSITY = 12;

/* ── Meteor instance ─────────────────────────────────────────── */

export type MeteorState = 'falling' | 'impact' | 'done';

export type MeteorInstance = {
  id: string;
  x: number;
  y: number;
  targetY: number;
  vx: number;
  vy: number;
  radius: number;
  state: MeteorState;
  createdAt: number;
  impactTime: number | null;
  trailEmitter: ParticleEmitter;
  smokeEmitter: ParticleEmitter;
  explosionEmitters: ParticleEmitter[];
  whooshSound: ReturnType<AudioManager['startLoop']> | null;
  rotation: number;
};

export function createMeteor(
  x: number,
  targetY: number,
  _audio: AudioManager,
): MeteorInstance {
  void _audio;
  return {
    id: `meteor-${Date.now()}`,
    x,
    y: -100,
    targetY,
    vx: (Math.random() - 0.5) * 1.5,
    vy: METEOR_SPEED,
    radius: METEOR_RADIUS,
    state: 'falling',
    createdAt: Date.now(),
    impactTime: null,
    trailEmitter: meteorTrailEmitter(x, -100),
    smokeEmitter: meteorSmokeEmitter(x, -100),
    explosionEmitters: [],
    whooshSound: null,
    rotation: 0,
  };
}

/* ── Physics: explosion impulse ───────────────────────────────── */

export function applyMeteorImpact(
  meteor: MeteorInstance,
  bodies: MatterBody[],
  audio: AudioManager,
): ParticleEmitter[] {
  if (meteor.state !== 'impact') return [];
  if (meteor.impactTime) return [];

  meteor.impactTime = Date.now();
  const ix = meteor.x;
  const iy = meteor.y;

  // Audio
  audio.play('meteor-explosion');
  audio.play('shockwave-boom');

  // Camera shake & flash handled externally via effect pulse

  // Apply impulse to nearby bodies
  bodies.forEach((body) => {
    if (body.isStatic || body.label?.startsWith('meteor')) return;
    const offset = Vector.sub(body.position, { x: ix, y: iy });
    const distance = Math.max(Vector.magnitude(offset), 12);
    if (distance > EXPLOSION_RADIUS) return;
    const direction = Vector.normalise(offset);
    const forceFalloff = getDistanceFalloff(distance, EXPLOSION_RADIUS, 1.55);
    const strength = forceFalloff * EXPLOSION_POWER * getMassResponse(body);
    Body.applyForce(body, body.position, {
      x: direction.x * strength,
      y: direction.y * strength - strength * 0.36,
    });
    Body.setAngularVelocity(
      body,
      body.angularVelocity + direction.x * 0.42 * forceFalloff,
    );
  });

  // Create explosion particle emitters
  meteor.explosionEmitters = [
    fireEmitter(ix, iy),
    smokeEmitter(ix, iy),
    sparkEmitter(ix, iy, 40),
    debrisEmitter(ix, iy, 35),
    explosionFlashEmitter(ix, iy, 20),
    shockwaveRingEmitter(ix, iy),
  ];

  return meteor.explosionEmitters;
}

/* ── Update ──────────────────────────────────────────────────── */

export function updateMeteor(
  meteor: MeteorInstance,
  dt: number,
  now: number,
  audio: AudioManager,
): { shake: { intensity: number; duration: number } | null; flash: boolean } {
  let shake: { intensity: number; duration: number } | null = null;
  let flash = false;

  if (meteor.state === 'falling') {
    // Start whoosh sound
    if (!meteor.whooshSound) {
      meteor.whooshSound = audio.startLoop('meteor-whoosh');
    }

    meteor.vy += METEOR_ACCELERATION * dt * 60;
    meteor.vx *= 1 - METEOR_DRAG * dt * 60;
    meteor.x += meteor.vx * dt * 60;
    meteor.y += meteor.vy * dt * 60;
    meteor.rotation += 0.02 * dt * 60;
    meteor.whooshSound.setIntensity(Math.min(1.3, meteor.vy / 12));

    // Update trail emitters to follow meteor
    meteor.trailEmitter.config.x = meteor.x;
    meteor.trailEmitter.config.y = meteor.y - meteor.radius;
    meteor.smokeEmitter.config.x = meteor.x;
    meteor.smokeEmitter.config.y = meteor.y - meteor.radius - 10;

    updateEmitter(meteor.trailEmitter, dt);
    updateEmitter(meteor.smokeEmitter, dt);

    // Check if reached target
    if (meteor.y >= meteor.targetY) {
      meteor.state = 'impact';
      meteor.y = meteor.targetY;
      if (meteor.whooshSound) {
        meteor.whooshSound.stop();
        meteor.whooshSound = null;
      }
      shake = { intensity: SHAKE_INTENSITY, duration: SHAKE_DURATION };
      flash = true;
    }
  } else if (meteor.state === 'impact') {
    // Stop trail emitters
    meteor.trailEmitter.active = false;
    meteor.smokeEmitter.active = false;
    updateEmitter(meteor.trailEmitter, dt);
    updateEmitter(meteor.smokeEmitter, dt);

    // Update explosion emitters
    let allDone = true;
    meteor.explosionEmitters.forEach((emitter) => {
      updateEmitter(emitter, dt);
      if (emitter.particles.length > 0) allDone = false;
    });

    if (allDone && meteor.impactTime && now - meteor.impactTime > 2000) {
      meteor.state = 'done';
    }
  }

  return { shake, flash };
}

/* ── Draw ───────────────────────────────────────────────────── */

export function drawMeteor(
  render: Render,
  meteor: MeteorInstance,
  time: number,
): void {
  const ctx = render.context;

  if (meteor.state === 'falling') {
    // Draw trail particles
    drawEmitter(ctx, meteor.trailEmitter, time);
    drawEmitter(ctx, meteor.smokeEmitter, time);

    // Draw meteor body
    ctx.save();
    ctx.translate(meteor.x, meteor.y);
    ctx.rotate(meteor.rotation);

    const r = meteor.radius;

    // Outer fire glow
    const glowGrad = ctx.createRadialGradient(0, 0, r * 0.5, 0, 0, r * 2.5);
    glowGrad.addColorStop(0, 'rgba(249, 115, 22, 0.3)');
    glowGrad.addColorStop(0.5, 'rgba(239, 68, 68, 0.1)');
    glowGrad.addColorStop(1, 'rgba(239, 68, 68, 0)');
    ctx.beginPath();
    ctx.arc(0, 0, r * 2.5, 0, Math.PI * 2);
    ctx.fillStyle = glowGrad;
    ctx.fill();

    // Rocky body
    const bodyGrad = ctx.createRadialGradient(
      -r * 0.2,
      -r * 0.2,
      r * 0.1,
      0,
      0,
      r,
    );
    bodyGrad.addColorStop(0, '#78716c');
    bodyGrad.addColorStop(0.4, '#57534e');
    bodyGrad.addColorStop(0.7, '#44403c');
    bodyGrad.addColorStop(1, '#1c1917');
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = bodyGrad;
    ctx.fill();

    // Burning edge
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 3;
    ctx.shadowColor = '#f97316';
    ctx.shadowBlur = 15;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Surface craters
    const craters = [
      { cx: -r * 0.3, cy: -r * 0.2, cr: r * 0.18 },
      { cx: r * 0.25, cy: r * 0.15, cr: r * 0.14 },
      { cx: r * 0.1, cy: -r * 0.4, cr: r * 0.1 },
    ];
    craters.forEach(({ cx, cy, cr }) => {
      ctx.beginPath();
      ctx.arc(cx, cy, cr, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
      ctx.fill();
    });

    ctx.restore();
  } else if (meteor.state === 'impact') {
    // Draw explosion emitters
    meteor.explosionEmitters.forEach((emitter) => {
      drawEmitter(ctx, emitter, time);
    });

    // Draw burn mark
    if (meteor.impactTime) {
      const elapsed = Date.now() - meteor.impactTime;
      const markOpacity = Math.max(0, 0.4 - elapsed * 0.0002);
      ctx.save();
      ctx.globalAlpha = markOpacity;
      const burnGrad = ctx.createRadialGradient(
        meteor.x,
        meteor.y,
        0,
        meteor.x,
        meteor.y,
        BURN_MARK_RADIUS,
      );
      burnGrad.addColorStop(0, '#1c1917');
      burnGrad.addColorStop(0.5, '#292524');
      burnGrad.addColorStop(0.8, 'rgba(120, 113, 108, 0.3)');
      burnGrad.addColorStop(1, 'rgba(120, 113, 108, 0)');
      ctx.beginPath();
      ctx.arc(meteor.x, meteor.y, BURN_MARK_RADIUS, 0, Math.PI * 2);
      ctx.fillStyle = burnGrad;
      ctx.fill();
      ctx.restore();
    }
  }
}

export function isMeteorDone(meteor: MeteorInstance): boolean {
  return meteor.state === 'done';
}

export function destroyMeteor(meteor: MeteorInstance): void {
  if (meteor.whooshSound) {
    meteor.whooshSound.stop();
  }
  meteor.trailEmitter.active = false;
  meteor.smokeEmitter.active = false;
  meteor.explosionEmitters.forEach((e) => {
    e.active = false;
  });
}
