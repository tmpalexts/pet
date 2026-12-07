import type { EmotionState } from './emotion-model';

export type BehaviorAction = 'idle' | 'look' | 'walk' | 'play' | 'sleep' | 'vocalize';
export interface BehaviorContext { now: Date; emotions: EmotionState; lastAction?: BehaviorAction; }
export interface BehaviorProfile { species: 'dog' | 'cat' | 'rabbit'; playful: number; social: number; crepuscular?: boolean; }

const ACTIONS: BehaviorAction[] = ['idle', 'look', 'walk', 'play', 'sleep', 'vocalize'];
const BASE: Record<BehaviorAction, number> = { idle: 0.22, look: 0.13, walk: 0.18, play: 0.16, sleep: 0.12, vocalize: 0.1 };
const TRANSITIONS: Record<BehaviorAction, Partial<Record<BehaviorAction, number>>> = {
  idle: { look: 1.8, walk: 1.1, play: 1.1, sleep: 0.7 },
  look: { idle: 1.7, walk: 1.3, vocalize: 1.2, play: 0.8 },
  walk: { idle: 1.8, look: 1.2, play: 1.1, vocalize: 0.8 },
  play: { idle: 1.8, walk: 1.2, vocalize: 1.1, sleep: 0.5 },
  sleep: { idle: 2.2, look: 0.4, walk: 0.3 },
  vocalize: { idle: 1.7, look: 1.2, walk: 0.9 },
};

export function circadianActivity(species: BehaviorProfile['species'], date: Date): number {
  const hour = date.getHours() + date.getMinutes() / 60;
  const phase = species === 'cat' ? 7.5 : species === 'dog' ? 10 : 14.5;
  const main = 0.5 + 0.5 * Math.cos((hour - phase) / 24 * Math.PI * 2);
  if (species === 'cat') return Math.max(0.3, Math.min(1, 0.55 * main + 0.45 * (0.5 + 0.5 * Math.cos((hour - 19) / 24 * Math.PI * 2))));
  return Math.max(0.3, Math.min(1, main));
}

/** Weighted Markov action selector with need modulation and n-gram anti-repeat. */
export class BehaviorCore {
  private sequence: BehaviorAction[] = [];
  private cooldownUntil = 0;
  constructor(
    private readonly profile: BehaviorProfile,
    private readonly random: () => number = Math.random,
  ) {}

  pick(context: BehaviorContext): BehaviorAction {
    const { emotions, now } = context;
    const circadian = circadianActivity(this.profile.species, now);
    const weights: Record<BehaviorAction, number> = { ...BASE };
    for (const action of ACTIONS) weights[action] = (weights[action] ?? 0) * (TRANSITIONS[context.lastAction ?? 'idle'][action] ?? 1);
    weights.play *= 0.45 + this.profile.playful * 1.1 + emotions.happiness * 0.5;
    weights.look *= 0.55 + this.profile.social * 0.7 + emotions.affection * 0.4;
    weights.walk *= 0.35 + circadian * 0.9;
    weights.sleep *= (1 - emotions.energy) * 2.5 + 0.15;
    weights.play *= emotions.energy * (1 - emotions.fear * 0.7);
    weights.vocalize *= 0.5 + emotions.arousal + emotions.affection * 0.25;
    if (now.getTime() < this.cooldownUntil) weights.vocalize *= 0.15;
    for (const action of ACTIONS) {
      if (this.sequence.at(-1) === action) weights[action] *= 0.28;
      if (this.sequence.slice(-3).filter((item) => item === action).length >= 2) weights[action] *= 0.45;
    }
    const total = ACTIONS.reduce((sum, action) => sum + Math.max(0, weights[action]), 0);
    let roll = Math.max(0, Math.min(0.999999999, this.random())) * total;
    let selected: BehaviorAction = 'idle';
    for (const action of ACTIONS) {
      roll -= Math.max(0, weights[action]);
      if (roll <= 0) { selected = action; break; }
    }
    this.sequence.push(selected);
    if (this.sequence.length > 12) this.sequence.shift();
    if (selected === 'vocalize') this.cooldownUntil = Date.now() + 45_000;
    return selected;
  }

  /** Variable organic pause. Inject a random source to make tests repeatable. */
  nextDelayMs(action: BehaviorAction, circadian = 0.65): number {
    const ranges: Record<BehaviorAction, [number, number]> = {
      idle: [3200, 7000], look: [2600, 5800], walk: [4500, 9000],
      play: [4500, 8500], sleep: [8000, 16000], vocalize: [3500, 7200],
    };
    const [low, high] = ranges[action];
    const result = low + Math.max(0, Math.min(0.999999, this.random())) * (high - low);
    return Math.round(Math.max(1800, Math.min(16_000, result / (0.65 + 0.6 * circadian))));
  }
}
