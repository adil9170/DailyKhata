// The end of the flight is a photograph of this model: path-traced in Blender from almost the same place (blender/evening.py), in two depths,
// and thrown onto the city like a slide onto a wall. Behind: counter, kitchen, street, station. In front: people, tables, canvas and flowers.
// Because every point keeps its own place in space, the camera can still walk through the picture.
import { PerspectiveCamera, Vector3 } from 'three';
import { place } from './shop.js';

/** Where the photographs were taken, the same numbers as VIEWS in blender/evening.py: from, towards, height of view, width / height. */
const EYES = { wide: [[-18.7, 9.4, 2.2], [-3.4, 6.9, 2.35], 56, 3136 / 1704], tall: [[-22, 6.2, 2.42], [-3.4, 3.0, -0.6], 66, 1176 / 1816] };

export function evening({ air, tex, depth }) {
  const have = {}; let shown = null;
  /** Fetches the pair for this kind of window; until it is here the model goes on lighting itself. */
  async function use(kind) {
    if (shown === kind) return; shown = kind; air.uEve.value.y = 0;
    have[kind] ??= Promise.all(['b', 'f'].map((k) => tex.get(`n_${kind}_${k}`, { half: true, srgb: false })));
    const [back, front] = await have[kind].catch((e) => { delete have[kind]; shown = null; throw e; }); if (shown !== kind) return;
    const [from, to, fov, ratio] = EYES[kind]; const eye = new PerspectiveCamera(fov, ratio, 1, 1000); eye.up.set(0, 0, 1); eye.position.set(...place(...from)); eye.lookAt(new Vector3(...place(...to))); eye.updateMatrixWorld(); eye.updateProjectionMatrix();
    air.uEye.value.multiplyMatrices(eye.projectionMatrix, eye.matrixWorldInverse); air.tSeen.value = depth(eye, ratio); air.tBack.value = back; air.tFront.value = front; air.uEve.value.y = 1;
  }
  return { use };
}
