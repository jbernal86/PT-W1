/** Asked once: every probe makes a WebGL context, and a browser allows only a few before it drops the oldest. */
let webgl: boolean | undefined;
export function webglAvailable(): boolean {
  if (webgl === undefined) {
    try {
      const c = document.createElement('canvas'), gl = c.getContext('webgl2') || c.getContext('webgl');
      webgl = !!gl;
      gl?.getExtension('WEBGL_lose_context')?.loseContext();
    } catch { webgl = false; }
  }
  return webgl;
}
