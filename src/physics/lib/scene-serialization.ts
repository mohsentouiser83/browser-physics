import { useSceneStore } from '@/store/scene-store';

export function serializeScene() {
  const scene = useSceneStore.getState();
  return JSON.stringify({
    coordinateSystem: 'origin: top-left, +x right, +y down',
    gravityScale: scene.gravityScale,
    objectCount: scene.objects.length,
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
  });
}
