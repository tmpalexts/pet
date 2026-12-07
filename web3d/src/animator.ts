import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import type { PetAction } from './event-bus';

export interface PetSkin {
  id: 'dog' | 'cat' | 'rabbit'; displayName: string;
  morphs: Record<string, number>; boneOffsets: Record<string, [number, number, number]>; anchorDrivers?: Record<string, Record<string, [number, number, number]>>; scale: number;
  audioProfile: { basePitch: number; pitchRange: [number, number]; formantShift: number; noiseAmount: number; attack: number; release: number; timbre: 'bark' | 'purr' | 'chirp' };
  textures: { albedo: string; normal: string; orm: string };
}

export class PetAnimator {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  readonly renderer: THREE.WebGLRenderer | null;
  private readonly context2d: CanvasRenderingContext2D | null;
  readonly root = new THREE.Group();
  private readonly clock = new THREE.Clock();
  private readonly loader: GLTFLoader;
  private mixer: THREE.AnimationMixer | undefined;
  private model: THREE.Object3D | undefined;
  private externalModelRoot: THREE.Group | undefined;
  private externalModelActive = false;
  private activeModelSpecies: PetSkin['id'] | undefined;
  private activeModelFile: string | undefined;
  private modelLoadRevision = 0;
  private modelFade: { previous?: THREE.Object3D; incoming: THREE.Object3D; startedAt: number; duration: number } | undefined;
  private readonly placeholderNodes: THREE.Object3D[] = [];
  private placeholderBody?: THREE.Mesh;
  private readonly placeholderEyes: THREE.Mesh[] = [];
  private readonly placeholderEars: THREE.Mesh[] = [];
  private reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  private skin?: PetSkin;
  private activeAction = 'idle';
  private actionRevision = 0;
  private targetScale = 1;
  private elapsed = 0;
  private userYaw = 0;
  private frame = 0;

  constructor(private readonly canvas: HTMLCanvasElement) {
    try {
      this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.context2d = null;
    } catch {
      this.renderer = null;
      this.context2d = canvas.getContext('2d');
    }
    this.camera.position.set(0, 1.3, 6.4);
    this.camera.lookAt(0, 0.85, 0);
    this.scene.add(new THREE.HemisphereLight(0xe6f2ff, 0x715247, 2.2));
    const key = new THREE.DirectionalLight(0xffd6a2, 3.1); key.position.set(-3, 5, 4); this.scene.add(key);
    const fill = new THREE.DirectionalLight(0xa3c5ff, 1.5); fill.position.set(3, 2, -2); this.scene.add(fill);
    this.scene.add(this.root);
    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    const draco = new DRACOLoader(); draco.setDecoderPath('/draco/'); this.loader.setDRACOLoader(draco);
    if (this.renderer) {
      const ktx2 = new KTX2Loader(); ktx2.setTranscoderPath('/basis/'); ktx2.detectSupport(this.renderer); this.loader.setKTX2Loader(ktx2);
    }
    this.makePlaceholder();
    this.placeholderNodes.push(...this.root.children);
    window.addEventListener('resize', this.resize);
    canvas.addEventListener('pointermove', this.trackPointer);
    canvas.addEventListener('pointerleave', this.resetPointer);
    this.resize();
    this.animate();
  }

  private makePlaceholder(): void {
    const fur = new THREE.MeshStandardMaterial({ color: '#dcae79', roughness: 0.88 });
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.78, 32, 20), fur); body.position.set(-0.18, 0.88, 0); body.scale.set(1.34, 0.76, 0.72); body.castShadow = true; this.root.add(body); this.placeholderBody = body;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.49, 32, 20), fur); head.position.set(0.78, 1.48, 0); head.scale.set(1.04, 0.96, 0.86); this.root.add(head);
    const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 16), new THREE.MeshStandardMaterial({ color: '#f0d9bd', roughness: 0.8 })); muzzle.position.set(1.13, 1.34, 0); muzzle.scale.set(1.15, 0.72, 0.85); this.root.add(muzzle);
    const dark = new THREE.MeshStandardMaterial({ color: '#33241e', roughness: 0.4 });
    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 14), dark); nose.position.set(1.34, 1.4, 0); this.root.add(nose);
    for (const z of [-0.25, 0.25]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.055, 16, 12), dark); eye.position.set(0.95, 1.58, z); eye.userData.basePosition = eye.position.clone(); this.root.add(eye); this.placeholderEyes.push(eye);
      const ear = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 14), fur); ear.position.set(0.55, 1.95, z * 1.45); ear.scale.set(0.52, 1.15, 0.34); this.root.add(ear); this.placeholderEars.push(ear);
    }
    const legs: Array<[number, number]> = [[-0.58, -0.4], [-0.58, 0.4], [0.55, -0.4], [0.55, 0.4]];
    for (const [x, z] of legs) {
      const leg = new THREE.Mesh(new THREE.CapsuleGeometry(0.13, 0.42, 5, 12), fur); leg.position.set(x, 0.38, z); leg.rotation.z = -0.13; this.root.add(leg);
    }
    const tail = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.52, 5, 12), fur); tail.position.set(-1.12, 1.13, 0); tail.rotation.z = Math.PI / 2.8; this.root.add(tail);
    const floor = new THREE.Mesh(new THREE.CircleGeometry(1.5, 48), new THREE.MeshBasicMaterial({ color: '#b9a58e', transparent: true, opacity: 0.18 })); floor.rotation.x = -Math.PI / 2; floor.position.y = 0.05; floor.scale.set(1.5, 0.57, 1); this.scene.add(floor);
  }

  /** Load the bundled shared placeholder GLB if a species prototype cannot be used. */
  async loadBaseModel(): Promise<void> {
    if (!this.renderer) return;
    try {
      const gltf = await this.loader.loadAsync(`${import.meta.env.BASE_URL}base_pet.glb`);
      if (!gltf.scene) return;
      this.removeExternalModel();
      this.placeholderNodes.forEach((node) => { node.visible = false; });
      this.model = gltf.scene; this.root.add(this.model);
      this.lodObjects = [];
      this.model.traverse((object) => { if (/^Pet_LOD[012]$/.test(object.name)) this.lodObjects.push(object); });
      this.selectLOD();
      this.mixer = new THREE.AnimationMixer(this.model);
      this.clips = gltf.animations;
      this.externalModelActive = false;
      this.activeModelSpecies = undefined;
      this.activeModelFile = undefined;
      if (this.skin) this.applySkin(this.skin);
    } catch {
      // Keep the explicitly temporary geometric stand-in visible.
    }
  }

  /** Load one local, attributed species prototype and smoothly crossfade from the previous mesh. */
  async loadSpeciesModel(species: PetSkin['id'], skin: PetSkin, modelFile = `${species}.glb`): Promise<boolean> {
    if (!this.renderer) return false;
    const revision = ++this.modelLoadRevision;
    const url = `${import.meta.env.BASE_URL}models/${modelFile}`;
    try {
      const gltf = await this.loader.loadAsync(url);
      if (revision !== this.modelLoadRevision || !gltf.scene) return false;
      this.finishModelFade();
      const scene = gltf.scene;
      scene.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(scene);
      const size = bounds.getSize(new THREE.Vector3());
      if (!Number.isFinite(size.y) || size.y <= 0) throw new Error(`Invalid model bounds for ${species}`);
      const center = bounds.getCenter(new THREE.Vector3());
      const targetHeight: Record<PetSkin['id'], number> = { dog: 1.85, cat: 1.45, rabbit: 1.45 };
      const fit = targetHeight[species] / size.y;
      const fitRoot = new THREE.Group();
      fitRoot.name = `ExternalPrototype_${species}`;
      fitRoot.scale.setScalar(fit);
      fitRoot.position.set(-center.x * fit, -bounds.min.y * fit, -center.z * fit);
      fitRoot.add(scene);
      this.root.add(fitRoot);
      this.placeholderNodes.forEach((node) => { node.visible = false; });

      const previous = this.externalModelRoot;
      this.externalModelRoot = fitRoot;
      this.model = scene;
      this.mixer?.stopAllAction();
      this.mixer = new THREE.AnimationMixer(scene);
      this.clips = gltf.animations;
      this.lodObjects = [];
      scene.traverse((object) => { if (/LOD[0-2]$/i.test(object.name)) this.lodObjects.push(object); });
      this.selectLOD();
      this.skin = skin;
      this.targetScale = skin.scale;
      this.externalModelActive = true;
      this.activeModelSpecies = species;
      this.activeModelFile = modelFile;
      this.setModelOpacity(fitRoot, 0);
      this.modelFade = { ...(previous ? { previous } : {}), incoming: fitRoot, startedAt: performance.now(), duration: 280 };
      this.setAction('idle', 1_000);
      return true;
    } catch {
      if (revision === this.modelLoadRevision) return false;
      return false;
    }
  }

  private setModelOpacity(root: THREE.Object3D, opacity: number): void {
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        material.transparent = opacity < 1;
        material.opacity = opacity;
        material.depthWrite = opacity >= 1;
        material.needsUpdate = true;
      }
    });
  }

  private disposeModel(root: THREE.Object3D): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    root.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
        materials.add(material);
        for (const value of Object.values(material)) if (value instanceof THREE.Texture) textures.add(value);
      }
    });
    geometries.forEach((geometry) => geometry.dispose());
    textures.forEach((texture) => texture.dispose());
    materials.forEach((material) => material.dispose());
  }

  private finishModelFade(): void {
    if (!this.modelFade) return;
    const { previous, incoming } = this.modelFade;
    if (previous) {
      this.root.remove(previous);
      this.disposeModel(previous);
    }
    this.setModelOpacity(incoming, 1);
    this.modelFade = undefined;
  }

  private advanceModelFade(): void {
    if (!this.modelFade) return;
    const { previous, incoming, startedAt, duration } = this.modelFade;
    const t = Math.min(1, Math.max(0, (performance.now() - startedAt) / duration));
    this.setModelOpacity(incoming, t);
    if (previous) this.setModelOpacity(previous, 1 - t);
    if (t < 1) return;
    if (previous) {
      this.root.remove(previous);
      this.disposeModel(previous);
    }
    this.setModelOpacity(incoming, 1);
    this.modelFade = undefined;
  }

  private removeExternalModel(): void {
    this.finishModelFade();
    if (!this.externalModelRoot) return;
    this.root.remove(this.externalModelRoot);
    this.disposeModel(this.externalModelRoot);
    this.externalModelRoot = undefined;
    this.model = undefined;
    this.mixer?.stopAllAction();
    this.mixer = undefined;
    this.clips = [];
    this.externalModelActive = false;
    this.activeModelSpecies = undefined;
    this.activeModelFile = undefined;
  }
  private clips: THREE.AnimationClip[] = [];
  private lodObjects: THREE.Object3D[] = [];
  private activeLod = '';
  private placeholderColor = '#dcae79';
  private readonly lookTarget = new THREE.Vector2();

  /** Apply a preview coat tint while preserving authored eyes, nose and mouth materials. */
  setCoatColor(color: string): void {
    if (!this.externalModelRoot) return;
    const tint = new THREE.Color(color);
    this.externalModelRoot.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      const sourceMaterials = Array.isArray(object.material) ? object.material : [object.material];
      const recolored = sourceMaterials.map((source) => {
        const material = source.clone();
        const label = `${object.name} ${material.name}`.toLowerCase();
        if (/(eye|iris|pupil|nose|mouth|tooth|teeth|tongue|claw)/.test(label)) return material;
        if (material instanceof THREE.MeshStandardMaterial) {
          const base = material.color.clone();
          material.color.copy(base.multiply(tint));
        }
        return material;
      });
      object.material = Array.isArray(object.material) ? recolored : recolored[0]!;
    });
  }

  applySkin(skin: PetSkin): void {
    this.skin = skin;
    this.targetScale = skin.scale;
    if (this.externalModelActive) return; // Preserve each source model's authored coat and materials.
    if (!this.model) {
      const color = skin.id === 'cat' ? '#65616c' : skin.id === 'rabbit' ? '#eadcc9' : '#dcae79';
      this.placeholderColor = color;
      this.root.traverse((obj) => { if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) obj.material.color.set(color); });
      return;
    }
    const speciesTint = skin.id === 'cat' ? '#d1d5e2' : skin.id === 'rabbit' ? '#fff5e8' : '#ffffff';
    this.model.traverse((obj) => {
      if (!(obj instanceof THREE.SkinnedMesh || obj instanceof THREE.Mesh)) return;
      const dict = obj.morphTargetDictionary;
      const influences = obj.morphTargetInfluences;
      if (dict && influences) for (const name of Object.keys(skin.morphs)) {
        const index = dict[name]; if (index !== undefined && typeof influences[index] !== 'number') influences[index] = 0;
      }
      for (const material of Array.isArray(obj.material) ? obj.material : [obj.material]) {
        if (material instanceof THREE.MeshStandardMaterial) material.color.set(speciesTint);
      }
    });
  }

  /** Smooth skin morph weights towards the newly selected species. */
  private applySkinMorphs(delta: number): void {
    if (!this.model || !this.skin) return;
    const blend = 1 - Math.exp(-Math.max(0, delta) * 7.5);
    this.model.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || !object.morphTargetDictionary || !object.morphTargetInfluences) return;
      for (const [name, target] of Object.entries(this.skin!.morphs)) {
        const index = object.morphTargetDictionary[name];
        if (index === undefined) continue;
        const current = object.morphTargetInfluences[index] ?? 0;
        object.morphTargetInfluences[index] = current + (target - current) * blend;
      }
    });
  }

  /** Apply skin and morph-correlated helper transforms after mixer updates. */
  private applyBoneOffsets(delta: number): void {
    if (!this.model || !this.skin) return;
    const bones = new Set([...Object.keys(this.skin.boneOffsets), ...Object.keys(this.skin.anchorDrivers ?? {})]);
    for (const bone of bones) {
      const helper = this.model.getObjectByName(`Offset_${bone}`);
      if (!helper) continue;
      if (!helper.userData.basePosition) helper.userData.basePosition = helper.position.clone();
      const origin = helper.userData.basePosition as THREE.Vector3;
      const offset = [...(this.skin.boneOffsets[bone] ?? [0, 0, 0])] as [number, number, number];
      for (const [morphName, delta] of Object.entries(this.skin.anchorDrivers?.[bone] ?? {})) {
        let weight = 0;
        this.model.traverse((object) => {
          if (!(object instanceof THREE.Mesh)) return;
          const index = object.morphTargetDictionary?.[morphName];
          const influence = index === undefined ? undefined : object.morphTargetInfluences?.[index];
          if (typeof influence === 'number') weight = Math.max(weight, influence);
        });
        offset[0] += delta[0] * weight; offset[1] += delta[1] * weight; offset[2] += delta[2] * weight;
      }
      const target = new THREE.Vector3(origin.x + offset[0], origin.y + offset[1], origin.z + offset[2]);
      helper.position.lerp(target, 1 - Math.exp(-Math.max(0, delta) * 9));
    }
  }

  rotateBy(deltaRadians: number): void { this.userYaw += deltaRadians; }

  setAction(action: PetAction, durationMs = 1800): void {
    this.activeAction = action;
    const revision = ++this.actionRevision;
    const aliases: Record<NonNullable<typeof this.activeModelSpecies>, Record<PetAction, string>> = {
      dog: { idle: 'idle', walk: 'walk', play: 'run', sleep: 'idle', greet: 'idle' },
      cat: { idle: 'idle', walk: 'walk', play: 'run', sleep: 'idle', greet: 'idle' },
      rabbit: { idle: 'idle', walk: 'run', play: 'run', sleep: 'idle', greet: 'idle' },
    };
    const wanted = this.activeModelFile === 'corgi.glb' ? 'clip' : this.activeModelSpecies ? aliases[this.activeModelSpecies][action] : action;
    const clip = this.clips.find((item) => item.name.toLowerCase().includes(wanted));
    let animation: THREE.AnimationAction | undefined;
    const looping = action === 'idle' || action === 'walk';
    if (clip && this.mixer) {
      this.mixer.stopAllAction();
      animation = this.mixer.clipAction(clip);
      animation.reset().fadeIn(0.22).setLoop(looping ? THREE.LoopRepeat : THREE.LoopOnce, looping ? Infinity : 1).play();
    }
    if (looping) return;
    window.setTimeout(() => {
      animation?.fadeOut(0.25);
      if (this.actionRevision === revision) this.activeAction = 'idle';
    }, durationMs);
  }

  private applyMicroExpressions(): void {
    if (!this.model || !this.skin || this.reducedMotion || this.activeAction !== 'idle') return;
    const blink = (phase: number): number => {
      const period = 4.7;
      const within = ((this.elapsed + phase) % period) / period;
      const window = 0.12 / period;
      return within < window ? Math.sin(Math.PI * within / window) : 0;
    };
    this.model.traverse((object) => {
      if (!(object instanceof THREE.Mesh) || !object.morphTargetDictionary || !object.morphTargetInfluences) return;
      for (const [name, phase] of [['blink_L', 0], ['blink_R', 0.19]] as const) {
        const index = object.morphTargetDictionary[name];
        if (index !== undefined) object.morphTargetInfluences[index] = Math.max(this.skin?.morphs[name] ?? 0, blink(phase));
      }
      for (const [name, value] of [['nose_twitch', Math.max(0, Math.sin(this.elapsed * 3.1)) * 0.08], ['whisker_twitch', Math.max(0, Math.sin(this.elapsed * 2.2 + 0.7)) * 0.12]] as const) {
        const index = object.morphTargetDictionary[name];
        if (index !== undefined) object.morphTargetInfluences[index] = value;
      }
    });
    for (const side of ['L', 'R']) {
      const helper = this.model.getObjectByName(`Offset_Ear_${side}`);
      if (!helper) continue;
      if (!helper.userData.baseRotation) helper.userData.baseRotation = helper.rotation.clone();
      const base = helper.userData.baseRotation as THREE.Euler;
      const phase = side === 'L' ? 0 : 1.4;
      helper.rotation.z = base.z + Math.sin(this.elapsed * 1.7 + phase) * 0.018;
    }
  }

  private selectLOD(): void {
    if (!this.lodObjects.length) return;
    const wanted = window.innerWidth <= 420 ? 2 : window.innerWidth <= 768 ? 1 : 0;
    const candidates = this.lodObjects
      .map((object) => ({ object, level: Number(object.name.match(/LOD([0-2])$/i)?.[1] ?? 0) }))
      .sort((a, b) => Math.abs(a.level - wanted) - Math.abs(b.level - wanted));
    const selected = candidates[0]?.object;
    this.activeLod = selected?.name ?? '';
    for (const object of this.lodObjects) object.visible = object === selected;
  }

  private readonly resetPointer = (): void => { this.lookTarget.set(0, 0); };
  private readonly trackPointer = (event: PointerEvent): void => {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.lookTarget.set(((event.clientX - rect.left) / rect.width - 0.5) * 2, ((event.clientY - rect.top) / rect.height - 0.5) * 2);
  };

  private readonly resize = (): void => {
    this.selectLOD();
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    this.camera.aspect = rect.width / rect.height; this.camera.updateProjectionMatrix();
    if (this.renderer) this.renderer.setSize(rect.width, rect.height, false);
    else { this.canvas.width = Math.max(1, Math.floor(rect.width * window.devicePixelRatio)); this.canvas.height = Math.max(1, Math.floor(rect.height * window.devicePixelRatio)); }
  };
  private drawFallback(): void {
    const ctx = this.context2d;
    if (!ctx) return;
    const ratio = window.devicePixelRatio || 1;
    const width = this.canvas.width / ratio, height = this.canvas.height / ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    const cx = width * 0.57, ground = height * 0.81;
    ctx.fillStyle = '#d2c7b5'; ctx.beginPath(); ctx.ellipse(cx, ground, width * 0.16, height * 0.025, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = this.placeholderColor;
    ctx.beginPath(); ctx.ellipse(cx - width * 0.015, ground - height * 0.13, width * 0.13, height * 0.11, -0.08, 0, Math.PI * 2); ctx.fill();
    for (const offset of [-0.075, 0.06]) { ctx.beginPath(); ctx.ellipse(cx + width * offset, ground - height * 0.045, width * 0.018, height * 0.07, 0, 0, Math.PI * 2); ctx.fill(); }
    ctx.beginPath(); ctx.ellipse(cx + width * 0.07, ground - height * 0.27, width * 0.075, height * 0.085, 0, 0, Math.PI * 2); ctx.fill();
    for (const offset of [-0.032, 0.04]) { ctx.beginPath(); ctx.ellipse(cx + width * (0.07 + offset), ground - height * 0.36, width * 0.025, height * 0.06, offset * 4, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#f1e3ce'; ctx.beginPath(); ctx.ellipse(cx + width * 0.105, ground - height * 0.25, width * 0.04, height * 0.03, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#342a27'; ctx.beginPath(); ctx.arc(cx + width * 0.13, ground - height * 0.28, Math.max(2, width * 0.006), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#33241e'; ctx.beginPath(); ctx.arc(cx + width * 0.11, ground - height * 0.32, Math.max(1.5, width * 0.004), 0, Math.PI * 2); ctx.fill();
  }

  private animate = (): void => {
    this.frame = requestAnimationFrame(this.animate);
    const delta = Math.min(this.clock.getDelta(), 0.05); this.elapsed += delta;
    this.mixer?.update(delta);
    const scaleBlend = 1 - Math.exp(-delta * 7.5);
    this.root.scale.lerp(new THREE.Vector3(this.targetScale, this.targetScale, this.targetScale), scaleBlend);
    this.advanceModelFade();
    this.applySkinMorphs(delta);
    this.applyBoneOffsets(delta);
    this.applyMicroExpressions();
    if (!this.reducedMotion && this.placeholderBody) {
      this.placeholderBody.scale.y = 0.76 * (1 + Math.sin(this.elapsed * 2.2) * 0.016);
      this.root.rotation.y = this.userYaw + Math.sin(this.elapsed * 0.32) * 0.035;
      for (const [index, eye] of this.placeholderEyes.entries()) {
        const base = eye.userData.basePosition as THREE.Vector3;
        const blinkPhase = (this.elapsed + index * 0.37) % 4.8;
        const blinkScale = blinkPhase < 0.13 ? Math.max(0.08, Math.abs(blinkPhase - 0.065) / 0.065) : 1;
        eye.position.x = base.x + this.lookTarget.x * 0.018;
        eye.position.y = base.y - this.lookTarget.y * 0.014;
        eye.scale.y = blinkScale;
      }
      for (const [index, ear] of this.placeholderEars.entries()) ear.rotation.x = Math.sin(this.elapsed * 1.25 + index * 1.7) * 0.025;
      if (this.activeAction === 'play') this.root.position.y = Math.abs(Math.sin(this.elapsed * 5)) * 0.14;
      else this.root.position.y = 0;
    }
    if (this.renderer) this.renderer.render(this.scene, this.camera);
    else this.drawFallback();
  };

  dispose(): void { cancelAnimationFrame(this.frame); window.removeEventListener('resize', this.resize); this.canvas.removeEventListener('pointermove', this.trackPointer); this.canvas.removeEventListener('pointerleave', this.resetPointer); this.renderer?.dispose(); }
}
