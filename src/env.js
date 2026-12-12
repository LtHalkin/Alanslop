import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// One shared prefiltered environment map for reflections (metal, puddles, glass).
let tex = null;
export function envMap(renderer) {
  if (!tex) {
    const pm = new THREE.PMREMGenerator(renderer);
    tex = pm.fromScene(new RoomEnvironment(), 0.04).texture;
    pm.dispose();
  }
  return tex;
}
