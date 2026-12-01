import * as THREE from "three";
import { makeShape, restPeel } from "./shape.js";
import { tagTexture } from "./art.js";

const NU = 48; // columns per half (front or back)
const NV = 96; // rows from the top of the fabric to the hem

const loader = new THREE.TextureLoader();

function load(url) {
  return new Promise((resolve, reject) =>
    loader.load(url, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      resolve(t);
    }, undefined, () => reject(new Error(`Couldn't load ${url}; run demo/tools/dress_from_photos.py`))),
  );
}

// One dress's assets, made from its product photos
// (demo/tools/dress_from_photos.py → dresses/<id>/).
export async function loadDressAssets(id) {
  const dir = `dresses/${id}`;
  const [front, back, painted, figure, shapeData] = await Promise.all([
    load(`${dir}/front.png`),
    load(`${dir}/back.png`),
    load(`${dir}/painted.png`),
    load(`${dir}/figure.png`),
    fetch(`${dir}/shape.json`).then((r) => {
      if (!r.ok) throw new Error(`Couldn't load ${dir}/shape.json; run demo/tools/dress_from_photos.py`);
      return r.json();
    }),
  ]);
  return { id, shape: makeShape(shapeData), textures: { front, back, painted, figure } };
}

function shellGeometry(theta0, uvFn) {
  const cols = NU + 1;
  const rows = NV + 1;
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(cols * rows * 3);
  const uv = new Float32Array(cols * rows * 2);
  const params = new Float32Array(cols * rows * 2);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const theta = theta0 + (i / NU) * Math.PI;
      const v = j / NV;
      const k = j * cols + i;
      params[k * 2] = theta;
      params[k * 2 + 1] = v;
      const [u, w] = uvFn(theta, v);
      uv[k * 2] = u;
      uv[k * 2 + 1] = w;
    }
  }
  const idx = [];
  for (let j = 0; j < NV; j++) {
    for (let i = 0; i < NU; i++) {
      const a = j * cols + i;
      const c = a + cols;
      idx.push(a, c, a + 1, a + 1, c, c + 1);
    }
  }
  g.setIndex(idx);
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.userData.params = params;
  return g;
}

// The photo already carries the studio's light and shade, so the fabric is
// mostly self-lit; a little scene light adds depth as it turns. While it is
// still paint, `paintMix` shows the painted texture instead of the photo.
// The texture's alpha cuts out the neckline, straps and gaps.
function fabricMaterial(photo, painted) {
  const m = new THREE.MeshStandardMaterial({
    map: photo,
    color: new THREE.Color(0.35, 0.35, 0.35),
    emissive: new THREE.Color(1, 1, 1),
    roughness: 0.85,
    metalness: 0,
    side: THREE.DoubleSide,
    alphaTest: 0.5,
  });
  const uniforms = { hemGlow: { value: 0 }, paintMix: { value: 0 }, paintedMap: { value: painted ?? photo }, selfLit: { value: 1 } };
  m.userData.uniforms = uniforms;
  m.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        "#include <common>\nuniform float hemGlow;\nuniform float paintMix;\nuniform float selfLit;\nuniform sampler2D paintedMap;",
      )
      .replace(
        "#include <map_fragment>",
        `vec4 dressTex = mix(texture2D(map, vMapUv), texture2D(paintedMap, vMapUv), paintMix);
        diffuseColor *= dressTex;`,
      )
      .replace(
        "#include <emissivemap_fragment>",
        `totalEmissiveRadiance = dressTex.rgb * selfLit;
        float hemBand = 1.0 - smoothstep(0.0, 0.04, vMapUv.y);
        totalEmissiveRadiance += vec3(1.0, 0.86, 0.62) * hemGlow * hemBand * 1.6;`,
      );
  };
  return m;
}

export class Dress {
  constructor({ shape, textures }) {
    this.shape = shape;
    this.group = new THREE.Group();
    this.group.name = "dress";
    this.morph = 0;
    this.peel = restPeel();

    this.frontMat = fabricMaterial(textures.front, textures.painted);
    this.backMat = fabricMaterial(textures.back, null);
    this.front = new THREE.Mesh(shellGeometry(-Math.PI / 2, shape.frontUV), this.frontMat);
    this.back = new THREE.Mesh(shellGeometry(Math.PI / 2, shape.backUV), this.backMat);
    this.front.name = "dress-front";
    this.back.name = "dress-back";
    this.group.add(this.front, this.back);

    // Woven label sewn in at the back neckline, plus a generous invisible
    // hit area so it is easy to pinch.
    const tagTex = new THREE.CanvasTexture(tagTexture());
    tagTex.colorSpace = THREE.SRGBColorSpace;
    this.tag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.09, 0.054),
      new THREE.MeshBasicMaterial({ map: tagTex, toneMapped: false }),
    );
    this.tag.name = "label-tag";
    const tagBack = new THREE.Mesh(this.tag.geometry, new THREE.MeshBasicMaterial({ color: 0x14161f }));
    tagBack.rotation.y = Math.PI;
    this.tag.add(tagBack);
    this.tagHit = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.14), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
    this.tagHit.name = "label-tag-hit";
    this.group.add(this.tag, this.tagHit);

    // Pinch target for the hem while the dress is still painted, as wide as
    // the skirt there.
    const hemW = 2 * Math.max(shape.halfWidth(0.85), shape.halfWidth(1)) + 0.1;
    this.hemHit = new THREE.Mesh(new THREE.PlaneGeometry(hemW, 0.35), new THREE.MeshBasicMaterial({ visible: false }));
    this.hemHit.position.set(0, -0.83, 0.02);
    this.hemHit.name = "hem-hit";
    // Grab volume for turning the garment: the skirt, below the label.
    let r = 0;
    for (let v = 0.3; v <= 1; v += 0.05) r = Math.max(r, shape.halfWidth(v));
    this.grabHit = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.03, r + 0.03, 0.75, 16), new THREE.MeshBasicMaterial({ visible: false }));
    this.grabHit.position.set(0, -0.6, 0);
    this.grabHit.name = "dress-grab";
    this.group.add(this.hemHit, this.grabHit);

    this.update();
  }

  setHemGlow(v) {
    this.frontMat.userData.uniforms.hemGlow.value = v;
    this.backMat.userData.uniforms.hemGlow.value = v;
  }

  // Re-shape both shells for the current morph and peel.
  update() {
    const tmp = [0, 0, 0];
    for (const mesh of [this.front, this.back]) {
      const g = mesh.geometry;
      const params = g.userData.params;
      const pos = g.attributes.position.array;
      for (let k = 0; k < params.length / 2; k++) {
        this.shape.vertex(params[k * 2], params[k * 2 + 1], this.morph, this.peel, tmp);
        pos[k * 3] = tmp[0];
        pos[k * 3 + 1] = tmp[1];
        pos[k * 3 + 2] = tmp[2];
      }
      g.attributes.position.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
    }

    // Paint → fabric: the painted texture gives way to the photo, and a
    // little scene light comes in so the folds read as it turns.
    const m = this.morph;
    const f = this.frontMat.userData.uniforms;
    f.paintMix.value = 1 - Math.min(Math.max((m - 0.1) / 0.6, 0), 1);
    for (const mat of [this.frontMat, this.backMat]) {
      mat.userData.uniforms.selfLit.value = 1 - 0.35 * m;
      mat.color.setScalar(0.6 * m);
    }

    this.shape.vertex(Math.PI, this.shape.BACK_TOP + 0.012, m, this.peel, tmp);
    // Just outside the back's fabric (the back faces -z).
    this.tag.position.set(tmp[0], tmp[1], tmp[2] - 0.006);
    this.tag.rotation.set(0, Math.PI, 0);
    this.tagHit.position.copy(this.tag.position).add(new THREE.Vector3(0, -0.02, -0.01));
    this.tagHit.rotation.copy(this.tag.rotation);
    this.tag.visible = m > 0.6;
  }
}
