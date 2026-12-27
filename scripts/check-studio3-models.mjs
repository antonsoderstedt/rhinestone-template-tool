// Run offline from the repository root. Inspect the original files in memory.
// The sleeve projection relies on the actual node names in these two models.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { inspect } from '@gltf-transform/functions';
import { validateBytes } from 'gltf-validator';

const assets = {
  tee: [6, 8, 10, 11, 12, 14, 15, 16, 18, 20].map((n) => 'Object_' + n),
  hoodie: ['', '01_', '02_', '03_'].map((n) => 'Male_Hoodie_body_shape_' + n + '001'),
};

for (const [name, required] of Object.entries(assets)) {
  const uri = name + '-real.glb';
  const data = await readFile('public/models/' + uri);
  const { issues, info } = await validateBytes(new Uint8Array(data), { uri });
  assert.equal(issues.numErrors, 0, JSON.stringify(issues.messages.filter((m) => m.severity === 0)));
  assert.equal(issues.truncated, false, 'Incomplete report for ' + uri);
  for (const { code, severity, pointer } of issues.messages) {
    if (severity !== 1) continue;
    // The existing hoodie uses the renderer's tangent frame and embeds a
    // colour profile in a non-colour normal texture. Report both, never rewrite it.
    console.warn(uri, code, pointer);
    assert.ok(
      name === 'hoodie' &&
        (code === 'MESH_PRIMITIVE_GENERATED_TANGENT_SPACE' ||
          (code === 'IMAGE_FEATURES_UNSUPPORTED' && pointer === '/images/1')),
      'Unexpected glTF warning'
    );
  }
  const doc = await new NodeIO().readBinary(new Uint8Array(data));
  const nodes = doc
    .getRoot()
    .listNodes()
    .filter((n) => n.getMesh());
  assert.deepEqual(
    nodes.map((n) => n.getName()).sort(),
    required.sort(),
    'Check garment & sleeve projection'
  );
  const meshes = inspect(doc).meshes.properties;
  for (const mesh of meshes) {
    assert.deepEqual(mesh.mode, ['TRIANGLES']);
    assert.ok(mesh.vertices > 0 && mesh.glPrimitives > 0 && mesh.instances > 0);
    for (const attribute of ['POSITION', 'NORMAL', 'TEXCOORD_0']) {
      assert.ok(
        mesh.attributes.some((a) => a.startsWith(attribute + ':')),
        uri + ' needs ' + attribute
      );
    }
  }
  const triangles = meshes.reduce((count, mesh) => count + mesh.glPrimitives, 0);
  assert.equal(triangles, info.totalTriangleCount);
  console.log(
    uri,
    nodes.length,
    'parts,',
    triangles,
    'triangles,',
    issues.numErrors,
    'errors,',
    issues.numWarnings,
    'warnings'
  );
}
