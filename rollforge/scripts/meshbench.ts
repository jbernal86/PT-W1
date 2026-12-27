import { buildBody, DEFAULT_OUTFIT } from '../src/engine/bodySdf';
import { generateBodyMesh } from '../src/engine/mesher';
for (const voxel of [0.009, 0.0065, 0.005]) {
  for (const attire of ['gi', 'nogi'] as const) {
    const m = generateBodyMesh(buildBody({ sex: 'm', height: 1.8, build: 0 }, { ...DEFAULT_OUTFIT, attire }), voxel);
    let ymin = 9, ymax = -9; for (let i = 1; i < m.position.length; i += 3) { ymin = Math.min(ymin, m.position[i]); ymax = Math.max(ymax, m.position[i]); }
    console.log(attire, voxel, m.stats, 'y', ymin.toFixed(3), ymax.toFixed(3));
  }
}
