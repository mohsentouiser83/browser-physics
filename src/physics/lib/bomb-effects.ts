import type { SceneObject } from '@/store/scene-store';
import type { Body as MatterBody, Render } from 'matter-js';

const FUSE_MS = 2000;

function drawFuse(ctx: CanvasRenderingContext2D, progress: number, time: number, radius: number) {
  ctx.save();
  ctx.translate(radius * 0.16, -radius * 0.82);
  ctx.rotate(-0.42);

  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.bezierCurveTo(10, -8, 22, -18, 34, -26);
  ctx.stroke();

  const sparkX = 34 * progress;
  const sparkY = -26 * progress;
  const flare = 8 + Math.sin(time * 0.05) * 2.5;

  ctx.translate(sparkX, sparkY);
  for (let puff = 0; puff < 3; puff += 1) {
    const drift = (time * 0.02 + puff * 9) % 14;
    ctx.beginPath();
    ctx.arc(9 + puff * 6, -8 - drift, 3 + puff, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(148, 163, 184, ${0.18 - puff * 0.04})`;
    ctx.fill();
  }

  for (let i = 0; i < 10; i += 1) {
    ctx.save();
    ctx.rotate((Math.PI / 5) * i + time * 0.012);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(flare + (i % 2 === 0 ? 4 : 0), 0);
    ctx.lineWidth = i % 2 === 0 ? 2.6 : 1.8;
    ctx.strokeStyle = i % 2 === 0 ? '#f97316' : '#fde68a';
    ctx.stroke();
    ctx.restore();
  }

  ctx.beginPath();
  ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
  ctx.fillStyle = '#fff7ed';
  ctx.fill();
  ctx.restore();
}

export function drawBombs(render: Render, bombs: Array<{ object: SceneObject; body: MatterBody }>, time: number) {
  const ctx = render.context;

  bombs.forEach(({ object, body }) => {
    const radius = body.circleRadius ?? object.radius ?? object.width / 2;
    const armedAt = object.armedAt ?? Date.now();
    const elapsed = Date.now() - armedAt;
    const progress = Math.min(elapsed / FUSE_MS, 1);
    const pulse = 1 + progress * 0.26 + Math.sin(time * 0.025) * 0.04;

    ctx.save();
    ctx.translate(body.position.x, body.position.y);
    ctx.rotate(body.angle);

    ctx.beginPath();
    ctx.arc(0, 0, radius * (pulse + 0.18), 0, Math.PI * 2);
    ctx.fillStyle = `rgba(239, 68, 68, ${0.05 + progress * 0.16})`;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, radius * pulse, 0, Math.PI * 2);
    ctx.strokeStyle = `rgba(251, 113, 133, ${0.18 + progress * 0.28})`;
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    const shell = ctx.createRadialGradient(-radius * 0.3, -radius * 0.36, radius * 0.16, 0, 0, radius);
    shell.addColorStop(0, '#4b5563');
    shell.addColorStop(0.52, '#111827');
    shell.addColorStop(1, '#000000');
    ctx.fillStyle = shell;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#64748b';
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(-radius * 0.24, -radius * 0.28, radius * 0.2, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.13)';
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, radius * 0.18, radius * 0.72, Math.PI * 0.1, Math.PI * 0.9);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.18)';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.beginPath();
    ctx.roundRect(-12, -radius - 9, 24, 18, 6);
    const cap = ctx.createLinearGradient(0, -radius - 9, 0, -radius + 9);
    cap.addColorStop(0, '#cbd5e1');
    cap.addColorStop(1, '#64748b');
    ctx.fillStyle = cap;
    ctx.fill();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    drawFuse(ctx, progress, time, radius);

    ctx.fillStyle = '#f8fafc';
    ctx.font = '700 15px Inter, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TNT', 0, 2);

    ctx.restore();
  });
}
