import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import validator from 'gltf-validator';

const glbPath = fileURLToPath(new URL('../assets/base_pet.glb', import.meta.url));

describe('development placeholder GLB', () => {
  it('is valid glTF 2.0 with the expected rig, LOD budgets and morph set', async () => {
    const bytes = new Uint8Array(await readFile(glbPath));
    const result = await validator.validateBytes(bytes, { uri: 'base_pet.glb' });
    expect(result.issues.numErrors, JSON.stringify(result.issues.messages, null, 2)).toBe(0);
    expect(result.issues.numWarnings, JSON.stringify(result.issues.messages, null, 2)).toBe(0);
    expect(new TextDecoder().decode(bytes.subarray(0, 4))).toBe('glTF');
    const jsonLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(12, true);
    const gltf = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)).trim()) as {
      meshes: Array<{ name: string; primitives: Array<{ indices: number; targets: unknown[] }> }>;
      accessors: Array<{ count: number }>;
      nodes: Array<{ name?: string }>;
      skins: Array<{ joints: number[] }>;
      extras: { releaseReady: boolean };
    };
    const budgets = [15_000, 6_000, 2_000];
    gltf.meshes.forEach((mesh, index) => {
      expect(mesh.name).toBe(`Pet_LOD${index}`);
      expect(gltf.accessors[mesh.primitives[0]!.indices]!.count / 3).toBeLessThanOrEqual(budgets[index]!);
    });
    const boneNames = new Set(gltf.skins[0]!.joints.map((index) => gltf.nodes[index]!.name));
    for (const name of ['Root', 'Hips', 'Head', 'Jaw', 'Ear_L', 'Ear_R', 'Tail01', 'LegFL_Upper', 'LegBR_Paw', 'Offset_Jaw']) expect(boneNames.has(name)).toBe(true);
    expect(gltf.meshes[0]!.primitives[0]!.targets).toHaveLength(16);
    expect(gltf.extras.releaseReady).toBe(false);
  });
});
