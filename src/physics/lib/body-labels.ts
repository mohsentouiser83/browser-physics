import type { SceneObject } from '@/store/scene-store';

export const DUMMY_PART_LABEL = '::';

export function getParentObjectId(label: string) {
  const separatorIndex = label.indexOf(DUMMY_PART_LABEL);
  return separatorIndex === -1 ? label : label.slice(0, separatorIndex);
}

export function findObjectForBodyLabel(objects: SceneObject[], label: string) {
  const objectId = getParentObjectId(label);
  return objects.find((entry) => entry.id === objectId);
}
