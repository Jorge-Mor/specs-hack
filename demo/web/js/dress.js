import * as THREE from "three";
import { vertex, frontUV, backUV, neckline, restPeel, smoothstep } from "./shape.js";
import { dressFrontTexture, dressBackTexture, tagTexture } from "./art.js";

const NU = 48; // columns per half (front or back)
const NV = 64; // rows from neckline to hem

export const PEARL_VS = Array.from({ length: 11 }, (_, i) => 0.065 + i * 0.036);

function shellGeometry(theta0, uvFn) {
  const cols = NU + 1;
  const rows = NV + 1;
  const g = new THREE.BufferGeometry();
  const pos = new Float32Array(cols * rows * 3);
  const uv = new Float32Array(cols * rows * 2);
  const params = new Float32Array(cols * rows * 2);
  const tmp = [0, 0, 0];
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const theta = theta0 + (i / NU) * Math.PI;
      const t = j / NV;
      const k = j * cols + i;
      params[k * 2] = theta;
      params[k * 2 + 1] = t;
      const v = vertex(theta, t, 0, restPeel(), tmp);
      const [u, w] = uvFn(theta, v);
      uv[k * 2] = u;
      uv[k * 2 + 1] = w;
      pos.set(tmp, k * 3);
    }
  }
  const idx = [];
  for (let j = 0; j < NV; j++) {
    for (let i = 0; i < NU; i++) {
      const a = j * cols + i;
      const b = a + 1;
      const c = a + cols;
      const d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
  }
  g.setIndex(idx);
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage));
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  g.userData.params = params;
  g.computeVertexNormals();
  return g;
}

// Painted look in the canvas (unlit, emissive = the paint), fabric look once
// it is a garment (lit). hemGlow brightens the bottom edge on hover.
function fabricMaterial(texture) {
  const m = new THREE.MeshStandardMaterial({
    map: texture,
    emissiveMap: texture,
    emissive: new THREE.Color(1, 1, 1),
    emissiveIntensity: 1,
    color: new THREE.Color(0, 0, 0),
    roughness: 0.82,
    metalness: 0,
    side: THREE.DoubleSide,
  });
  m.userData.hemGlow = { value: 0 };
  m.onBeforeCompile = (shader) => {
    shader.uniforms.hemGlow = m.userData.hemGlow;
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform float hemGlow;")
      .replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        float hemBand = 1.0 - smoothstep(0.0, 0.07, vMapUv.y);
        totalEmissiveRadiance += vec3(1.0, 0.86, 0.62) * hemGlow * hemBand * 1.6;`,
      );
  };
  return m;
}

export class Dress {
  constructor() {
    this.group = new THREE.Group();
    this.group.name = "dress";
    this.morph = 0;
    this.peel = restPeel();

    const front = new THREE.CanvasTexture(dressFrontTexture());
    const back = new THREE.CanvasTexture(dressBackTexture(PEARL_VS));
    for (const t of [front, back]) {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
    }
    this.frontMat = fabricMaterial(front);
    this.backMat = fabricMaterial(back);
    this.front = new THREE.Mesh(shellGeometry(-Math.PI / 2, frontUV), this.frontMat);
    this.back = new THREE.Mesh(shellGeometry(Math.PI / 2, backUV), this.backMat);
    this.front.name = "dress-front";
    this.back.name = "dress-back";
    this.group.add(this.front, this.back);

    // Pearl buttons down the centre back. Only the garment has them: the
    // painting never showed the back.
    const pearlGeo = new THREE.SphereGeometry(0.0095, 20, 14);
    this.pearls = PEARL_VS.map(() => {
      const mat = new THREE.MeshPhysicalMaterial({
        color: 0xf6f0e6,
        roughness: 0.22,
        clearcoat: 1,
        clearcoatRoughness: 0.1,
        iridescence: 0.7,
        iridescenceIOR: 1.6,
        sheen: 0.4,
        emissive: new THREE.Color(1, 0.95, 0.85),
        emissiveIntensity: 0,
      });
      const p = new THREE.Mesh(pearlGeo, mat);
      p.name = "pearl";
      this.group.add(p);
      return p;
    });

    // Sewn-in label peeking out of the back neckline, plus a generous
    // invisible hit area so it is easy to pinch.
    const tagTex = new THREE.CanvasTexture(tagTexture());
    tagTex.colorSpace = THREE.SRGBColorSpace;
    this.tag = new THREE.Mesh(
      new THREE.PlaneGeometry(0.1, 0.06),
      new THREE.MeshBasicMaterial({ map: tagTex, toneMapped: false }),
    );
    this.tag.name = "label-tag";
    // Seen from the front through the neckline: the label's plain back.
    const tagBack = new THREE.Mesh(this.tag.geometry, new THREE.MeshBasicMaterial({ color: 0x14161f }));
    tagBack.rotation.y = Math.PI;
    this.tag.add(tagBack);
    this.tagHit = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.14), new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }));
    this.tagHit.name = "label-tag-hit";
    this.group.add(this.tag, this.tagHit);

    // Pinch target for the hem while the dress is still painted.
    this.hemHit = new THREE.Mesh(new THREE.PlaneGeometry(0.86, 0.5), new THREE.MeshBasicMaterial({ visible: false }));
    this.hemHit.position.set(0, -0.83, 0.02);
    this.hemHit.name = "hem-hit";
    // Grab volume for rotating the garment.
    this.grabHit = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.08, 16), new THREE.MeshBasicMaterial({ visible: false }));
    this.grabHit.position.set(0, -0.52, 0);
    this.grabHit.name = "dress-grab";
    this.group.add(this.hemHit, this.grabHit);

    this.glint = -1; // seconds since the back was discovered, or -1
    this.update(0);
  }

  setHemGlow(v) {
    this.frontMat.userData.hemGlow.value = v;
    this.backMat.userData.hemGlow.value = v;
  }

  // Re-shape both shells for the current morph and peel.
  update(time) {
    const tmp = [0, 0, 0];
    for (const mesh of [this.front, this.back]) {
      const g = mesh.geometry;
      const params = g.userData.params;
      const pos = g.attributes.position.array;
      for (let k = 0; k < params.length / 2; k++) {
        vertex(params[k * 2], params[k * 2 + 1], this.morph, this.peel, tmp);
        pos[k * 3] = tmp[0];
        pos[k * 3 + 1] = tmp[1];
        pos[k * 3 + 2] = tmp[2];
      }
      g.attributes.position.needsUpdate = true;
      g.computeVertexNormals();
      g.computeBoundingSphere();
    }

    // Paint → fabric: unlit emissive paint becomes lit cloth.
    const m = this.morph;
    for (const mat of [this.frontMat, this.backMat]) {
      mat.color.setScalar(m);
      mat.emissiveIntensity = 1 - 0.88 * m;
    }

    const show = smoothstep(0.55, 1, m);
    PEARL_VS.forEach((v, i) => {
      const top = neckline(Math.PI);
      vertex(Math.PI, (v - top) / (1 - top), m, this.peel, tmp);
      const p = this.pearls[i];
      p.position.set(tmp[0], tmp[1], tmp[2] - 0.006);
      p.scale.setScalar(Math.max(show, 0.001));
      p.visible = show > 0.01;
      const wave = this.glint >= 0 ? Math.max(0, 1 - Math.abs(this.glint * 9 - i - 1) / 1.5) : 0;
      p.material.emissiveIntensity = 0.9 * wave + 0.05 * (0.5 + 0.5 * Math.sin(time * 2 + i));
    });

    const top = neckline(Math.PI);
    vertex(Math.PI, 0, m, this.peel, tmp);
    this.tag.position.set(tmp[0], -top + 0.012, tmp[2] + 0.004);
    this.tag.rotation.set(0, Math.PI, 0);
    this.tagHit.position.copy(this.tag.position).add(new THREE.Vector3(0, -0.02, -0.01));
    this.tagHit.rotation.copy(this.tag.rotation);
    this.tag.visible = m > 0.6;
  }
}
