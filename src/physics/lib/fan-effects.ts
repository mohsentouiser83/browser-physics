import { Body, Vector, type Body as MatterBody, type Render } from 'matter-js';

const AIRFLOW_LENGTH = 320;
const AIRFLOW_WIDTH = 112;

function getDirection(fan: MatterBody) {
  return Vector.normalise(Vector.rotate({ x: 1, y: 0 }, fan.angle));
}

export function applyFanForces(fans: MatterBody[], bodies: MatterBody[]) {
  fans.forEach((fan) => {
    const direction = getDirection(fan);

    bodies.forEach((body) => {
      if (body.isStatic || body.label === fan.label) {
        return;
      }

      const offset = Vector.sub(body.position, fan.position);
      const forward = Vector.dot(offset, direction);
      if (forward < 18 || forward > AIRFLOW_LENGTH) {
        return;
      }

      const lateral = Math.abs(offset.x * -direction.y + offset.y * direction.x);
      const spread = AIRFLOW_WIDTH + forward * 0.12;
      if (lateral > spread) {
        return;
      }

      const distanceFalloff = 1 - forward / AIRFLOW_LENGTH;
      const widthFalloff = 1 - lateral / spread;
      const force = 0.002 + distanceFalloff * widthFalloff * 0.0065;

      Body.applyForce(body, body.position, {
        x: direction.x * force,
        y: direction.y * force,
      });
    });

    Body.applyForce(fan, fan.position, {
      x: -direction.x * 0.00035,
      y: -direction.y * 0.00035,
    });
  });
}

export function drawFans(render: Render, fans: MatterBody[], time: number) {
  const ctx = render.context;

  fans.forEach((fan, index) => {
    const radius = fan.circleRadius ?? 46;
    const airflowSeed = ((time * 0.18) + index * 22) % 30;

    ctx.save();
    ctx.translate(fan.position.x, fan.position.y);
    ctx.rotate(fan.angle);

    ctx.strokeStyle = 'rgba(96, 165, 250, 0.26)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    for (let row = -2; row <= 2; row += 1) {
      const rowOffset = row * 24;
      const start = radius + 18 + ((airflowSeed + row * 7 + 30) % 30);
      ctx.beginPath();
      ctx.moveTo(start, rowOffset);
      ctx.bezierCurveTo(start + 24, rowOffset - 7, start + 58, rowOffset + 7, start + 96, rowOffset);
      ctx.stroke();
    }

    ctx.fillStyle = '#94a3b8';
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(-9, radius * 0.52, 18, 28, 8);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, radius * 0.88, 34, 10, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = 'rgba(71, 85, 105, 0.24)';
    ctx.lineWidth = 1.4;
    for (let ring = 0.3; ring <= 0.9; ring += 0.2) {
      ctx.beginPath();
      ctx.arc(0, 0, radius * ring, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let spoke = 0; spoke < 8; spoke += 1) {
      ctx.save();
      ctx.rotate((Math.PI / 4) * spoke);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(radius * 0.92, 0);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.rotate(time * 0.02 + index);
    for (let blade = 0; blade < 4; blade += 1) {
      ctx.save();
      ctx.rotate((Math.PI / 2) * blade);
      ctx.fillStyle = '#60a5fa';
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.quadraticCurveTo(radius * 0.34, -16, radius * 0.56, 0);
      ctx.quadraticCurveTo(radius * 0.3, 13, -6, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.arc(0, 0, 10, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  });
}
