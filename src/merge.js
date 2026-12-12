import * as THREE from 'three';

// Draw-call reduction for procedural models.
//
// Every untextured MeshStandardMaterial part is baked into ONE shared material:
// its color, roughness, metalness and emissive are stored per vertex. Textured
// or transparent parts are merged per material. For rigged characters the result
// is a SkinnedMesh with one rigid bone per vertex, so a full fighter draws in 1-2
// calls instead of ~180, and still follows the joint hierarchy exactly.

// Free GPU resources of a model subtree, keeping cached/shared geometry and materials.
export function disposeTree(root) {
  if (!root) return;
  root.traverse((o) => {
    if (o.geometry && !o.geometry._shared) o.geometry.dispose();
    if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { if (!m._shared) m.dispose(); });
  });
}

const bakedMats = new Map();
export function bakedMaterial(side = THREE.FrontSide) {
  if (bakedMats.has(side)) return bakedMats.get(side);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side, roughness: 1, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 rm;\nattribute vec3 emis;\nvarying vec2 vRM;\nvarying vec3 vEmis;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRM = rm;\nvEmis = emis;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vRM;\nvarying vec3 vEmis;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vRM.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vRM.y;')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance = vEmis;');
  };
  m.customProgramCacheKey = () => 'baked-pbr';
  m._shared = true;
  bakedMats.set(side, m);
  return m;
}

function bakeable(m) {
  return !!m && m.isMeshStandardMaterial && !m.isMeshPhysicalMaterial && !m.map && !m.emissiveMap &&
    !m.normalMap && !m.bumpMap && !m.alphaMap && !m.roughnessMap && !m.metalnessMap && !m.aoMap &&
    !m.transparent && m.opacity === 1 && !m.vertexColors && !m.flatShading && m.side !== THREE.BackSide;
}

const _inv = new THREE.Matrix4();
const _m = new THREE.Matrix4();
const _nm = new THREE.Matrix3();
const _v = new THREE.Vector3();

function build(items, bake, skinned) {
  let nv = 0, ni = 0;
  for (const it of items) {
    const g = it.mesh.geometry;
    nv += g.attributes.position.count;
    ni += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3);
  const col = bake ? new Float32Array(nv * 3) : null;
  const rm = bake ? new Float32Array(nv * 2) : null;
  const em = bake ? new Float32Array(nv * 3) : null;
  const uv = bake ? null : new Float32Array(nv * 2);
  const si = skinned ? new Uint16Array(nv * 4) : null;
  const sw = skinned ? new Float32Array(nv * 4) : null;
  const idx = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni);
  let vo = 0, io = 0;
  for (const it of items) {
    const o = it.mesh, g = o.geometry;
    _m.multiplyMatrices(_inv, o.matrixWorld);
    _nm.getNormalMatrix(_m);
    const flip = _m.determinant() < 0;
    const P = g.attributes.position, N = g.attributes.normal, U = g.attributes.uv;
    for (let i = 0; i < P.count; i++) {
      const k = vo + i;
      _v.fromBufferAttribute(P, i).applyMatrix4(_m).toArray(pos, k * 3);
      if (N) _v.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize();
      else _v.set(0, 1, 0);
      _v.toArray(nor, k * 3);
      if (uv && U) { uv[k * 2] = U.getX(i); uv[k * 2 + 1] = U.getY(i); }
    }
    if (bake) {
      const m = o.material, c = m.color, e = m.emissive, ei = m.emissiveIntensity;
      for (let i = 0; i < P.count; i++) {
        const k = vo + i;
        col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b;
        rm[k * 2] = m.roughness; rm[k * 2 + 1] = m.metalness;
        em[k * 3] = e.r * ei; em[k * 3 + 1] = e.g * ei; em[k * 3 + 2] = e.b * ei;
      }
    }
    if (skinned) for (let i = 0; i < P.count; i++) { si[(vo + i) * 4] = it.bone; sw[(vo + i) * 4] = 1; }
    const I = g.index;
    const n = I ? I.count : P.count;
    for (let t = 0; t + 2 < n; t += 3) {
      const a = I ? I.getX(t) : t, b = I ? I.getX(t + 1) : t + 1, c = I ? I.getX(t + 2) : t + 2;
      idx[io + t] = a + vo;
      idx[io + t + 1] = (flip ? c : b) + vo;
      idx[io + t + 2] = (flip ? b : c) + vo;
    }
    io += n;
    vo += P.count;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (bake) {
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.setAttribute('rm', new THREE.BufferAttribute(rm, 2));
    geo.setAttribute('emis', new THREE.BufferAttribute(em, 3));
  } else geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  if (skinned) {
    geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4));
    geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4));
  }
  geo.setIndex(new THREE.BufferAttribute(idx, 1));
  geo.computeBoundingSphere();
  geo.computeBoundingBox();
  return geo;
}

/**
 * Merge the meshes under `root` into as few draw calls as possible.
 * opts.bones   – array of Object3Ds: produce SkinnedMeshes bound to these (rigid weights).
 * opts.keep(o) – return true to leave o (and its subtree) untouched.
 * opts.protect – Set of meshes that must stay in the graph (they are hidden from rendering instead).
 * opts.receiveShadow – override receiveShadow on the results.
 */
export function mergeMeshes(root, opts = {}) {
  const { bones = null, keep = () => false, protect = null } = opts;
  root.updateMatrixWorld(true);
  _inv.copy(root.matrixWorld).invert();
  const boneIndex = bones ? new Map(bones.map((b, i) => [b, i])) : null;
  const buckets = new Map();
  const walk = (o, bone) => {
    if (o !== root && keep(o)) return;
    if (boneIndex && boneIndex.has(o)) bone = boneIndex.get(o);
    if (o.visible === false) return;
    if (o.isMesh && !o.isInstancedMesh && !o.isSkinnedMesh && !Array.isArray(o.material) && o.geometry?.attributes.position) {
      const m = o.material;
      const bake = bakeable(m);
      const key = (bake ? 'B' + m.side : m.uuid) + '|' + (o.castShadow ? 1 : 0);
      if (!buckets.has(key)) buckets.set(key, { bake, mat: bake ? bakedMaterial(m.side) : m, cast: o.castShadow, items: [] });
      buckets.get(key).items.push({ mesh: o, bone });
    }
    for (const c of o.children) walk(c, bone);
  };
  walk(root, 0);

  const out = [];
  let skeleton = null;
  if (bones) skeleton = new THREE.Skeleton(bones);
  for (const b of buckets.values()) {
    if (!bones && b.items.length < 2) continue;
    const geo = build(b.items, b.bake, !!bones);
    const mesh = bones ? new THREE.SkinnedMesh(geo, b.mat) : new THREE.Mesh(geo, b.mat);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = opts.receiveShadow ?? b.items[0].mesh.receiveShadow;
    mesh.userData.merged = true;
    if (bones) mesh.frustumCulled = false;
    out.push(mesh);
    for (const it of b.items) {
      const o = it.mesh;
      if (o.children.length || protect?.has(o)) o.layers.disableAll();
      else o.removeFromParent();
    }
  }
  for (const mesh of out) {
    root.add(mesh);
    if (bones) {
      mesh.updateMatrixWorld(true);
      mesh.bind(skeleton, mesh.matrixWorld);
    }
  }
  return out;
}
