export interface EmotionState {
  affection: number;
  energy: number;
  hunger: number;
  happiness: number;
  fear: number;
  arousal: number;
}

export type EmotionInput = Partial<EmotionState>;
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

export function createEmotionState(seed: EmotionInput = {}): EmotionState {
  return {
    affection: clamp(seed.affection ?? 0.55),
    energy: clamp(seed.energy ?? 0.78),
    hunger: clamp(seed.hunger ?? 0.18),
    happiness: clamp(seed.happiness ?? 0.68),
    fear: clamp(seed.fear ?? 0.05),
    arousal: clamp(seed.arousal ?? 0.3),
  };
}

/** Pure needs update; elapsed time is in seconds, never tied to a browser timer. */
export function advanceEmotion(state: EmotionState, elapsedSeconds: number): EmotionState {
  const dt = Math.max(0, Math.min(elapsedSeconds, 3600));
  return {
    affection: state.affection,
    energy: clamp(state.energy - dt / 86_400 * 0.7),
    hunger: clamp(state.hunger + dt / 86_400 * 0.85),
    happiness: clamp(state.happiness - dt / 86_400 * 0.3),
    fear: clamp(state.fear * Math.exp(-dt / 24)),
    arousal: clamp(state.arousal * Math.exp(-dt / 18)),
  };
}

export function applyInteraction(state: EmotionState, kind: 'pet' | 'play' | 'feed' | 'startle'): EmotionState {
  switch (kind) {
    case 'pet': return { ...state, affection: clamp(state.affection + 0.09), happiness: clamp(state.happiness + 0.07), fear: clamp(state.fear - 0.04) };
    case 'play': return { ...state, happiness: clamp(state.happiness + 0.12), energy: clamp(state.energy - 0.08), arousal: clamp(state.arousal + 0.12) };
    case 'feed': return { ...state, hunger: clamp(state.hunger - 0.35), happiness: clamp(state.happiness + 0.05) };
    case 'startle': return { ...state, fear: clamp(state.fear + 0.25), arousal: clamp(state.arousal + 0.2) };
  }
}
