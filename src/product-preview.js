import { Mesh3DViewer } from "./viewers/mesh-3d.js";
import * as T from "three";
// Convert world transforms for display only. Keep the actual exported payload intact.
export function showProduct(host, product) {
  const model = product.artifact ?? product;
  if (!model.meshes?.length) return null;
  const materials = { ...model.materials },
    meshes = model.meshes.map((m, i) => {
      if (m.normals && m.indices && !m.matrix) return m;
      const g = new T.BufferGeometry();
      try {
        g.setAttribute(
          "position",
          new T.Float32BufferAttribute(m.positions, 3),
        );
        g.setIndex(
          m.indices ??
            Array.from({ length: m.positions.length / 3 }, (_, idx) => idx),
        );
        if (m.matrix) g.applyMatrix4(new T.Matrix4().fromArray(m.matrix));
        g.computeVertexNormals();
        const key = "preview-" + i;
        const color = new T.Color(m.colors?.[0] ?? 0xb7d5da).toArray();
        materials[key] = { baseColorFactor: [...color, 1], doubleSided: true };
        return {
          id: key,
          positions: Array.from(g.attributes.position.array),
          indices: Array.from(g.index.array),
          normals: Array.from(g.attributes.normal.array),
          material: key,
        };
      } finally {
        g.dispose();
      }
    });
  const view = new Mesh3DViewer(host);
  try {
    view.show({ ...model, materials, meshes });
    return view;
  } catch (e) {
    view.dispose();
    throw e;
  }
}
