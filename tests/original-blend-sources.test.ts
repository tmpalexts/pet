import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../assets/source/original-blends/', import.meta.url));
const manifest = JSON.parse(await readFile(`${root}manifest.json`, 'utf8')) as {
  runtimeReady: boolean;
  characters: Array<{ name: string; file: string; sha256: string; bytes: number }>;
};

describe('user-provided Blender source files', () => {
  it('preserves the original Blender 2.79 payloads and checksums', async () => {
    expect(manifest.runtimeReady).toBe(false);
    expect(manifest.characters.map(({ name }) => name).sort()).toEqual(['Buddy', 'Nina', 'Penny']);
    for (const character of manifest.characters) {
      const bytes = await readFile(`${root}${character.file}`);
      expect(bytes.subarray(0, 12).toString('ascii')).toMatch(/^BLENDER-v279/);
      expect(bytes.byteLength).toBe(character.bytes);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(character.sha256);
    }
  });
});
