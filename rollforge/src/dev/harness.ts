// Bare engine harness used by automated screenshot checks (scripts/shots.mjs). Not part of the app UI.
import { Stage } from '../engine/stage';
import { ALL_DEMOS, AVATAR_IDLE } from '../demos';
import type { CameraPreset } from '../engine/demo';
import type { EnvironmentId } from '../engine/environments';

const q = new URLSearchParams(location.search);
const stage = new Stage(document.getElementById('stage')!, {
  quality: (q.get('q') as 'low' | 'medium' | 'high') ?? 'high',
  environment: (q.get('env') as EnvironmentId) ?? 'forge',
});
const api = {
  stage,
  demos: ALL_DEMOS,
  ready: stage.ready,
  async show(id: string, t = 0, cam: CameraPreset = 'iso', mirror = false) {
    await stage.ready;
    const d = [...ALL_DEMOS, AVATAR_IDLE].find((x) => x.id === id)!;
    if (stage.demo !== d) stage.loadDemo(d, { camera: false });
    stage.mirror = mirror;
    await stage.plan();
    stage.seek(t);
    stage.refreshVisuals();
    stage.setCamera(cam, false);
    stage.renderNow();
    return stage.issues;
  },
};
(window as unknown as { RF: typeof api }).RF = api;
const first = q.get('demo');
if (first) api.show(first, Number(q.get('t') ?? 0), (q.get('cam') as CameraPreset) ?? 'iso');
