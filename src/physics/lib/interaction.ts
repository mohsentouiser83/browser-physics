import {
  Body,
  Query,
  Vector,
  type Body as MatterBody,
  type Render,
} from 'matter-js';
import { findObjectForBodyLabel } from '@/physics/lib/body-labels';
import type { SceneObject } from '@/store/scene-store';

const PICKUP_RADIUS = 58;
const DROP_MAX_SPEED = 16;

export type InteractableTarget = {
  object: SceneObject;
  body: MatterBody;
  distance: number;
};

export type HeldObject = InteractableTarget & {
  pointerOffset: Vector;
  lastPointer: Vector;
  isWeapon: boolean;
};

function distanceToBounds(point: Vector, body: MatterBody) {
  const dx = Math.max(
    body.bounds.min.x - point.x,
    0,
    point.x - body.bounds.max.x,
  );
  const dy = Math.max(
    body.bounds.min.y - point.y,
    0,
    point.y - body.bounds.max.y,
  );
  return Math.hypot(dx, dy);
}

export function clampVector(vector: Vector, maxMagnitude: number) {
  const magnitude = Vector.magnitude(vector);
  if (magnitude <= maxMagnitude || magnitude === 0) {
    return vector;
  }
  return Vector.mult(Vector.normalise(vector), maxMagnitude);
}

export function getCanvasPoint(
  render: Render,
  event: PointerEvent | MouseEvent,
): Vector {
  const rect = render.canvas.getBoundingClientRect();
  const scaleX = render.canvas.width / Math.max(1, rect.width);
  const scaleY = render.canvas.height / Math.max(1, rect.height);
  return {
    x: (event.clientX - rect.left) * scaleX,
    y: (event.clientY - rect.top) * scaleY,
  };
}

function getInteractableBodies(
  bodies: Map<string, MatterBody>,
  objects: SceneObject[],
) {
  return Array.from(bodies.values()).filter((body) => {
    if (body.isStatic) {
      return false;
    }
    return Boolean(findObjectForBodyLabel(objects, body.label));
  });
}

export function findInteractableTarget(
  point: Vector,
  bodies: Map<string, MatterBody>,
  objects: SceneObject[],
): InteractableTarget | null {
  const interactableBodies = getInteractableBodies(bodies, objects);
  const directHit = Query.point(interactableBodies, point)
    .reverse()
    .find((body) => findObjectForBodyLabel(objects, body.label));

  if (directHit) {
    const object = findObjectForBodyLabel(objects, directHit.label);
    if (object) {
      return { object, body: directHit, distance: 0 };
    }
  }

  let nearest: InteractableTarget | null = null;
  interactableBodies.forEach((body) => {
    const object = findObjectForBodyLabel(objects, body.label);
    if (!object) {
      return;
    }
    const boundsDistance = distanceToBounds(point, body);
    const centerDistance = Vector.magnitude(Vector.sub(point, body.position));
    const distance = Math.min(boundsDistance, centerDistance);
    if (
      distance <= PICKUP_RADIUS &&
      (!nearest || distance < nearest.distance)
    ) {
      nearest = { object, body, distance };
    }
  });

  return nearest;
}

export function wakeAndStabilizeBody(body: MatterBody, hardStop = false) {
  Body.setAngularVelocity(body, 0);
  if (hardStop) {
    Body.setVelocity(body, { x: 0, y: 0 });
    return;
  }
  Body.setVelocity(body, clampVector(body.velocity, DROP_MAX_SPEED));
}
