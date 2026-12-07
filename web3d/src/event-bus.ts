export type PetAction = 'idle' | 'walk' | 'play' | 'sleep' | 'greet';
export type VocalKind = 'bark' | 'whimper' | 'purr' | 'meow' | 'chirp' | 'squeak';

export interface PetEventMap {
  'pet:animate': { action: PetAction; intensity?: number; durationMs?: number };
  'pet:emotion': {
    affection?: number; energy?: number; hunger?: number; happiness?: number; fear?: number; durationMs?: number;
  };
  'pet:vocalize': { kind: VocalKind; intensity: number };
  'pet:react': { kind: 'look' | 'approach' | 'nuzzle' | 'play'; target?: 'user' | 'cursor' | 'sound' };
}

export type PetEventName = keyof PetEventMap;
type Handler<K extends PetEventName> = (detail: PetEventMap[K]) => void;

/** Small typed facade over EventTarget; listeners are isolated and removable. */
export class PetEventBus {
  private readonly target = new EventTarget();
  on<K extends PetEventName>(name: K, handler: Handler<K>): () => void {
    const listener = (event: Event): void => handler((event as CustomEvent<PetEventMap[K]>).detail);
    this.target.addEventListener(name, listener);
    return () => this.target.removeEventListener(name, listener);
  }
  emit<K extends PetEventName>(name: K, detail: PetEventMap[K]): void {
    this.target.dispatchEvent(new CustomEvent(name, { detail }));
  }
}

export const petEvents = new PetEventBus();
