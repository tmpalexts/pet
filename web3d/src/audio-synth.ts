import type { VocalKind } from './event-bus';

export interface AudioProfile { basePitch: number; pitchRange: [number, number]; formantShift: number; noiseAmount: number; attack: number; release: number; timbre: 'bark' | 'purr' | 'chirp'; }
const DEFAULT_PROFILE: AudioProfile = { basePitch: 220, pitchRange: [150, 360], formantShift: 1, noiseAmount: 0.2, attack: 0.015, release: 0.18, timbre: 'chirp' };

/** Procedural-only synth; noise is prepared once, and event timing uses AudioContext time. */
export class AudioSynth {
  private context?: AudioContext;
  private master?: GainNode;
  private noise?: AudioBuffer;
  private profile = DEFAULT_PROFILE;
  private emotion = { arousal: 0.3, fear: 0, affection: 0.5 };
  setProfile(profile: AudioProfile): void { this.profile = profile; }
  setEmotion(emotion: Partial<typeof this.emotion>): void { this.emotion = { ...this.emotion, ...emotion }; }

  async unlock(): Promise<void> {
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: 'interactive' });
      this.master = this.context.createGain();
      this.master.gain.value = 0.42;
      this.master.connect(this.context.destination);
      this.noise = this.context.createBuffer(1, this.context.sampleRate, this.context.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
    }
    if (this.context.state !== 'running') await this.context.resume();
  }

  vocalize(kind: VocalKind, intensity = 0.6): void {
    const ctx = this.context;
    const destination = this.master;
    if (!ctx || !destination || ctx.state !== 'running') return;
    const now = ctx.currentTime + 0.003;
    const level = Math.max(0.05, Math.min(1, intensity));
    const duration = kind === 'purr' ? 0.48 : kind === 'bark' ? 0.24 : 0.32;
    const pitch = Math.max(this.profile.pitchRange[0], Math.min(this.profile.pitchRange[1], this.profile.basePitch * (0.76 + this.emotion.arousal * 0.5 + this.emotion.fear * 0.2)));
    const envelope = ctx.createGain();
    const peak = Math.max(0.015, level * 0.35);
    const attackEnd = now + Math.max(0.006, this.profile.attack);
    const decayEnd = Math.min(now + duration * 0.45, attackEnd + 0.05);
    const sustain = Math.max(0.004, peak * 0.62);
    envelope.gain.setValueAtTime(0.0001, now);
    envelope.gain.exponentialRampToValueAtTime(peak, attackEnd);
    envelope.gain.exponentialRampToValueAtTime(sustain, decayEnd);
    envelope.gain.setValueAtTime(sustain, now + duration);
    envelope.gain.exponentialRampToValueAtTime(0.0001, now + duration + this.profile.release);
    envelope.connect(destination);
    const osc = ctx.createOscillator();
    osc.type = kind === 'purr' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(pitch, now);
    osc.frequency.exponentialRampToValueAtTime(pitch * (kind === 'bark' ? 0.58 : 1.12), now + duration);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass'; band.frequency.value = 700 * this.profile.formantShift; band.Q.value = kind === 'purr' ? 2 : 1.1;
    osc.connect(band); band.connect(envelope);
    const vibrato = ctx.createOscillator(); vibrato.type = 'sine'; vibrato.frequency.value = 5.2 + this.emotion.arousal * 2.5;
    const vibratoDepth = ctx.createGain(); vibratoDepth.gain.value = pitch * 0.018;
    vibrato.connect(vibratoDepth); vibratoDepth.connect(osc.frequency);
    const tremolo = ctx.createOscillator(); tremolo.type = 'sine'; tremolo.frequency.value = 6.5;
    const tremoloDepth = ctx.createGain(); tremoloDepth.gain.value = peak * 0.08;
    tremolo.connect(tremoloDepth); tremoloDepth.connect(envelope.gain);
    osc.start(now); vibrato.start(now); tremolo.start(now);
    const stopAt = now + duration + this.profile.release + 0.02;
    osc.stop(stopAt); vibrato.stop(stopAt); tremolo.stop(stopAt);
    if (this.noise && this.profile.noiseAmount > 0) {
      const source = ctx.createBufferSource(); source.buffer = this.noise;
      const noiseGain = ctx.createGain(); noiseGain.gain.value = this.profile.noiseAmount * level * 0.25;
      const noiseFilter = ctx.createBiquadFilter(); noiseFilter.type = 'bandpass'; noiseFilter.frequency.value = 1100 * this.profile.formantShift; noiseFilter.Q.value = 0.8;
      source.connect(noiseFilter); noiseFilter.connect(noiseGain); noiseGain.connect(envelope); source.start(now); source.stop(now + duration);
    }
    envelope.gain.setValueAtTime(0.0001, now + duration + this.profile.release + 0.03);
    window.setTimeout(() => envelope.disconnect(), (duration + this.profile.release + 0.12) * 1000);
  }
}
