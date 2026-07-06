/* ───────────────────────────────────────────────────────────────
   Particle Engine – lightweight Canvas2D particle system

   Supports multiple emitter types: smoke, fire, sparks, dust,
   debris, generic circle particles, glow particles.
   Every particle has position, velocity, life, colour, size,
   and optional fade / shrink behaviour.
   ─────────────────────────────────────────────────────────────── */

export type ParticleColor = string;

export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  sizeEnd?: number;
  color: ParticleColor;
  colorEnd?: ParticleColor;
  opacity: number;
  opacityEnd?: number;
  gravity: number;
  friction: number;
  rotation: number;
  rotationSpeed: number;
  shape: 'circle' | 'rect' | 'line' | 'ring';
  glow?: boolean;
  glowColor?: string;
  glowSize?: number;
};

export type ParticleEmitterConfig = {
  x: number;
  y: number;
  rate: number;
  spread?: number;
  speed?: number;
  speedVariance?: number;
  angle?: number;
  angleVariance?: number;
  life?: number;
  lifeVariance?: number;
  size?: number;
  sizeEnd?: number;
  color: ParticleColor | ParticleColor[];
  colorEnd?: ParticleColor | ParticleColor[];
  opacity?: number;
  opacityEnd?: number;
  gravity?: number;
  friction?: number;
  rotationSpeed?: number;
  shape?: Particle['shape'];
  glow?: boolean;
  glowColor?: string;
  glowSize?: number;
  burst?: number;
  burstOnce?: boolean;
  maxParticles?: number;
};

export type ParticleEmitter = {
  id: string;
  config: ParticleEmitterConfig;
  particles: Particle[];
  active: boolean;
  age: number;
  accumulator: number;
};

let emitterId = 0;

function randomRange(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function pickColor(colors: ParticleColor | ParticleColor[]): ParticleColor {
  if (Array.isArray(colors)) {
    return colors[Math.floor(Math.random() * colors.length)];
  }
  return colors;
}

function lerpColor(a: string, b: string, t: number): string {
  // Simple hex lerp
  const parse = (c: string) => {
    if (c.startsWith('rgba')) {
      const m = c.match(/[\d.]+/g);
      return m ? m.map(Number) : [0, 0, 0, 1];
    }
    const hex = c.replace('#', '');
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
      1,
    ];
  };
  const ca = parse(a);
  const cb = parse(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * t);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * t);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * t);
  const alpha = ca[3] + (cb[3] - ca[3]) * t;
  return `rgba(${r},${g},${bl},${alpha.toFixed(2)})`;
}

function createParticle(cfg: ParticleEmitterConfig, cx: number, cy: number): Particle {
  const speed = cfg.speed ?? randomRange(1, 3);
  const angle =
    (cfg.angle ?? -Math.PI / 2) +
    randomRange(-(cfg.angleVariance ?? Math.PI / 4), cfg.angleVariance ?? Math.PI / 4);
  const life = cfg.life ?? randomRange(0.5, 1.5);
  const size = cfg.size ?? randomRange(3, 8);

  return {
    x: cx + randomRange(-(cfg.spread ?? 0), cfg.spread ?? 0),
    y: cy + randomRange(-(cfg.spread ?? 0), cfg.spread ?? 0),
    vx: Math.cos(angle) * speed * randomRange(0.7, 1.3),
    vy: Math.sin(angle) * speed * randomRange(0.7, 1.3),
    life,
    maxLife: life,
    size,
    sizeEnd: cfg.sizeEnd ?? size * 0.2,
    color: pickColor(cfg.color),
    colorEnd: cfg.colorEnd ? pickColor(cfg.colorEnd) : undefined,
    opacity: cfg.opacity ?? 1,
    opacityEnd: cfg.opacityEnd ?? 0,
    gravity: cfg.gravity ?? 0,
    friction: cfg.friction ?? 0.98,
    rotation: Math.random() * Math.PI * 2,
    rotationSpeed: cfg.rotationSpeed ?? 0,
    shape: cfg.shape ?? 'circle',
    glow: cfg.glow ?? false,
    glowColor: cfg.glowColor,
    glowSize: cfg.glowSize ?? size * 3,
  };
}

/* ── Emitter factory ─────────────────────────────────────────── */

export function createEmitter(config: ParticleEmitterConfig): ParticleEmitter {
  return {
    id: `emitter-${++emitterId}`,
    config: { ...config },
    particles: [],
    active: true,
    age: 0,
    accumulator: 0,
  };
}

/* ── Update ──────────────────────────────────────────────────── */

export function updateEmitter(emitter: ParticleEmitter, dt: number): void {
  if (!emitter.active) return;

  emitter.age += dt;

  // Spawn particles
  if (!emitter.config.burstOnce || emitter.particles.length === 0) {
    emitter.accumulator += dt * (emitter.config.rate ?? 30);

    const maxP = emitter.config.maxParticles ?? 300;
    while (emitter.accumulator >= 1 && emitter.particles.length < maxP) {
      emitter.accumulator -= 1;
      emitter.particles.push(
        createParticle(emitter.config, emitter.config.x, emitter.config.y),
      );
    }
  }

  // Burst
  if (emitter.config.burst && emitter.config.burstOnce && emitter.age < dt * 2) {
    const burst = emitter.config.burst;
    for (let i = 0; i < burst; i++) {
      emitter.particles.push(
        createParticle(emitter.config, emitter.config.x, emitter.config.y),
      );
    }
  }

  // Update particles
  for (let i = emitter.particles.length - 1; i >= 0; i--) {
    const p = emitter.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      emitter.particles.splice(i, 1);
      continue;
    }
    p.vy += p.gravity * dt;
    p.vx *= p.friction;
    p.vy *= p.friction;
    p.x += p.vx * dt * 60;
    p.y += p.vy * dt * 60;
    p.rotation += p.rotationSpeed * dt;
  }
}

/* ── Draw ────────────────────────────────────────────────────── */

export function drawEmitter(
  ctx: CanvasRenderingContext2D,
  emitter: ParticleEmitter,
  _time?: number,
): void {
  for (const p of emitter.particles) {
    const t = 1 - p.life / p.maxLife; // 0 → 1
    const currentSize = Math.max(0.5, p.size + (p.sizeEnd ?? p.size * 0.2 - p.size) * t);
    const currentOpacity = p.opacity + (p.opacityEnd ?? 0 - p.opacity) * t;
    const currentColor = p.colorEnd ? lerpColor(p.color, p.colorEnd, t) : p.color;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, currentOpacity));
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rotation);

    // Glow
    if (p.glow) {
      ctx.shadowColor = p.glowColor ?? currentColor;
      ctx.shadowBlur = p.glowSize ?? currentSize * 3;
    }

    ctx.fillStyle = currentColor;
    ctx.strokeStyle = currentColor;

    switch (p.shape) {
      case 'circle': {
        ctx.beginPath();
        ctx.arc(0, 0, currentSize, 0, Math.PI * 2);
        ctx.fill();
        break;
      }
      case 'rect': {
        ctx.fillRect(-currentSize, -currentSize * 0.5, currentSize * 2, currentSize);
        break;
      }
      case 'line': {
        ctx.lineWidth = Math.max(1, currentSize * 0.3);
        ctx.beginPath();
        ctx.moveTo(-currentSize, 0);
        ctx.lineTo(currentSize, 0);
        ctx.stroke();
        break;
      }
      case 'ring': {
        ctx.lineWidth = Math.max(1, currentSize * 0.25);
        ctx.beginPath();
        ctx.arc(0, 0, currentSize, 0, Math.PI * 2);
        ctx.stroke();
        break;
      }
    }

    ctx.shadowBlur = 0;
    ctx.restore();
  }
}

/* ── Convenience presets ──────────────────────────────────────── */

export function smokeEmitter(x: number, y: number): ParticleEmitter {
  return createEmitter({
    x,
    y,
    rate: 25,
    spread: 8,
    speed: 1.8,
    speedVariance: 1,
    angle: -Math.PI / 2,
    angleVariance: Math.PI / 3,
    life: 1.5,
    lifeVariance: 0.8,
    size: 14,
    sizeEnd: 40,
    color: ['#64748b', '#94a3b8', '#475569'],
    opacity: 0.5,
    opacityEnd: 0,
    gravity: -0.3,
    friction: 0.97,
    rotationSpeed: 0.5,
    shape: 'circle',
    maxParticles: 80,
  });
}

export function fireEmitter(x: number, y: number): ParticleEmitter {
  return createEmitter({
    x,
    y,
    rate: 40,
    spread: 6,
    speed: 3,
    speedVariance: 1.5,
    angle: -Math.PI / 2,
    angleVariance: Math.PI / 5,
    life: 0.5,
    lifeVariance: 0.3,
    size: 10,
    sizeEnd: 2,
    color: ['#f97316', '#ef4444', '#fbbf24', '#fff7ed'],
    opacity: 0.9,
    opacityEnd: 0,
    gravity: -0.8,
    friction: 0.96,
    shape: 'circle',
    glow: true,
    glowColor: '#f97316',
    glowSize: 20,
    maxParticles: 100,
  });
}

export function sparkEmitter(x: number, y: number, count = 20): ParticleEmitter {
  return createEmitter({
    x,
    y,
    rate: 0,
    burst: count,
    burstOnce: true,
    spread: 4,
    speed: 8,
    speedVariance: 4,
    angle: -Math.PI / 2,
    angleVariance: Math.PI,
    life: 0.6,
    lifeVariance: 0.3,
    size: 3,
    sizeEnd: 0.5,
    color: ['#fde68a', '#fbbf24', '#ffffff'],
    opacity: 1,
    opacityEnd: 0,
    gravity: 0.5,
    friction: 0.94,
    shape: 'circle',
    glow: true,
    glowColor: '#fbbf24',
    glowSize: 8,
    maxParticles: count,
  });
}

export function dustEmitter(x: number, y: number): ParticleEmitter {
  return createEmitter({
    x,
    y,
    rate: 15,
    spread: 30,
    speed: 0.6,
    speedVariance: 0.4,
    angle: -Math.PI / 2,
    angleVariance: Math.PI * 0.8,
    life: 2,
    lifeVariance: 1,
    size: 3,
    sizeEnd: 8,
    color: ['#a3866a', '#8b7355', '#c4a77d'],
    opacity: 0.35,
    opacityEnd: 0,
    gravity: -0.1,
    friction: 0.99,
    rotationSpeed: 0.2,
    shape: 'circle',
    maxParticles: 60,
  });
}

export function debrisEmitter(x: number, y: number, count = 30): ParticleEmitter {
  return createEmitter({
    x,
    y,
    rate: 0,
    burst: count,
    burstOnce: true,
    spread: 8,
    speed: 10,
    speedVariance: 6,
    angle: -Math.PI / 2,
    angleVariance: Math.PI,
    life: 1.2,
    lifeVariance: 0.5,
    size: 4,
    sizeEnd: 2,
    color: ['#6b5e4f', '#8b7355', '#5c4f3f', '#a3866a'],
    opacity: 0.9,
    opacityEnd: 0,
    gravity: 1.2,
    friction: 0.97,
    rotationSpeed: 8,
    shape: 'rect',
    maxParticles: count,
  });
}

export function explosionFlashEmitter(x: number, y: number, count = 15): ParticleEmitter {
  return createEmitter({
    x,
    y,
    rate: 0,
    burst: count,
    burstOnce: true,
    spread: 5,
    speed: 14,
    speedVariance: 6,
    angle: 0,
    angleVariance: Math.PI,
    life: 0.4,
    lifeVariance: 0.2,
    size: 6,
    sizeEnd: 0.5,
    color: ['#fde68a', '#ffffff', '#fbbf24'],
    opacity: 1,
    opacityEnd: 0,
    gravity: 0,
    friction: 0.92,
    shape: 'circle',
    glow: true,
    glowColor: '#fbbf24',
    glowSize: 25,
    maxParticles: count,
  });
}

export function shockwaveRingEmitter(x: number, y: number): ParticleEmitter {
  return createEmitter({
    x,
    y,
    rate: 0,
    burst: 1,
    burstOnce: true,
    spread: 0,
    speed: 0,
    life: 0.8,
    size: 10,
    sizeEnd: 250,
    color: 'rgba(255,255,255,0.6)',
    opacity: 0.8,
    opacityEnd: 0,
    gravity: 0,
    friction: 1,
    shape: 'ring',
    maxParticles: 1,
  });
}

/* ── Fire trail for meteor ───────────────────────────────────── */

export function meteorTrailEmitter(x: number, y: number): ParticleEmitter {
  return createEmitter({
    x,
    y,
    rate: 35,
    spread: 4,
    speed: 0.8,
    speedVariance: 0.5,
    angle: Math.PI / 2,
    angleVariance: Math.PI / 3,
    life: 0.7,
    lifeVariance: 0.3,
    size: 8,
    sizeEnd: 18,
    color: ['#f97316', '#ef4444', '#fbbf24', '#7c2d12'],
    opacity: 0.7,
    opacityEnd: 0,
    gravity: -0.2,
    friction: 0.98,
    shape: 'circle',
    glow: true,
    glowColor: '#f97316',
    glowSize: 15,
    maxParticles: 80,
  });
}

export function meteorSmokeEmitter(x: number, y: number): ParticleEmitter {
  return createEmitter({
    x,
    y,
    rate: 12,
    spread: 6,
    speed: 0.5,
    speedVariance: 0.3,
    angle: -Math.PI / 2,
    angleVariance: Math.PI / 3,
    life: 1.8,
    lifeVariance: 0.6,
    size: 12,
    sizeEnd: 35,
    color: ['#475569', '#64748b', '#334155'],
    opacity: 0.35,
    opacityEnd: 0,
    gravity: -0.15,
    friction: 0.99,
    shape: 'circle',
    maxParticles: 40,
  });
}

/* ── Black hole accretion particles ────────────────────────────── */

export function accretionParticleEmitter(x: number, y: number): ParticleEmitter {
  return createEmitter({
    x,
    y,
    rate: 8,
    spread: 80,
    speed: 0.3,
    speedVariance: 0.2,
    angle: 0,
    angleVariance: Math.PI * 2,
    life: 3,
    lifeVariance: 1,
    size: 2,
    sizeEnd: 0.3,
    color: ['#a78bfa', '#818cf8', '#6366f1', '#c084fc', '#fbbf24'],
    opacity: 0.7,
    opacityEnd: 0,
    gravity: 0,
    friction: 0.999,
    rotationSpeed: 6,
    shape: 'circle',
    glow: true,
    glowColor: '#818cf8',
    glowSize: 8,
    maxParticles: 80,
  });
}
