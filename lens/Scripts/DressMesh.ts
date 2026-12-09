// Builds the dress at runtime with MeshBuilder: the dress lying flat in its
// photograph and the garment are the same vertices (see DressShape.ts), so
// pulling the dress out of the picture is a morph, not a model swap.
//
// MeshBuilder usage follows specs-devs/samples
// "Industrial Sketch/Assets/Scripts/Render/MeshFactory.ts" (build, then
// erase and re-append to update). Runs in SPECS 27 Preview (Lens Studio 5.25.0).
//
// Scene setup: put this on the dress SceneObject and set dressId to a dress
// in the catalog (demo/catalog.json). Its scale sets the size in cm.
// Materials: two-sided with alpha cut-out, on Textures/<id>/front.png and
// back.png (the product photos). The front photo is also what the dress
// shows while it is still in the picture.
import { DressShape, restPeel, smoothstep, Peel } from "./DressShape";
import { SHAPES } from "./DressShapes";

// The hanger model (GeneratedMeshes/DressHanger.glb) is 40 cm across.
const HANGER_CM = 40;
// How far above the top of the fabric the hanger's middle sits, in dress
// heights: its arms then run through the shoulders.
const HANGER_RISE = 0.03;

const NU = 48; // columns per half
const NV = 96; // rows from the top of the fabric to the hem
const FLOATS = 8; // position 3, normal 3, uv 2

interface Shell {
  theta0: number;
  builder: MeshBuilder;
  visual: RenderMeshVisual;
  uvs: number[];
  indices: number[];
}

// A dress's two shells, front and back, as children of `parent`. The
// dress in its picture morphs them; Wardrobe builds a second pair to put
// the dress on someone.
export class DressShells {
  private readonly shells: Shell[];
  private grid: number[] = [];

  constructor(parent: SceneObject, private readonly shape: DressShape, front: Material, back: Material) {
    this.shells = [
      this.makeShell(parent, -Math.PI / 2, (t, v) => shape.frontUV(t, v), front, "dress-front"),
      this.makeShell(parent, Math.PI / 2, (t, v) => shape.backUV(t, v), back, "dress-back"),
    ];
  }

  // morph 0 = painted brushstroke, 1 = garment.
  build(morph: number, peel: Peel) {
    for (const s of this.shells) this.rebuildShell(s, morph, peel);
  }

  private makeShell(parent: SceneObject, theta0: number, uvFn: (theta: number, v: number) => [number, number], material: Material, name: string): Shell {
    const obj = global.scene.createSceneObject(name);
    obj.setParent(parent);
    const visual = obj.createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    visual.mainMaterial = material;
    const builder = new MeshBuilder([
      { name: "position", components: 3 },
      { name: "normal", components: 3, normalized: true },
      { name: "texture0", components: 2 },
    ]);
    builder.topology = MeshTopology.Triangles;
    builder.indexType = MeshIndexType.UInt16;

    const uvs: number[] = [];
    for (let j = 0; j <= NV; j++) {
      for (let i = 0; i <= NU; i++) {
        const uv = uvFn(theta0 + (i / NU) * Math.PI, j / NV);
        uvs.push(uv[0], uv[1]);
      }
    }
    const indices: number[] = [];
    const cols = NU + 1;
    for (let j = 0; j < NV; j++) {
      for (let i = 0; i < NU; i++) {
        const a = j * cols + i;
        const c = a + cols;
        indices.push(a, c, a + 1, a + 1, c, c + 1);
      }
    }
    return { theta0, builder, visual, uvs, indices };
  }

  private rebuildShell(s: Shell, morph: number, peel: Peel) {
    const cols = NU + 1;
    const rows = NV + 1;
    const n = cols * rows;
    if (this.grid.length !== n * 3) this.grid = new Array(n * 3);
    const g = this.grid;
    const tmp = [0, 0, 0];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        this.shape.vertex(s.theta0 + (i / NU) * Math.PI, j / NV, morph, peel, tmp);
        const k = (j * cols + i) * 3;
        g[k] = tmp[0];
        g[k + 1] = tmp[1];
        g[k + 2] = tmp[2];
      }
    }
    // Normals from neighbouring grid points: cross(down the dress, around it)
    // points outward on both shells.
    const data: number[] = new Array(n * FLOATS);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const k = j * cols + i;
        const l = (j * cols + Math.max(i - 1, 0)) * 3;
        const r = (j * cols + Math.min(i + 1, NU)) * 3;
        const u = (Math.max(j - 1, 0) * cols + i) * 3;
        const d = (Math.min(j + 1, NV) * cols + i) * 3;
        const ax = g[d] - g[u], ay = g[d + 1] - g[u + 1], az = g[d + 2] - g[u + 2];
        const bx = g[r] - g[l], by = g[r + 1] - g[l + 1], bz = g[r + 2] - g[l + 2];
        let nx = ay * bz - az * by;
        let ny = az * bx - ax * bz;
        let nz = ax * by - ay * bx;
        const len = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;
        const o = k * FLOATS;
        data[o] = g[k * 3];
        data[o + 1] = g[k * 3 + 1];
        data[o + 2] = g[k * 3 + 2];
        data[o + 3] = nx;
        data[o + 4] = ny;
        data[o + 5] = nz;
        data[o + 6] = s.uvs[k * 2];
        data[o + 7] = s.uvs[k * 2 + 1];
      }
    }
    const b = s.builder;
    if (b.getVerticesCount() > 0) b.eraseVertices(0, b.getVerticesCount());
    if (b.getIndicesCount() > 0) b.eraseIndices(0, b.getIndicesCount());
    b.appendVerticesInterleaved(data);
    b.appendIndices(s.indices);
    if (b.isValid()) {
      b.updateMesh();
      s.visual.mesh = b.getMesh();
    } else {
      print("DressMesh: MeshBuilder rejected the dress mesh");
    }
  }
}

@component
export class DressMesh extends BaseScriptComponent {
  @input
  @hint("Dress id in the catalog, e.g. sofia")
  dressId: string = "sofia";
  @input frontMaterial: Material;
  @input backMaterial: Material;
  @input
  @hint("Sewn-in label, a child of this object; shown once the dress is a garment")
  tag: SceneObject;
  @input
  @hint("Plain parent of the hanger model, a child of this object; grows in as the dress becomes a garment")
  hanger: SceneObject;

  morph = 0;
  peel: Peel = restPeel();
  shape: DressShape;

  private shells: DressShells;

  // Every dress on the walls, by id, for whoever wants to wear one.
  private static all: { [id: string]: DressMesh } = {};
  static find(dressId: string): DressMesh | null {
    return DressMesh.all[dressId] || null;
  }

  onAwake() {
    const data = SHAPES[this.dressId];
    if (!data) throw new Error(`DressMesh: no shape for "${this.dressId}"; run demo/tools/dress_from_photos.py`);
    this.shape = new DressShape(data);
    this.shells = new DressShells(this.getSceneObject(), this.shape, this.frontMaterial, this.backMaterial);
    DressMesh.all[this.dressId] = this;
    this.apply();
  }

  // morph 0 = painted brushstroke, 1 = garment.
  setShape(morph: number, peel: Peel) {
    this.morph = morph;
    this.peel = peel;
    this.apply();
  }

  private apply() {
    this.shells.build(this.morph, this.peel);
    if (this.tag) {
      const tmp = [0, 0, 0];
      this.shape.vertex(Math.PI, this.shape.BACK_TOP + 0.012, this.morph, this.peel, tmp);
      const t = this.tag.getTransform();
      // Just outside the back's fabric (the back faces -z).
      t.setLocalPosition(new vec3(tmp[0], tmp[1], tmp[2] - 0.006));
      t.setLocalRotation(quat.angleAxis(Math.PI, vec3.up()));
      this.tag.enabled = this.morph > 0.6;
    }
    // A dress pulled out of its picture hangs from something. The hanger
    // is as wide as this dress's shoulders, thinner than modelled so it
    // stays inside the straps, and grows in over the second half of the
    // morph: a flat dress in a picture has no hanger.
    const grown = smoothstep(0.5, 1, this.morph);
    this.hanger.enabled = grown > 0;
    if (grown > 0) {
      const across = Math.min(Math.max(2.1 * this.shape.halfWidth(0.07), 0.28), 0.4);
      const s = (across / HANGER_CM) * grown;
      const t = this.hanger.getTransform();
      t.setLocalPosition(new vec3(0, HANGER_RISE, 0));
      t.setLocalScale(new vec3(s, s, s * 0.6));
    }
  }
}
