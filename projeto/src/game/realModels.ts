import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { REAL_MODELS_B64 } from './modelsRealData';

/**
 * Modelos 3D REAIS baixados da internet (CC0 Kenney), embutidos offline:
 * personagens Mini Characters animados, carros do Car Kit, natureza e lancha.
 * Carrega uma vez, clona barato (geometria/material compartilhados).
 */

interface LoadedModel {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
}

const cache = new Map<string, Promise<LoadedModel | null>>();
const loader = new GLTFLoader();

export function loadRealModel(name: string): Promise<LoadedModel | null> {
  let p = cache.get(name);
  if (!p) {
    p = new Promise((resolve) => {
      const b64 = REAL_MODELS_B64[name];
      if (!b64) { resolve(null); return; }
      try {
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        loader.parse(bytes.buffer as ArrayBuffer, '', (gltf) => {
          resolve({ scene: gltf.scene as THREE.Group, animations: gltf.animations });
        }, () => resolve(null));
      } catch {
        resolve(null);
      }
    });
    cache.set(name, p);
  }
  return p;
}

/** Clone de modelo estático (carro/árvore/lancha): compartilha geometria. */
export async function cloneRealModel(name: string): Promise<THREE.Group | null> {
  const loaded = await loadRealModel(name);
  if (!loaded) return null;
  return loaded.scene.clone(true) as THREE.Group;
}

// ---- Personagens animados (Kenney Mini) ----

export interface RigAnimator {
  mixer: THREE.AnimationMixer | null;
  actions: Map<string, THREE.AnimationAction>;
  current: string;
  wanted: string;
  speed: number;
  group: THREE.Group;
}

const animatedRigs = new Set<RigAnimator>();

/** ação do jogo -> clipe do pack Kenney Mini */
const CLIP_FOR_ACTION: Record<string, string> = {
  idle: 'idle',
  andar: 'walk',
  correr: 'sprint',
  agachar: 'crouch',
  mirar: 'holding-right-shoot',
  atirar: 'holding-right-shoot',
  roubar: 'interact-right',
  sair_veiculo: 'drive',
  pular: 'jump',
  salvar_pessoa: 'crouch',
  apagar_fogo: 'holding-both',
  carregar_maca: 'holding-both',
  martelar: 'attack-melee-right',
  mexer_motor: 'interact-right',
  entregar_caixa: 'holding-both',
  varrer: 'interact-right',
  ensinar: 'emote-yes',
  trabalhar: 'interact-right',
  abordar: 'holding-right-shoot',
  caido: 'die',
  levantando: 'pick-up',
  nadar: 'fall',
  sentado: 'idle', // sit do pack deita o boneco; idle sentado no banco lê melhor
  celular: 'idle',
  dirigir: 'drive',
};

export function createRigAnimator(group: THREE.Group): RigAnimator {
  const anim: RigAnimator = {
    mixer: null,
    actions: new Map(),
    current: '',
    wanted: 'idle',
    speed: 1,
    group,
  };
  animatedRigs.add(anim);
  return anim;
}

export function setRigAction(anim: RigAnimator | undefined, action: string, speed = 1): void {
  if (!anim) return;
  anim.wanted = CLIP_FOR_ACTION[action] ?? 'idle';
  anim.speed = speed;
}

export function disposeRigAnimator(anim: RigAnimator | undefined): void {
  if (anim) animatedRigs.delete(anim);
}

/**
 * Atualiza mixers só de quem está perto/visível (otimização G9):
 * longe congela na pose, sem gastar CPU de esqueleto.
 */
const _worldPos = new THREE.Vector3();
export function updateAnimatedRigs(dt: number, focusX: number, focusZ: number): void {
  for (const anim of animatedRigs) {
    if (!anim.mixer) continue;
    if (!anim.group.visible) continue;
    anim.group.getWorldPosition(_worldPos);
    const dx = _worldPos.x - focusX;
    const dz = _worldPos.z - focusZ;
    if (dx * dx + dz * dz > 160 * 160) continue;
    if (anim.current !== anim.wanted) {
      const next = anim.actions.get(anim.wanted) ?? anim.actions.get('idle');
      const prev = anim.actions.get(anim.current);
      if (next) {
        next.reset();
        next.setLoop(THREE.LoopRepeat, Infinity);
        next.fadeIn(0.18);
        next.play();
        if (prev && prev !== next) prev.fadeOut(0.18);
        anim.current = anim.wanted;
      }
    }
    const cur = anim.actions.get(anim.current);
    if (cur) cur.timeScale = anim.speed;
    anim.mixer.update(dt);
  }
}

/**
 * Monta o personagem real dentro do rig: modelo skinned clonado,
 * mixer com os clipes do pack, sombra ligada, escala pra altura do jogo.
 * Retorna os ossos úteis (mão direita/cabeça/torso) pra arma/uniforme.
 */
export async function attachRealCharacter(
  variant: string,
  holder: THREE.Group,
  anim: RigAnimator,
  opts: { tint?: string; targetHeight?: number; tintStrength?: number } = {}
): Promise<{ rightArm: THREE.Object3D | null; head: THREE.Object3D | null; torso: THREE.Object3D | null }> {
  const loaded = await loadRealModel(variant);
  if (!loaded) return { rightArm: null, head: null, torso: null };
  const model = skeletonClone(loaded.scene) as THREE.Group;
  // Altura natural do Kenney Mini ~1,0; escala pra ~1,75 m do jogo
  const box = new THREE.Box3().setFromObject(model);
  const h = Math.max(0.1, box.max.y - box.min.y);
  const scale = (opts.targetHeight ?? 1.72) / h;
  model.scale.setScalar(scale);
  model.position.y = -box.min.y * scale;
  // Kenney Mini olha pra +Z igual ao jogo (yaw 0 = +Z): sem girar.
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.frustumCulled = false; // skinned: bounding sphere erra ao animar
      if (opts.tint && mesh.material instanceof THREE.MeshStandardMaterial) {
        const m = mesh.material.clone();
        // tint suave: mistura com branco pra não escurecer pele/olhos demais
        m.color.set(opts.tint).lerp(new THREE.Color('#ffffff'), opts.tintStrength ?? 0.62);
        mesh.material = m;
      }
    }
  });
  holder.add(model);
  const mixer = new THREE.AnimationMixer(model);
  anim.mixer = mixer;
  for (const clip of loaded.animations) {
    anim.actions.set(clip.name, mixer.clipAction(clip));
  }
  anim.current = '';
  const find = (name: string) => model.getObjectByName(name) ?? null;
  return { rightArm: find('arm-right'), head: find('head'), torso: find('torso') };
}
