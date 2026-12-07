import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import validator from 'gltf-validator';

const root = fileURLToPath(new URL('../assets/external/', import.meta.url));
const manifest = JSON.parse(await readFile(`${root}manifest.json`, 'utf8')) as {
  productionReady: boolean;
  models: Array<{
    species: string;
    file: string;
    license: string;
    sha256: string;
    validation: { errors: number };
    clips: string[];
  }>;
};

type GltfDocument = {
  animations?: Array<{ name?: string }>;
  skins?: unknown[];
  meshes?: Array<{ name?: string; primitives?: Array<{ indices?: number; mode?: number }> }>;
  accessors?: Array<{ count: number }>;
};

function triangleCount(document: GltfDocument, meshIndex: number): number {
  const mesh = document.meshes?.[meshIndex];
  return (mesh?.primitives ?? []).reduce((total, primitive) => {
    const count = primitive.indices === undefined ? 0 : document.accessors?.[primitive.indices]?.count ?? 0;
    const mode = primitive.mode ?? 4;
    return total + (mode === 4 ? Math.floor(count / 3) : mode === 5 || mode === 6 ? Math.max(0, count - 2) : 0);
  }, 0);
}

describe('bundled species GLB prototypes', () => {
  it('keeps each attributed preview valid, rigged, animated and hash-pinned', async () => {
    expect(manifest.productionReady).toBe(false);
    expect([...new Set(manifest.models.map((model) => model.species))].sort()).toEqual(['cat', 'dog', 'rabbit']);
    expect(manifest.models).toHaveLength(4);
    expect(manifest.models.find((model) => model.file === 'corgi.glb')?.license).toBe('CC0-1.0');
    for (const model of manifest.models) {
      expect(model.license).toMatch(/^CC/);
      const bytes = new Uint8Array(await readFile(`${root}${model.file}`));
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(model.sha256);
      const result = await validator.validateBytes(bytes, { uri: model.file });
      expect(result.issues.numErrors).toBe(model.validation.errors);
      expect(result.issues.numErrors).toBe(0);
      const jsonLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(12, true);
      const document = JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + jsonLength)).trim()) as GltfDocument;
      expect(document.skins?.length).toBeGreaterThan(0);
      expect(document.animations?.map((clip) => clip.name)).toEqual(expect.arrayContaining(model.clips));
      expect(document.meshes?.length).toBeGreaterThan(0);
      expect(document.meshes?.every((_mesh, index) => triangleCount(document, index) <= 15_000)).toBe(true);
    }
  });
});
