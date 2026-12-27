/// <reference lib="webworker" />
import { buildBody, type OutfitParams } from './bodySdf';
import { generateBodyMesh } from './mesher';
import type { BodyParams } from './skeleton';

self.onmessage = (e: MessageEvent<{ id: number; params: BodyParams; outfit: OutfitParams; voxel: number }>) => {
  const { id, params, outfit, voxel } = e.data;
  const mesh = generateBodyMesh(buildBody(params, outfit), voxel);
  const transfer = [mesh.position, mesh.normal, mesh.skinIndex, mesh.skinWeight, mesh.garment, mesh.extra, mesh.bone, mesh.index].map((a) => a.buffer);
  (self as unknown as Worker).postMessage({ id, mesh }, transfer);
};
