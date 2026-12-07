import './style.css';
import { PetAnimator, type PetSkin } from './animator';
import { AudioSynth } from './audio-synth';
import { BehaviorCore, type BehaviorAction } from './behavior-core';
import { advanceEmotion, applyInteraction, createEmotionState, type EmotionState } from './emotion-model';
import { petEvents } from './event-bus';
import { MemoryStore } from './memory-store';
import { askPet } from './ai-bridge';

const species = ['dog', 'cat', 'rabbit'] as const;
type Species = typeof species[number];
const skinUrls: Record<Species, string> = {
  dog: `${import.meta.env.BASE_URL}dog/skin.json`, cat: `${import.meta.env.BASE_URL}cat/skin.json`, rabbit: `${import.meta.env.BASE_URL}rabbit/skin.json`,
};
type Look = { id: string; label: string; coat: string; modelFile?: string; credit?: { text: string; url: string } };
const looks: Record<Species, Look[]> = {
  dog: [
    { id: 'shepherd', label: 'Pastore', coat: '#fff0d2', credit: { text: 'Pastore Tedesco di DreamNoms · CC BY 4.0 · Sketchfab', url: 'https://sketchfab.com/3d-models/stylized-low-poly-german-shepherd-18d8fbe184c5448283762893b6ea9752' } },
    { id: 'corgi', label: 'Corgi', coat: '#fff4dc', modelFile: 'corgi.glb', credit: { text: 'Corgi di Gobkit · CC0 1.0', url: 'https://github.com/Ariescar/gobkit-free-assets' } },
    { id: 'labrador', label: 'Labrador', coat: '#805638' },
    { id: 'husky', label: 'Husky', coat: '#b8c6d0' },
  ],
  cat: [
    { id: 'ginger', label: 'Ginger', coat: '#fff0d9', credit: { text: 'Gatto ginger di Popyca · CC0 1.0 · Vuena', url: 'https://github.com/Vuena/free-low-poly-animals-cc0' } },
    { id: 'tuxedo', label: 'Tuxedo', coat: '#45464a' },
    { id: 'siamese', label: 'Siamese', coat: '#b7a28b' },
    { id: 'calico', label: 'Calico', coat: '#c98245' },
  ],
  rabbit: [
    { id: 'cream', label: 'Crema', coat: '#fff2dc', credit: { text: 'Coniglio low-poly di Tin3D · CC BY 4.0 · Sketchfab', url: 'https://sketchfab.com/3d-models/low-poly-rabbit-284412021a4c42879b894271c0bcc634' } },
    { id: 'dutch', label: 'Olandese', coat: '#6a5140' },
    { id: 'lop', label: 'Ariete', coat: '#b98e6b' },
    { id: 'silver', label: 'Grigio', coat: '#a6a8a9' },
  ],
};
const canvas = document.querySelector<HTMLCanvasElement>('#pet-canvas');
if (!canvas) throw new Error('Missing pet canvas');
const animator = new PetAnimator(canvas);
const audio = new AudioSynth();
const memory = new MemoryStore();
const STATE_KEY = 'pet-wellbeing-v1';
function loadWellbeing(): EmotionState {
  try { return createEmotionState(JSON.parse(localStorage.getItem(STATE_KEY) ?? '{}') as Partial<EmotionState>); }
  catch { return createEmotionState(); }
}
function saveWellbeing(): void { try { localStorage.setItem(STATE_KEY, JSON.stringify(emotion)); } catch { /* Private browsing may disable storage. */ } }
let emotion: EmotionState = loadWellbeing();
let activeSpecies: Species = 'dog';
let behavior = new BehaviorCore({ species: activeSpecies, playful: 0.72, social: 0.78 });
let lastAction: BehaviorAction | undefined;
let audioEnabled = false;
let pointerDown: { x: number; y: number } | undefined;

const status = document.querySelector<HTMLElement>('#status');
const chatStatus = document.querySelector<HTMLElement>('#chat-status');
const announce = (message: string): void => { if (status) status.textContent = message; };
const meters: Record<string, HTMLElement | null> = {
  affection: document.querySelector('#affection'), energy: document.querySelector('#energy'), happiness: document.querySelector('#happiness'), hunger: document.querySelector('#hunger'),
};
function renderEmotion(): void {
  for (const [key, element] of Object.entries(meters)) if (element instanceof HTMLProgressElement) element.value = emotion[key as keyof EmotionState];
}

let activeLook = 'shepherd';
async function selectSpecies(id: Species, requestedLook?: string): Promise<void> {
  activeSpecies = id;
  const names: Record<Species, string> = { dog: 'Cane', cat: 'Gatto', rabbit: 'Coniglio' };
  const look = looks[id].find((item) => item.id === requestedLook) ?? looks[id][0]!;
  activeLook = look.id;
  const lookOptions = document.querySelector<HTMLElement>('#look-options');
  if (lookOptions) {
    lookOptions.replaceChildren(...looks[id].map((item) => {
      const button = document.createElement('button');
      button.type = 'button'; button.className = `look-button${item.id === look.id ? ' active' : ''}`;
      button.dataset.look = item.id; button.setAttribute('aria-pressed', String(item.id === look.id));
      button.textContent = item.label; button.addEventListener('click', () => void selectSpecies(id, item.id));
      return button;
    }));
  }
  let loaded = false;
  try {
    const response = await fetch(skinUrls[id]);
    if (!response.ok) throw new Error('Skin not found');
    const skin = await response.json() as PetSkin;
    if (id !== activeSpecies || look.id !== activeLook) return;
    audio.setProfile(skin.audioProfile);
    loaded = await animator.loadSpeciesModel(id, skin, look.modelFile);
    if (id !== activeSpecies || look.id !== activeLook) return;
    if (loaded) animator.setCoatColor(look.coat);
    else {
      animator.applySkin(skin);
      await animator.loadBaseModel();
    }
  } catch {
    if (id !== activeSpecies || look.id !== activeLook) return;
    await animator.loadBaseModel();
  }
  behavior = new BehaviorCore({ species: id, playful: id === 'dog' ? 0.82 : id === 'cat' ? 0.62 : 0.7, social: id === 'cat' ? 0.48 : 0.76 });
  document.querySelectorAll<HTMLButtonElement>('[data-skin]').forEach((button) => {
    const selected = button.dataset.skin === id;
    button.classList.toggle('active', selected); button.setAttribute('aria-pressed', String(selected));
  });
  document.querySelectorAll<HTMLButtonElement>('[data-look]').forEach((button) => {
    const selected = button.dataset.look === look.id;
    button.classList.toggle('active', selected); button.setAttribute('aria-pressed', String(selected));
  });
  const heading = document.querySelector<HTMLElement>('#pet-title');
  if (heading) heading.textContent = `${names[id]} ${look.label.toLowerCase()}, al tuo ritmo.`;
  const credit = document.querySelector<HTMLAnchorElement>('#asset-credit');
  const source = look.credit ?? looks[id][0]!.credit!;
  if (credit) { credit.href = source.url; credit.textContent = source.text; }
  const note = document.querySelector<HTMLElement>('#asset-note');
  if (note) note.textContent = loaded
    ? (look.modelFile ? 'Modello Corgi CC0 distinto; le altre opzioni sono tinte del modello base.' : 'Anteprima prototipo: la variante cambia il colore, non la geometria della razza.')
    : 'Modello procedurale temporaneo — asset di produzione non disponibile.';
  announce(loaded ? `${names[id]} ${look.label.toLowerCase()} qui con te · prototipo locale caricato` : `${names[id]} qui con te · uso il modello temporaneo`);
}

for (const button of document.querySelectorAll<HTMLButtonElement>('[data-skin]')) {
  button.addEventListener('click', () => { const id = button.dataset.skin; if (id && species.includes(id as Species)) void selectSpecies(id as Species); });
}

function interact(kind: 'pet' | 'play'): void {
  emotion = applyInteraction(emotion, kind);
  saveWellbeing();
  audio.setEmotion({ arousal: emotion.arousal, fear: emotion.fear, affection: emotion.affection });
  renderEmotion();
  animator.setAction(kind === 'pet' ? 'greet' : 'play');
  if (audioEnabled) audio.vocalize(activeSpecies === 'dog' ? 'bark' : activeSpecies === 'cat' ? 'purr' : 'chirp', 0.35);
  announce(kind === 'pet' ? 'Una carezza ricambiata.' : 'Che bello giocare insieme!');
}
document.querySelector('#pet-me')?.addEventListener('click', () => interact('pet'));
document.querySelector('#play-button')?.addEventListener('click', () => interact('play'));
document.querySelector('#feed-button')?.addEventListener('click', () => {
  emotion = applyInteraction(emotion, 'feed'); saveWellbeing(); renderEmotion();
  animator.setAction('greet'); if (audioEnabled) audio.vocalize(activeSpecies === 'cat' ? 'purr' : activeSpecies === 'dog' ? 'bark' : 'chirp', 0.2);
  const care = document.querySelector<HTMLElement>('#care-status'); if (care) care.textContent = 'Snack immaginario offerto: fame e umore migliorano. Tutto resta sul dispositivo.';
});
document.querySelector('#nap-button')?.addEventListener('click', () => {
  emotion = { ...emotion, energy: Math.min(1, emotion.energy + 0.2), happiness: Math.min(1, emotion.happiness + 0.03), arousal: Math.max(0, emotion.arousal - 0.12) };
  saveWellbeing(); renderEmotion(); animator.setAction('sleep', 3_500);
  const care = document.querySelector<HTMLElement>('#care-status'); if (care) care.textContent = 'Un pisolino tranquillo: energia recuperata, senza fretta.';
});
const wellbeingTips = [
  'Una routine gentile alterna gioco, riposo e momenti tranquilli.',
  'Anche una breve pausa condivisa può essere un piccolo momento di benessere.',
  'Ogni pet ha il suo ritmo: osservare e rispettare i suoi tempi è una forma di cura.',
  'Un gioco breve e delicato è spesso più piacevole di una sessione troppo lunga.',
];
let tipIndex = Math.floor(Math.random() * wellbeingTips.length);
document.querySelector('#tip-button')?.addEventListener('click', () => {
  const care = document.querySelector<HTMLElement>('#care-status'); if (care) care.textContent = wellbeingTips[tipIndex++ % wellbeingTips.length]!;
});
const nameInput = document.querySelector<HTMLInputElement>('#profile-name');
if (nameInput) {
  try { nameInput.value = localStorage.getItem('pet-profile-name') ?? ''; } catch { /* Optional local profile. */ }
  nameInput.addEventListener('change', () => {
    try { localStorage.setItem('pet-profile-name', nameInput.value.trim().slice(0, 24)); } catch { /* Optional local profile. */ }
    const subtitle = document.querySelector<HTMLElement>('#pet-subtitle');
    if (subtitle) subtitle.textContent = nameInput.value.trim() ? `Un piccolo saluto per ${nameInput.value.trim()}: ogni tanto si muove e aspetta una carezza.` : 'Ogni tanto si muove, ti guarda e aspetta una carezza.';
  });
}
document.querySelector('#sound-button')?.addEventListener('click', async (event) => {
  audioEnabled = !audioEnabled;
  const button = event.currentTarget as HTMLButtonElement;
  button.setAttribute('aria-pressed', String(audioEnabled));
  if (audioEnabled) { await audio.unlock(); audio.vocalize('chirp', 0.2); }
});

canvas.addEventListener('pointerdown', (event) => { pointerDown = { x: event.clientX, y: event.clientY }; });
canvas.addEventListener('pointerup', (event) => {
  if (!pointerDown) return;
  const dx = event.clientX - pointerDown.x; const dy = event.clientY - pointerDown.y;
  if (Math.hypot(dx, dy) < 10) interact('pet');
  else animator.rotateBy(dx * 0.008);
  pointerDown = undefined;
});
canvas.addEventListener('pointercancel', () => { pointerDown = undefined; });

petEvents.on('pet:animate', ({ action, durationMs }) => animator.setAction(action, durationMs));
petEvents.on('pet:emotion', (update) => { emotion = { ...emotion, ...update }; audio.setEmotion({ arousal: emotion.arousal, fear: emotion.fear, affection: emotion.affection }); renderEmotion(); });
petEvents.on('pet:vocalize', ({ kind, intensity }) => { if (audioEnabled) audio.vocalize(kind, intensity); });
petEvents.on('pet:react', ({ kind }) => animator.setAction(kind === 'play' ? 'play' : 'greet'));

let lastTick = Date.now();
function scheduleAutonomy(): void {
  const elapsed = (Date.now() - lastTick) / 1000; lastTick = Date.now();
  emotion = advanceEmotion(emotion, elapsed); renderEmotion();
  if (elapsed >= 60) saveWellbeing();
  const action = behavior.pick({ now: new Date(), emotions: emotion, ...(lastAction ? { lastAction } : {}) });
  lastAction = action;
  if (action !== 'idle' && action !== 'sleep') {
    if (action === 'vocalize' && audioEnabled) audio.vocalize(activeSpecies === 'cat' ? 'meow' : activeSpecies === 'dog' ? 'whimper' : 'squeak', 0.22);
    else if (action === 'vocalize') animator.setAction('greet');
    else animator.setAction(action === 'look' ? 'greet' : action);
  }
  window.setTimeout(scheduleAutonomy, behavior.nextDelayMs(action));
}
window.setTimeout(scheduleAutonomy, 3800);

const aiEnabled = document.querySelector<HTMLInputElement>('#ai-enabled');
document.querySelector<HTMLFormElement>('#chat-form')?.addEventListener('submit', async (event) => {
  event.preventDefault();
  const input = document.querySelector<HTMLInputElement>('#chat-input');
  const text = input?.value.trim();
  if (!input || !text) return;
  if (!aiEnabled?.checked) { if (chatStatus) chatStatus.textContent = 'Attiva prima il compagno AI: il testo non è stato inviato.'; return; }
  if (chatStatus) chatStatus.textContent = 'Il pet ascolta…';
  const history = await memory.all().catch(() => []);
  const messages = [
    ...history.slice(-18).map(({ role, content }) => ({ role, content })),
    { role: 'user' as const, content: text },
  ];
  const response = await askPet(messages);
  if (response) {
    const now = Date.now();
    await memory.add({ id: crypto.randomUUID(), role: 'user', content: text, timestamp: now });
    if (response.message) await memory.add({ id: crypto.randomUUID(), role: 'assistant', content: response.message, timestamp: now + 1 });
    if (chatStatus) chatStatus.textContent = response.message ?? 'Il tuo pet ha reagito. I ricordi restano in questo browser.';
    input.value = '';
  } else if (chatStatus) chatStatus.textContent = 'AI non disponibile: il pet resta qui con te e continua offline.';
});

document.querySelector('#reset-memory')?.addEventListener('click', async () => {
  try {
    await memory.clear();
    try { localStorage.removeItem(STATE_KEY); localStorage.removeItem('pet-profile-name'); } catch { /* Storage may be unavailable. */ }
    emotion = createEmotionState(); renderEmotion();
    if (nameInput) nameInput.value = '';
    const subtitle = document.querySelector<HTMLElement>('#pet-subtitle');
    if (subtitle) subtitle.textContent = 'Ogni tanto si muove, ti guarda e aspetta una carezza.';
    if (chatStatus) chatStatus.textContent = 'Ricordi, profilo e bisogni salvati localmente sono stati cancellati.';
  }
  catch { if (chatStatus) chatStatus.textContent = 'Impossibile accedere alla memoria locale in questo browser.'; }
});

void selectSpecies('dog'); renderEmotion();
