import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

type Morphs = {
  snout_length: number; snout_width: number; ear_length: number; ear_width: number; ear_droop: number;
  tail_length: number; tail_puff: number; cheek_puff: number; body_bulk: number;
};
type Skin = {
  id: string; morphs: Morphs; boneOffsets: { Jaw: number[] }; scale: number;
  audioProfile: { basePitch: number; pitchRange: number[]; timbre: string };
  textures: { albedo: string; normal: string; orm: string };
};
const skinPath = (species: string): string => fileURLToPath(new URL(`../assets/skins/${species}/skin.json`, import.meta.url));

async function getSkin(species: string): Promise<Skin> { return JSON.parse(await readFile(skinPath(species), 'utf8')) as Skin; }

describe('species skins', () => {
  it('keep the required recipe fields and distinct anatomical signatures', async () => {
    const [dog, cat, rabbit] = await Promise.all(['dog', 'cat', 'rabbit'].map(getSkin)) as [Skin, Skin, Skin];
    const requiredMorphs = ['snout_length', 'snout_width', 'ear_length', 'ear_width', 'ear_droop', 'tail_length', 'tail_puff', 'cheek_puff', 'body_bulk'];
    for (const [index, skin] of [dog, cat, rabbit].entries()) {
      expect(skin.id).toBe(['dog', 'cat', 'rabbit'][index]);
      expect(Object.keys(skin.morphs).sort()).toEqual([...requiredMorphs].sort());
      for (const weight of Object.values(skin.morphs)) {
        expect(weight).toBeGreaterThanOrEqual(0);
        expect(weight).toBeLessThanOrEqual(1);
      }
      expect(skin.boneOffsets.Jaw).toHaveLength(3);
      expect(skin.scale).toBeGreaterThan(0);
      expect(skin.audioProfile.basePitch).toBeGreaterThan(0);
      expect(skin.audioProfile.pitchRange).toHaveLength(2);
      expect(skin.textures).toHaveProperty('albedo');
      expect(skin.textures).toHaveProperty('normal');
      expect(skin.textures).toHaveProperty('orm');
    }
    expect(dog.morphs.snout_length).toBeGreaterThan(cat.morphs.snout_length);
    expect(cat.morphs.snout_length).toBeGreaterThan(rabbit.morphs.snout_length);
    expect(rabbit.morphs.ear_length).toBeGreaterThan(cat.morphs.ear_length);
    expect(rabbit.morphs.ear_length).toBeGreaterThan(dog.morphs.ear_length);
    expect(rabbit.morphs.tail_puff).toBeGreaterThan(cat.morphs.tail_puff);
    expect(cat.morphs.tail_length).toBeGreaterThan(rabbit.morphs.tail_length);
    expect(dog.audioProfile.timbre).not.toBe(cat.audioProfile.timbre);
    expect(cat.audioProfile.timbre).not.toBe(rabbit.audioProfile.timbre);
  });
});
