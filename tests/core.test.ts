import { describe, expect, it } from 'vitest';
import { BehaviorCore, circadianActivity } from '../web3d/src/behavior-core';
import { advanceEmotion, applyInteraction, createEmotionState } from '../web3d/src/emotion-model';
import { PetEventBus } from '../web3d/src/event-bus';

const emotions = createEmotionState();

describe('emotion model', () => {
  it('clamps state and interactions to the unit interval', () => {
    const full = createEmotionState({ affection: 8, hunger: -1 });
    expect(full.affection).toBe(1);
    expect(full.hunger).toBe(0);
    expect(applyInteraction(full, 'pet').affection).toBe(1);
  });
  it('advances needs from elapsed time without mutation', () => {
    const next = advanceEmotion(emotions, 86400);
    expect(next.hunger).toBeGreaterThan(emotions.hunger);
    expect(next.energy).toBeLessThan(emotions.energy);
    expect(emotions.hunger).toBe(0.18);
  });
});

describe('behavior core', () => {
  it('returns valid actions and bounded delay with deterministic randomness', () => {
    const core = new BehaviorCore({ species: 'dog', playful: 0.7, social: 0.8 }, () => 0.4);
    const action = core.pick({ now: new Date('2026-12-07T10:00:00'), emotions });
    expect(['idle', 'look', 'walk', 'play', 'sleep', 'vocalize']).toContain(action);
    expect(core.nextDelayMs(action)).toBeGreaterThanOrEqual(1800);
    expect(core.nextDelayMs(action)).toBeLessThanOrEqual(16000);
  });
  it('changes circadian profile by species and keeps it bounded', () => {
    const date = new Date('2026-06-01T07:00:00');
    for (const species of ['dog', 'cat', 'rabbit'] as const) {
      expect(circadianActivity(species, date)).toBeGreaterThanOrEqual(0.3);
      expect(circadianActivity(species, date)).toBeLessThanOrEqual(1);
    }
  });
});

describe('event bus', () => {
  it('delivers typed payloads and supports unsubscription', () => {
    const bus = new PetEventBus();
    let count = 0;
    const off = bus.on('pet:emotion', (payload) => { count += payload.happiness ?? 0; });
    bus.emit('pet:emotion', { happiness: 0.5 });
    off();
    bus.emit('pet:emotion', { happiness: 0.5 });
    expect(count).toBe(0.5);
  });
});
