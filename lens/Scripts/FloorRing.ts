// A flat ring built with MeshBuilder in this object's x-z plane, with marks
// round it like a turntable's and a notch on +z for the front: the ring at
// the avatar's feet that turns her, and the stand under a thing taken out
// of its painting. Runs in SPECS 27 Preview (Lens Studio 5.25.0).
@component
export class FloorRing extends BaseScriptComponent {
  @input
  @hint("Unlit; the display is additive, so a bright colour")
  material: Material;
  @input
  @hint("Outer radius, in this object's units")
  radius: number = 36;
  @input
  @hint("Width of the band")
  width: number = 1.6;
  @input
  @hint("Marks round the outside")
  marks: number = 24;

  onAwake() {
    const visual = this.getSceneObject().createComponent("Component.RenderMeshVisual") as RenderMeshVisual;
    visual.mainMaterial = this.material;
    const b = new MeshBuilder([
      { name: "position", components: 3 },
      { name: "normal", components: 3, normalized: true },
      { name: "texture0", components: 2 },
    ]);
    b.topology = MeshTopology.Triangles;
    b.indexType = MeshIndexType.UInt16;
    const data: number[] = [];
    const indices: number[] = [];
    // One flat quad facing up, from four (angle, radius) corners.
    const quad = (corners: [number, number][]) => {
      const base = data.length / 8;
      for (const [a, r] of corners) data.push(Math.sin(a) * r, 0, Math.cos(a) * r, 0, 1, 0, 0, 0);
      // Both windings: it is seen from above and, held up, from below.
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2);
    };
    const r0 = this.radius - this.width;
    const r1 = this.radius;
    const steps = 96;
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * 2 * Math.PI;
      const c = ((i + 1) / steps) * 2 * Math.PI;
      quad([[a, r0], [a, r1], [c, r1], [c, r0]]);
    }
    const half = (0.6 * this.width) / r1; // half a mark's width, as an angle
    for (let i = 0; i < this.marks; i++) {
      const a = (i / this.marks) * 2 * Math.PI;
      quad([[a - half, r1], [a - half, r1 + 1.5 * this.width], [a + half, r1 + 1.5 * this.width], [a + half, r1]]);
    }
    // The front: a wide notch pointing out.
    quad([[-4 * half, r1], [-half, r1 + 4 * this.width], [half, r1 + 4 * this.width], [4 * half, r1]]);
    b.appendVerticesInterleaved(data);
    b.appendIndices(indices);
    if (b.isValid()) {
      b.updateMesh();
      visual.mesh = b.getMesh();
    } else {
      print("FloorRing: MeshBuilder rejected the ring");
    }
  }
}
