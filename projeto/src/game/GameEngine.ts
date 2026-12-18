import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { AVIAO_JEREMY_GLB_B64, HELI_JEREMY_GLB_B64 } from './modelsData';
import { audioEngine } from './audioEngine';
import {
  cloneRealModel,
  disposeRigAnimator,
  setRigAction,
  updateAnimatedRigs,
} from './realModels';
import { makeWaterMaterial, WaterMaterial } from './water';
import {
  lodDistancesForTier,
  lodLevelForDistance,
  makeBeachBillboard,
  makeBeachLow,
  makeBuildingBillboard,
  makeBuildingLow,
  makeCentroPropsLow,
  makeFavelaBillboard,
  makeFavelaLow,
  makeLodEmpty,
  makeMiranteLow,
  makeNpcBillboard,
  makeNpcLow,
  makeRegionPadLow,
  makeRunwayLow,
  makeSertaoBillboard,
  makeSertaoLow,
  makeSignLow,
  makeStreetPropsLow,
  makeVehicleBillboard,
  makeVehicleLow,
  vegImpostorGeometry,
  vegImpostorMaterial,
} from './lod';
import {
  BEACH_PROPS,
  STREET_PROPS,
  bulletBlocked,
  collidersNear,
  fallDamage,
  isSwimmingDepth,
  resolveCircleColliders,
  SERTAO_ROCKS,
  SERTAO_TAIPA,
  terrainSlope,
  vegetationSpots,
  waterAt,
} from './physics';
import {
  createCalcadaoTexture,
  createConcreteTexture,
  createCrosswalkTexture,
  createFacadeTexture,
  createFavelaWallTexture,
  createGraffitiTexture,
  createManholeTexture,
  createRoadArrowTexture,
  createRoadTexture,
  smoothAsphaltMaterial,
  createRoofTexture,
  createSandTexture,
  createGroundTexture,
  createTactileTexture,
  scaleBoxUv,
  scaleBoxUvRotated,
  createBuildingGroup,
  createContactShadowDisc,
  createSignTexture,
  createCharacterMesh,
  createMiranteLandmark,
  createNpcMesh,
  createPalmTreeGroup,
  createSidewalkTexture,
  createVehicleMesh,
  createWeaponDisplay,
  mergeStaticGroup,
  mergeVertexColorGroup,
  poseWeaponGrip,
  poseMotoRider,
  posePedalar,
  auditWeaponGrip,
  setRigWeapon,
  setFacadeNight,
  CharacterRig,
  ShopDoor,
} from './proceduralModels';
import {
  CharacterActionState,
  CharacterCustomization,
  CutsceneState,
  GameScreenState,
  HUDStateSnapshot,
  InteriorContext,
  JobHudState,
  JobId,
  MinimapBlip,
  MissionDef,
  NPCEntityState,
  PlayerProfile,
  ShopItem,
  VehicleKind,
  VehicleState,
  WorldLocation,
} from './types';
import {
  DEFAULT_PROFILE,
  FAVELA,
  FAVELA_HOUSES,
  MINI_FAVELAS,
  MINI_FAVELA_HOUSES,
  MORRO_BOTTOM,
  MORRO_SOLID,
  favelaStairY,
  HIGHWAYS,
  REGIONS,
  RIVER,
  MISSIONS,
  SHOP_CATALOG,
  NPC_VOICE_BANK,
  PARKED_VEHICLES,
  PARKING_PADS,
  ROAD_COORDS,
  VERSION_MARK,
  WORLD_HALF_EXTENT,
  WORLD_LOCATIONS,
} from './worldData';
import {
  BAIRROS_CEARA,
  MISSOES_HISTORIA,
  POLICIAIS_NOVOS,
  PROTAGONISTA,
  aplicarEscolha,
  bairroAt,
  bikePedalCadence,
  bikeStepSpeed,
  proximaMissaoHistoria,
} from './historia';
import {
  JobDef,
  applyJobCompletion,
  getJobDef,
  jobLevelFromXp,
  jobPayForLevel,
  pickFireSpot,
  pickJobSpot,
} from './jobs';
import {
  applyDamageToPlayer,
  damagePlayerProfile,
  settleDeath,
  prisonSentence,
  payBail,
  confiscateIllegalWeapons,
  canSurrenderToPolice,
  crimeStars,
  applyShopPurchase,
  ACUDE_SERTAO,
  biomeAt,
  clampToWorldBounds,
  highwayDistance,
  isOnHighway,
  isSidewalkAt,
  vehicleGroundHeightAt,
  favelaAt,
  regionAt,
  sertaoDryness,
  computeCharacterPose,
  computeNpcRoutine,
  distance2D,
  doorwayFor,
  isEnterableLocation,
  isInsideLocation,
  findNearestLocation,
  generateDynamicMission,
  groundHeightAt,
  terrainVertexHeightAt,
  TERRAIN_SEG,
  planChunkStreaming,
  performRobbery,
  canStepTo,
  resolveBuildingCollisions,
  shouldPoliceExitVehicle,
  housePrice,
  nearestRoadStop,
  trafficLaneOffset,
  trafficLightAt,
  trafficPoint,
  trafficTurnGeometry,
  turnBezierPoint,
  tickWantedDecay,
  weaponDef,
  weaponIdOfItem,
  isLongWeapon,
  WEAPONS,
} from './worldLogic';

const STORAGE_KEY = 'sao_andreas_brasil_profile_v1';

/**
 * Grade de cor VIVO estilo GTA V (pedido do Gilberto 17/12 17:50:
 * "gráficos vivos, mais vivos, não muito saturado nem muito preto
 * e branco"). A v1.9 retinha só 34,5% da cor (mix 0,345) — apagado.
 * Agora: vibrance seletivo (cor fraca ganha mais que cor já forte,
 * pra não estourar), contraste leve e brilho quente de sol. Um grade
 * só no fragmento de todo material, custo ~zero no Moto G9, vale em
 * todos os níveis de qualidade. HUD (DOM) não passa por aqui.
 */
let colorGradeInstalled = false;
function installVividColorGrade(): void {
  if (colorGradeInstalled) return;
  colorGradeInstalled = true;
  const chunk = THREE.ShaderChunk as unknown as Record<string, string>;
  const original = chunk['colorspace_fragment'];
  chunk['colorspace_fragment'] = /* glsl */ `
    {
      float tbLuma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      float tbMax = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
      float tbMin = min(gl_FragColor.r, min(gl_FragColor.g, gl_FragColor.b));
      float tbSat = tbMax - tbMin;
      // Vibrance: empurra a cor apagada, segura a que já é forte
      float tbBoost = 1.0 + 0.2 * (1.0 - clamp(tbSat * 2.4, 0.0, 1.0));
      gl_FragColor.rgb = mix(vec3(tbLuma), gl_FragColor.rgb, tbBoost);
      // Contraste leve + sombra levemente azulada / luz quente (clima GTA V)
      gl_FragColor.rgb = (gl_FragColor.rgb - 0.5) * 1.04 + 0.5;
      gl_FragColor.rgb *= vec3(1.03, 1.0, 0.98);
      gl_FragColor.rgb += vec3(0.0, 0.004, 0.012) * (1.0 - clamp(tbLuma, 0.0, 1.0));
    }
    ${original}
  `;
}
installVividColorGrade();

// Pre-allocated scratch math objects (Zero-GC render loop)
const _camDesired = new THREE.Vector3();
const _camLook = new THREE.Vector3();
const _forward = new THREE.Vector3();

interface VehicleRenderNode {
  state: VehicleState;
  group: THREE.Group;
  wheels: THREE.Object3D[];
  mainRotor?: THREE.Object3D;
  tailRotor?: THREE.Object3D;
  propeller?: THREE.Object3D;
  sirenLeft?: THREE.Mesh;
  sirenRight?: THREE.Mesh;
  /** Batida realista: amassado visível + fumaça/fogo por nível de dano. */
  damageGroup?: THREE.Group;
  damageSmoke?: THREE.Points;
  damageLevel?: number;
  flatTire?: boolean;
  pedals?: THREE.Object3D;
  doorPivot?: THREE.Group;
  doorOpenTimer?: number;
  spinVel?: number;
  exploded?: boolean;
  /** LOD v3.2: meio low-poly + longe imagem 2D (perto = group). */
  lodLow?: THREE.Group;
  lodFar?: THREE.Sprite;
  lodLevel?: number;
  /** Velocidade horizontal do helicóptero (frente + lateral). */
  velX?: number;
  velZ?: number;
}

interface NpcRenderNode {
  state: NPCEntityState;
  rig: CharacterRig;
  /** LOD v3.2: meio pessoa low-poly + longe imagem 2D (perto = rig). */
  lodLow?: THREE.Group;
  lodFar?: THREE.Sprite;
  lodLevel?: number;
  wanderTimer: number;
  /** NPC controlado pelo sistema de trabalhos (paciente, passageiro, ajudante...). */
  jobTag?: string;
  jobTimer?: number;
  scale?: number;
  mode?: string; // passeando|conversando|sentado|celular|praia|motorista
  homeX?: number;
  homeZ?: number;
  pushX?: number;
  pushZ?: number;
  /** Gangue armada: grupo, posto, patrulha e combate. */
  gangGroup?: string;
  favelaHome?: string;
  talkCd?: number;
  gangPostX?: number;
  gangPostZ?: number;
  gangPatrol?: [number, number][];
  gangPatrolIdx?: number;
  gangShootCd?: number;
  gangBurst?: number;
  gangReposition?: number;
  gangStrafe?: number;
  gangDeadTimer?: number;
  gangWarnCd?: number;
  gangFlash?: number;
  visitorPhase?: number;
  visitorTimer?: number;
  visitorKind?: 'liberado' | 'volta' | 'forca';
  policeShootCd?: number;
  hitFlash?: number;
  deadTimer?: number;
  homeHp?: number;
  arrestControlled?: boolean;
  /** Rotina viva (v3.0): índice do ponto, espera e porta que abre pra ele. */
  routineIdx?: number;
  routineWait?: number;
  routineDoorId?: string;
  /** Rota da rotina: [x, z, esperaSeg, portaId?, açãoNaEspera?] */
  routine?: [number, number, number, string?, string?][];
  routineStuck?: number;
  routineLastX?: number;
  routineLastZ?: number;
}

interface ActiveJobState {
  def: JobDef;
  stage: string;
  stageLabel: string;
  targetName: string;
  targetX: number;
  targetZ: number;
  seed: number;
  transport: boolean;
  patientAboard: boolean;
  pushingMaca: boolean;
  progress: number | null;
  progressLabel: string | null;
  actionLabel: string | null;
  nextCallTimer: number;
}

interface FireState {
  group: THREE.Group;
  flames: THREE.Mesh[];
  smoke: THREE.Points;
  smokeData: Float32Array;
  light: THREE.PointLight;
  x: number;
  z: number;
  name: string;
  hp: number;
  out: boolean;
  smokeTimer: number;
}

type VegAssets = {
  treeGeo: THREE.BufferGeometry; treeMat: THREE.Material;
  palmGeo: THREE.BufferGeometry; palmMat: THREE.Material;
  rockGeo: THREE.BufferGeometry; rockMat: THREE.Material;
};

export class GameEngine {
  // Materiais/geometrias compartilhados entre chunks (otimização)
  private static terrainMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
  private static chunkRoadMat = new THREE.MeshStandardMaterial({ color: '#333a45', roughness: 0.85 });
  private static roadMarkMat = new THREE.MeshStandardMaterial({
    color: '#b98f3a', roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -3,
  });
  private static chunkLineMat = new THREE.MeshBasicMaterial({ color: '#c2a95c' });
  private static chunkRailMat = new THREE.MeshStandardMaterial({ color: '#e2e8f0', roughness: 0.5 });
  private static trunkGeo = new THREE.CylinderGeometry(0.22, 0.32, 2.6, 6);
  private static trunkMat = new THREE.MeshStandardMaterial({ color: '#6b4423', roughness: 0.9 });
  private static canopyGeo = new THREE.SphereGeometry(1.9, 8, 6);
  private static canopyMat = new THREE.MeshStandardMaterial({ color: '#2e9e44', roughness: 0.9 });
  // Mandacaru instanciado: coluna alta com dois braços (caatinga)
  private static cactusGeo = (() => {
    const parts: THREE.BufferGeometry[] = [];
    const tronco = new THREE.CylinderGeometry(0.2, 0.27, 2.7, 7);
    tronco.translate(0, 1.35, 0);
    parts.push(tronco);
    for (const side of [-1, 1]) {
      const cotovelo = new THREE.CylinderGeometry(0.12, 0.12, 0.55, 6);
      cotovelo.rotateZ(Math.PI / 2);
      cotovelo.translate(side * 0.3, 1.25, 0);
      parts.push(cotovelo);
      const braco = new THREE.CylinderGeometry(0.13, 0.15, 1.05, 6);
      braco.translate(side * 0.55, 1.72, 0);
      parts.push(braco);
    }
    return mergeGeometries(parts, false) ?? new THREE.CylinderGeometry(0.32, 0.38, 2.4, 7);
  })();
  private static cactusMat = new THREE.MeshStandardMaterial({ color: '#3f6d31', roughness: 1 });
  private static palmTrunkGeo = new THREE.CylinderGeometry(0.16, 0.24, 4.2, 6);
  private static palmTrunkMat = new THREE.MeshStandardMaterial({ color: '#8a6a42', roughness: 0.9 });
  private static palmTopGeo = new THREE.ConeGeometry(2.1, 1.1, 7);
  private static palmTopMat = new THREE.MeshStandardMaterial({ color: '#22b455', roughness: 0.9 });
  private static rockGeo = new THREE.DodecahedronGeometry(0.9);
  private static rockMat = new THREE.MeshStandardMaterial({ color: '#8d8577', roughness: 0.95 });
  private static vegAssets: VegAssets | null = null;
  private riverMatShared: WaterMaterial | null = null;

  private riverWaterMat(): WaterMaterial {
    if (!this.riverMatShared) {
      this.riverMatShared = makeWaterMaterial('#0d6e7e', '#35b8a6');
      this.waterMats.push(this.riverMatShared);
    }
    return this.riverMatShared;
  }

  /** Carrega árvore/palmeira/pedra reais (Kenney Nature) pra instancing. */
  private loadRealVegetation(): void {
    if (GameEngine.vegAssets) return;
    const grab = async (name: string) => {
      const model = await cloneRealModel(name);
      if (!model) return null;
      let found: THREE.Mesh | null = null;
      model.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !found) found = m;
      });
      if (!found) return null;
      const mesh = found as THREE.Mesh;
      // Modelo tem 2 primitivas (tronco/folha): junta com cor por vértice
      // pra caber num InstancedMesh só.
      if (Array.isArray(mesh.material)) {
        const groups = mesh.geometry.groups;
        const geos: THREE.BufferGeometry[] = [];
        const index = mesh.geometry.index;
        if (!index) return mesh;
        for (const g of groups) {
          const sub = new THREE.BufferGeometry();
          const idx = index.array.slice(g.start, g.start + g.count);
          sub.setIndex(new THREE.BufferAttribute(idx as Uint16Array, 1));
          for (const attr of ['position', 'normal', 'uv']) {
            const a = mesh.geometry.attributes[attr];
            if (a) sub.setAttribute(attr, a.clone());
          }
          const mat = (mesh.material as THREE.MeshStandardMaterial[])[g.materialIndex ?? 0];
          const color = mat?.color ?? new THREE.Color('#2f7d32');
          const count = mesh.geometry.attributes.position.count;
          const colors = new Float32Array(count * 3);
          for (let i = 0; i < count; i++) {
            colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b;
          }
          sub.setAttribute('color', new THREE.BufferAttribute(colors, 3));
          geos.push(sub);
        }
        const merged = mergeGeometries(geos, false);
        if (merged) {
          return new THREE.Mesh(
            merged,
            new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })
          );
        }
      }
      return mesh;
    };
    void (async () => {
      const [tree, palm, rock] = await Promise.all([
        grab('tree-oak'), grab('tree-palm'), grab('rock-large'),
      ]);
      if (!tree || !palm || !rock) return;
      GameEngine.vegAssets = {
        treeGeo: tree.geometry, treeMat: tree.material as THREE.Material,
        palmGeo: palm.geometry, palmMat: palm.material as THREE.Material,
        rockGeo: rock.geometry, rockMat: rock.material as THREE.Material,
      };
      // Remonta os pedaços com vegetação real
      for (const [, entry] of this.chunks) this.scene.remove(entry.group);
      this.chunks.clear();
      this.updateWorldStreaming(true);
    })();
  }

  private container: HTMLElement;
  private onHudUpdate: (snapshot: HUDStateSnapshot) => void;
  private onOpenShop: (loc: WorldLocation) => void;
  private onOpenJobs?: () => void;

  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private isSoftwareGl = false;
  private frameId = 0;
  private disposed = false;

  private screen: GameScreenState = 'title';
  private modalPaused = false;
  private profile: PlayerProfile;
  private robCooldowns: Record<string, number> = {};
  private elapsedSim = 0;
  private lastTime = performance.now();
  private hudEmitAccum = 0;
  // Otimização: qualidade manual (salva) + adaptativa no Normal
  private qualityMode: 'leve' | 'normal' | 'bonito' = 'normal';
  private qualityTier = 1; // 0 leve · 1 normal · 2 bonito (efetivo agora)
  private fpsAvg = 60;
  private dprScale = 1; // DPR adaptativo: cai resolução antes de travar
  private debugFreezeTraffic = false;
  private fpsSampleTime = 0;
  private fpsSampleFrames = 0;
  private qualityCooldown = 0;
  private shadowTimer = 0;

  // Player Physics
  private playerX = PROTAGONISTA.spawnX;
  private playerY = 0;
  private playerZ = PROTAGONISTA.spawnZ;
  private playerVy = 0;
  // Cauã nasce a pé na frente de casa (Lagoa do Mato), olhando pra escola
  private playerYaw = Math.atan2(24 - PROTAGONISTA.spawnX, -40 - PROTAGONISTA.spawnZ);
  private playerGrounded = true;
  private walkDistance = 0;
  private stepSoundAccum = 0;
  private playerRig!: CharacterRig;
  private attackCooldown = 0;
  private punchAnimTimer = 0;
  private robAnimTimer = 0;
  private isCrouching = false;
  private isAiming = false;
  private isSprintingToggle = false;
  private playerActionState: CharacterActionState = 'idle';
  private playerJumpElapsed = 0;
  private playerExitAnim: {
    timer: number;
    duration: number;
    startX: number;
    startZ: number;
    endX: number;
    endZ: number;
  } | null = null;
  private virtualMoveX = 0;
  private virtualMoveZ = 0;
  private virtualThrottle = 0; // Acelerar/Ré: canal próprio, não mata o joystick
  private virtualAscend = 0; // Botões Subir/Descer do avião/helicóptero
  private lastSkidAt = -10;

  // Camera Rig: visão fixa atrás do personagem/veículo, movida pelo jogador
  // (arrastar dedo/mouse, analógico direito) e voltando suave pra trás ao andar.
  private camYaw = Math.atan2(24 - PROTAGONISTA.spawnX, -40 - PROTAGONISTA.spawnZ) + Math.PI; // atrás do Cauã
  private camPitch = 0.28;
  private camPosCurrent = new THREE.Vector3(0, 12, 26);
  private camLookCurrent = new THREE.Vector3(0, 2, -10);
  private trauma = 0;
  private camDrag: {
    pointerId: number;
    startX: number;
    startY: number;
    lastX: number;
    lastY: number;
    moved: number;
    startedAt: number;
    button: number;
  } | null = null;
  private lastCamDragAt = -10;
  private lastTapAt = 0;
  private camCentering = false;
  private gamepadMoveX = 0;
  private gamepadMoveZ = 0;
  private gamepadPrevButtons: boolean[] = [];

  // World Entities
  private vehicles: VehicleRenderNode[] = [];
  private currentVehicle: VehicleRenderNode | null = null;
  private npcs: NpcRenderNode[] = [];
  private bullets: { mesh: THREE.Mesh; vx: number; vy: number; vz: number; life: number; dmg: number }[] = [];
  // Gangues armadas: aggro por grupo, traçantes e drops de dinheiro/munição
  private gangAggro: Record<string, number> = {};
  private samuDispatch: { phase: 'vindo' | 'atendendo' | 'voltando'; timer: number } | null = null;
  private gangPoliceCd = 0;
  private gangAimTimer = 0;
  private tracers: { mesh: THREE.Mesh; life: number }[] = [];
  private drops: { group: THREE.Group; x: number; y: number; z: number; cash: number; ammo: number; phase: number; weapon?: string }[] = [];

  // Missions & GPS
  private activeMission: MissionDef | null = null;
  private activeMissionStepIndex = 0;
  private dynamicMissionSeed = 0;
  private gpsTarget: { name: string; x: number; z: number } | null = null;
  private missionBeacon!: THREE.Group;
  private gpsBeacon!: THREE.Group;
  private jobBeacon!: THREE.Group;

  // Sistema de Trabalhos do Brasil (médico, bombeiro, profissões)
  private activeJob: ActiveJobState | null = null;
  private jobCallCount = 0;
  private jobActionRun: {
    timer: number;
    duration: number;
    action: CharacterActionState;
    label: string;
    onComplete: () => void;
  } | null = null;
  private currentJobAction: (() => void) | null = null;
  private sprayingWater = false;
  private fire: FireState | null = null;
  private patientNode: NpcRenderNode | null = null;
  private passengerNode: NpcRenderNode | null = null;
  private helperNode: NpcRenderNode | null = null;
  private suspectNode: NpcRenderNode | null = null;
  private customerNode: NpcRenderNode | null = null;
  private macaGroup: THREE.Group | null = null;
  private waterPoints: THREE.Points | null = null;
  private helperWaterPoints: THREE.Points | null = null;
  private fireHurtToastAt = -10;
  private hospitalHealToastShown = false;

  // Lojas entrávveis: porta automática de vidro + interior no próprio prédio
  private interiorLocation: WorldLocation | null = null;
  private shopDoors: { loc: WorldLocation; door: ShopDoor; open: number }[] = [];
  // Mapa grande em pedaços: só perto do jogador fica montado
  private chunks = new Map<string, { group: THREE.Group; level: number }>();
  private buildingGroups = new Map<string, THREE.Group>();
  // LOD COMPLETO 3 níveis (v3.2): perto completo, meio low-poly,
  // longe imagem 2D/caixa simples. scale = tamanho do lugar (shopping
  // e sertão trocam mais longe que casinha); category pra auditoria.
  private lodEntries: {
    id: string; x: number; z: number;
    near: THREE.Object3D; mid: THREE.Object3D; far: THREE.Object3D;
    level: number; scale: number; category: string;
  }[] = [];
  private sunLight: THREE.DirectionalLight | null = null;
  private streamTimer = 0;
  private currentRegion = 'Lagoa do Mato';
  private pedalPhase = 0; // ângulo do pedivela da bicicleta
  private introShown = false; // intro da história 1x por sessão
  private openDoorIds = new Set<string>();

  // Cinematic Cutscenes
  private cutscene: {
    title: string;
    speaker: string;
    dialogue: string;
    timer: number;
    duration: number;
    camStart: THREE.Vector3;
    camEnd: THREE.Vector3;
    lookTarget: THREE.Vector3;
  } | null = null;
  private policeShoutCooldown = 0;
  private proximityVoiceCd = 6;

  // Feedback
  private voiceSubtitle: { speaker: string; text: string } | null = null;
  private voiceTimer = 0;
  private toastMessage: string | null = null;
  private toastTimer = 0;
  private gameOverReason = '';

  // v2.6 — dano, morte, prisão e ser preso
  private damageFlash = 0;
  private damageAngle: number | null = null;
  private lastDamageCause = 'Você se machucou';
  private deathPhase: 'none' | 'falling' | 'dead' | 'hospital' = 'none';
  private deathTimer = 0;
  private deathCause = '';
  private deathCashLost = 0;
  private hospitalBill = 0;
  private hospitalBillPaid = 0;
  private arrest: {
    phase: 'hands' | 'approach' | 'cuff' | 'escort_car' | 'enter_car' | 'drive' |
      'enter_station' | 'cell' | 'release_gate' | 'release_walk';
    timer: number;
    officer: NpcRenderNode;
    vehicle: VehicleRenderNode;
    stars: number;
    path: { x: number; z: number }[];
    pathIdx: number;
    label: string;
  } | null = null;
  private prisonMessage: string | null = null;
  private prisonSaveAccum = 0;
  private prisonGate: THREE.Group | null = null;
  private prisonGateOpen = 0;
  private handcuffs: THREE.Group | null = null;
  private hitFx: { points: THREE.Points; vel: Float32Array; life: number } | null = null;
  private surrenderHold = 0;
  private policeOrderCooldown = 0;
  private lastPlayerSpeed = 0;
  private explosionCooldown = 0;

  // Input
  private keys = new Set<string>();
  // Física em tudo / água / dia-noite / casas / armas
  private swimming = false;
  private breath = 100;
  private wasInWater = false;
  private splash: { points: THREE.Points; vel: Float32Array; life: number } | null = null;
  private waterMats: WaterMaterial[] = [];
  private foamMeshes: { mesh: THREE.Mesh; baseX: number; phase: number }[] = [];
  private skyDome: THREE.Mesh | null = null;
  private skyDomeMat: THREE.ShaderMaterial | null = null;
  private hemiLight: THREE.HemisphereLight | null = null;
  // Gráfico estilo GTA (arte original): nuvens, brilho do sol, névoa
  // quente no horizonte e luz de poste — 3 desenhos no total.
  private cloudGroup: THREE.Group | null = null;
  private cloudMat: THREE.ShaderMaterial | null = null;
  private sunGlow: THREE.Sprite | null = null;
  private hazeRing: THREE.Mesh | null = null;
  private hazeMat: THREE.MeshBasicMaterial | null = null;
  private streetLampMat: THREE.MeshStandardMaterial | null = null;
  // Trânsito vivo (correção 17/12): carros com motorista visível,
  // semáforo em ciclo, pedestre atravessando, farol à noite.
  // Trânsito vivo PASSANDO na pista (correção 17/12): NPC motorista
  // andando na faixa certa, para só no vermelho/fila, curva sem cortar
  // calçada, spawn longe fora da vista e some longe. Teto de ativos
  // pro FPS do Moto G9 (8; qualidade Leve = 5).
  private trafficCars: {
    group: THREE.Group; wheels: THREE.Object3D[];
    axis: 'x' | 'z'; road: number; dir: 1 | -1; pos: number; half: number;
    speed: number; cruise: number; honkCd: number;
    beam: THREE.Mesh; lampMat: THREE.MeshStandardMaterial;
    turn: {
      t: number; arcLen: number; turnSpeed: number;
      p0: { x: number; z: number }; pc: { x: number; z: number };
      p1: { x: number; z: number };
      newAxis: 'x' | 'z'; newRoad: number; newDir: 1 | -1; endPos: number;
    } | null;
    pendingTurn: 'direita' | 'esquerda' | null;
    decidedFor: string; stuck: number; waitTurn: number;
    laneShift: number; overtake: 0 | 1 | 2;
    kind: VehicleKind; variant: string; len: number; active: boolean;
    riderHelmet: boolean; garupa: boolean;
    /** LOD v3.2 do trânsito: meio low-poly + longe imagem 2D. */
    lodLow?: THREE.Group; lodFar?: THREE.Sprite; lodLevel?: number;
  }[] = [];
  private trafficPeds: {
    group: THREE.Group; bodyGroup: THREE.Group; legL: THREE.Object3D; legR: THREE.Object3D;
    armL: THREE.Object3D; armR: THREE.Object3D; phase: number;
    t: number; speed: number; laneZ: number; dir: 1 | -1;
  }[] = [];
  private trafficLampMats: THREE.MeshStandardMaterial[][] = [];
  private trafficPhase = 0; // segundos no ciclo de 24s
  // Batida realista: partículas de faísca/poeira com teto + cooldown som
  private crashFx: { points: THREE.Points; vel: Float32Array; life: number } | null = null;
  private lastCrashSoundAt = -10;
  private lastCrashToastAt = -10;
  private clockMin = 9 * 60 + 30;
  private weather: 'sol' | 'chuva' | 'neblina' = 'sol';
  private weatherTimer = 150;
  private rain: THREE.Points | null = null;
  private houseSigns = new Map<string, THREE.Mesh>();
  private magAmmo = 12;
  private reloadTimer = 0;
  private crimeCooldown = 0;
  private runOverCooldown = 0;
  private underwater = false;
  private resizeObserver?: ResizeObserver;

  constructor(
    container: HTMLElement,
    onHudUpdate: (snapshot: HUDStateSnapshot) => void,
    onOpenShop: (loc: WorldLocation) => void,
    onOpenJobs?: () => void
  ) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;
    this.onOpenShop = onOpenShop;
    this.onOpenJobs = onOpenJobs;
    this.profile = this.loadProfile();

    this.initRendererAndScene();
    this.buildWorld();
    this.spawnPlayer();
    this.spawnVehicles();
    this.spawnNpcs();
    this.buildTraffic();
    this.attachActorLod(); // LOD meio/longe de veículo, trânsito e NPC
    this.bindEvents();

    // História v3.0: restaura missão/etapa/escolha do save; sem save
    // de história, começa na M1 'Aula ou baguncinha?' (save antigo abre
    // igual, só ganha a história — nada é apagado).
    {
      const saved = this.profile.story;
      const savedDef = saved
        ? MISSOES_HISTORIA.find((m) => m.id === saved.missionId)
        : undefined;
      if (saved && savedDef && !this.profile.completedMissions.includes(savedDef.id)) {
        this.activeMission = saved.choice
          ? aplicarEscolha(savedDef, saved.choice)
          : JSON.parse(JSON.stringify(savedDef)) as MissionDef;
        this.activeMissionStepIndex = Math.max(
          0, Math.min(saved.stepIndex, this.activeMission.steps.length - 1));
      } else {
        const next = proximaMissaoHistoria(this.profile.completedMissions);
        if (next) {
          this.activeMission = JSON.parse(JSON.stringify(next)) as MissionDef;
          this.activeMissionStepIndex = 0;
          this.profile.story = { missionId: next.id, stepIndex: 0, choice: null };
        } else {
          // História completa: segue pras missões antigas (nunca sem missão)
          this.activeMission =
            MISSIONS.find((m) => !this.profile.completedMissions.includes(m.id)) ??
            MISSIONS[0];
          this.activeMissionStepIndex = 0;
        }
      }
      const step0 = this.activeMission?.steps[this.activeMissionStepIndex];
      if (this.activeMission && step0) {
        this.gpsTarget = { name: this.activeMission.title, x: step0.targetX, z: step0.targetZ };
      }
    }

    // Nasce na casa comprada (dormir salva o spawn)
    const spawnHouse = WORLD_LOCATIONS.find((l) => l.id === this.profile.spawnHouseId);
    if (spawnHouse && (this.profile.ownedHouses ?? []).includes(spawnHouse.id)) {
      const d = doorwayFor(spawnHouse);
      this.playerX = d.doorX + d.outX * 3;
      this.playerZ = d.doorZ + d.outZ * 3;
      this.playerY = groundHeightAt(this.playerX, this.playerZ);
      this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
      this.camYaw = this.playerYaw + Math.PI;
      this.updateWorldStreaming(true);
    }
    if ((this.profile.prisonRemaining ?? 0) > 0) this.placePlayerInCell(false);
    this.magAmmo = weaponDef(this.profile.currentWeapon ?? 'pistola').magSize;
    this.emitHud();
    this.startLoop();
    this.installDebugHooks();
  }

  /** Ganchos SÓ de teste (?debug=1): teleporte/autostart de trabalho. */
  private installDebugHooks(): void {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('debug') !== '1') return;
      const jobParam = params.get('job');
      if (jobParam) this.startJob(jobParam as JobId);
      (window as unknown as Record<string, unknown>).__brasilDebug = {
        teleport: (x: number, z: number, yaw?: number) => {
          this.playerExitAnim = null;
          this.playerX = x;
          this.playerZ = z;
          this.playerY = groundHeightAt(x, z);
          if (yaw !== undefined) this.playerYaw = yaw;
          this.camYaw = this.playerYaw + Math.PI;
          this.camPitch = 0.28;
          this.camPosCurrent.set(
            x + Math.sin(this.camYaw) * 6.4,
            this.playerY + 3.8,
            z + Math.cos(this.camYaw) * 6.4
          );
          this.camLookCurrent.set(x, this.playerY + 1.7, z);
          this.playerRig.group.position.set(x, this.playerY, z);
          this.updateWorldStreaming(true);
          this.updateRegionBanner();
        },
        startJob: (id: JobId) => this.startJob(id),
        quitJob: () => this.quitJob(),
        jobAction: () => this.triggerJobAction(),
        finishAction: () => {
          if (this.jobActionRun) this.jobActionRun.timer = this.jobActionRun.duration;
        },
        setFireHp: (v: number) => {
          if (this.fire) this.fire.hp = v;
        },
        hurt: (v: number) => {
          this.hurtPlayer(v, 'Você morreu no teste de dano', this.playerX + 4, this.playerZ);
        },
        enterVehicle: () => this.toggleVehicle(),
        interact: () => this.triggerInteract(),
        chooseStory: (id: string) => this.chooseStory(id),
        selectMission: (id: string) => this.selectMission(id),
        start: () => this.startGame(),
        // Auditoria v3.0: história, bicicleta, rotina e polícia nova
        auditV30: () => ({
          mark: VERSION_MARK,
          protagonist: PROTAGONISTA.nome,
          bairro: bairroAt(this.playerX, this.playerZ)?.nome ?? null,
          mission: this.activeMission ? {
            id: this.activeMission.id, title: this.activeMission.title,
            stepIndex: this.activeMissionStepIndex,
            step: this.activeMission.steps[this.activeMissionStepIndex] ?? null,
            reward: this.activeMission.rewardCash,
            rewardRespect: this.activeMission.rewardRespect ?? null,
          } : null,
          story: this.profile.story ?? null,
          respect: this.profile.respect ?? 0,
          cash: Math.round(this.profile.cash),
          completed: [...this.profile.completedMissions],
          playerVisible: this.playerRig.group.visible,
          action: this.playerActionState,
          pedalPhase: Math.round(this.pedalPhase * 100) / 100,
          vehicle: this.currentVehicle ? {
            kind: this.currentVehicle.state.kind,
            speed: Math.round(this.currentVehicle.state.speed * 100) / 100,
            x: Math.round(this.currentVehicle.state.x * 10) / 10,
            z: Math.round(this.currentVehicle.state.z * 10) / 10,
          } : null,
          bikes: this.vehicles.filter((v) => v.state.kind === 'bicicleta')
            .map((v) => ({ id: v.state.id, x: Math.round(v.state.x), z: Math.round(v.state.z) })),
          rotina: this.npcs.filter((n) => n.mode === 'rotina').map((n) => ({
            name: n.state.name,
            x: Math.round(n.state.x * 10) / 10, z: Math.round(n.state.z * 10) / 10,
            idx: n.routineIdx ?? 0, wait: Math.round((n.routineWait ?? 0) * 10) / 10,
            door: n.routineDoorId ?? null, action: n.state.actionState,
            inside: WORLD_LOCATIONS.find((l) => isInsideLocation(l, n.state.x, n.state.z))?.id ?? null,
          })),
          policia: this.npcs.filter((n) => n.state.role === 'policial')
            .map((n) => n.state.name),
          drawCalls: this.renderer.info.render.calls,
        }),
        jump: () => this.triggerJump(),
        ascend: (v: number) => this.setVirtualAscend(v),
        throttle: (v: number) => this.setVirtualThrottle(v),
        damageVehicle: (h: number) => {
          if (!this.currentVehicle) return false;
          this.currentVehicle.state.health = h;
          this.applyVehicleDamageVisual(this.currentVehicle);
          this.emitHud();
          return true;
        },
        fire: () => this.fireAction(),
        aim: (on: boolean) => { this.isAiming = on; this.emitHud(); },
        move: (x: number, z: number) => this.setVirtualMove(x, z),
        gang: () => this.npcs.filter((n) => n.gangGroup).map((n) => ({
          name: n.state.name, group: n.gangGroup, weapon: n.state.weaponKind,
          hp: Math.round(n.state.hp),
          x: Math.round(n.state.x * 10) / 10, z: Math.round(n.state.z * 10) / 10,
          y: Math.round(groundHeightAt(n.state.x, n.state.z) * 10) / 10,
          action: n.state.actionState, visible: n.rig.group.visible,
          weaponVisible: n.rig.weaponMesh.visible,
        })),
        gangAggro: () => ({ ...this.gangAggro }),
        clearWanted: () => { this.profile.wantedStars = 0; this.emitHud(); },
        moveNpc: (namePart: string, x: number, z: number) => {
          const n = this.npcs.find((m) => m.state.name.includes(namePart));
          if (!n) return false;
          n.state.inVehicleId = null;
          n.state.x = x; n.state.z = z;
          n.rig.group.visible = true;
          n.rig.group.position.set(x, groundHeightAt(x, z), z);
          return true;
        },
        auditV27: () => ({
          mark: VERSION_MARK,
          player: {
            x: Math.round(this.playerX * 10) / 10,
            z: Math.round(this.playerZ * 10) / 10,
            y: Math.round(this.playerY * 100) / 100,
            ground: Math.round(groundHeightAt(this.playerX, this.playerZ) * 100) / 100,
            favela: favelaAt(this.playerX, this.playerZ),
            wanted: this.profile.wantedStars,
            subtitle: this.voiceSubtitle,
          },
          vehicles: this.vehicles.map((v) => ({
            id: v.state.id, kind: v.state.kind,
            x: Math.round(v.state.x * 10) / 10, z: Math.round(v.state.z * 10) / 10,
            y: Math.round(v.state.y * 100) / 100,
            ground: Math.round(groundHeightAt(v.state.x, v.state.z) * 100) / 100,
            vehicleGround: vehicleGroundHeightAt(v.state.x, v.state.z),
            doorOpen: Math.round((v.doorPivot?.rotation.y ?? 0) * 100) / 100,
            siren: v.state.sirenActive,
          })),
          traffic: this.trafficCars.map((c) => ({
            kind: c.kind, active: c.active,
            x: Math.round(c.group.position.x), z: Math.round(c.group.position.z),
            y: Math.round(c.group.position.y * 100) / 100,
          })),
          crew: this.npcs
            .filter((n) => n.state.role === 'policial' || n.state.role === 'paramedico')
            .map((n) => ({
              name: n.state.name, role: n.state.role,
              inVehicleId: n.state.inVehicleId ?? null,
              x: Math.round(n.state.x * 10) / 10, z: Math.round(n.state.z * 10) / 10,
              hp: Math.round(n.state.hp), action: n.state.actionState,
              visible: n.rig.group.visible,
            })),
          favelas: [
            { name: 'Morro da Esperança', x: 190, z: -92 },
            ...MINI_FAVELAS.map((f) => ({ name: f.name, x: f.x, z: f.z, gang: f.gang })),
          ],
          residentsWalking: this.npcs.filter((n) => n.mode === 'favela_andando').length,
          samu: this.samuDispatch,
          drawCalls: this.renderer.info.render.calls,
        }),
        hurtGang: (name: string, dmg: number) => {
          const node = this.npcs.find((n) => n.gangGroup && n.state.name === name);
          if (!node) return false;
          this.damageGangMember(node, dmg);
          return true;
        },
        lod: () => ({
          counts: [0, 1, 2, 3].map((l) => this.lodEntries.filter((e) => e.level === l).length),
          total: this.lodEntries.length,
          porCategoria: Object.fromEntries(
            [...new Set(this.lodEntries.map((e) => e.category))].map((cat) => [
              cat,
              [0, 1, 2, 3].map((l) => this.lodEntries
                .filter((e) => e.category === cat && e.level === l).length),
            ])),
          favela: this.lodEntries.find((e) => e.id === 'morro_esperanca')?.level,
          sertao: this.lodEntries.find((e) => e.id === 'sertao_acude')?.level,
          praia: this.lodEntries.find((e) => e.id === 'praia_orla')?.level,
          lojaArmas: this.lodEntries.find((e) => e.id === 'loja_armas')?.level,
          shopping: this.lodEntries.find((e) => e.id === 'shopping')?.level,
          distancias: lodDistancesForTier(this.qualityTier),
          atores: {
            veiculos: [0, 1, 2, 3].map((l) => this.vehicles.filter((v) => v.lodLevel === l).length),
            transito: [0, 1, 2, 3].map((l) => this.trafficCars
              .filter((c) => c.active && c.lodLevel === l).length),
            npcs: [0, 1, 2, 3].map((l) => this.npcs.filter((n) => n.lodLevel === l).length),
          },
          chunkLevels: [...this.chunks.values()].reduce(
            (acc: Record<number, number>, c) => ((acc[c.level] = (acc[c.level] ?? 0) + 1), acc), {}),
        }),
        setQuality: (mode: 'leve' | 'normal' | 'bonito') => {
          this.setQualityMode(mode);
          return this.qualityTier;
        },
        drops: () => this.drops.map((d) => ({ x: d.x, z: d.z, cash: d.cash, ammo: d.ammo })),
        // Auditoria tudo-fixo: pedaços de terreno presentes/fila
        auditTerrain: () => ({
          chunks: [...this.chunks.entries()].map(([key, e]) => ({ key, level: e.level })),
          queue: this.chunkQueue.map((q) => q.key),
          favelaLod: this.lodEntries.find((e) => e.id === 'morro_esperanca')?.level,
        }),
        // Auditoria de otimização: meshes visíveis por grupo do topo
        sceneStats: () => {
          const byTop = new Map<string, number>();
          let total = 0;
          for (const child of this.scene.children) {
            let n = 0;
            child.traverse((o) => {
              const m = o as THREE.Mesh;
              if (m.isMesh && m.visible) {
                let p: THREE.Object3D | null = m;
                let vis = true;
                while (p) { if (!p.visible) { vis = false; break; } p = p.parent; }
                if (vis) n++;
              }
            });
            if (n) {
              const key = `${child.name || child.type}@${Math.round(child.position.x)},${Math.round(child.position.z)}`;
              byTop.set(key, (byTop.get(key) ?? 0) + n);
            }
            total += n;
          }
          return {
            total,
            top: [...byTop.entries()].sort((a, b) => b[1] - a[1]).slice(0, 14),
            npcs: this.npcs.length,
            npcsVisible: this.npcs.filter((n) => n.rig?.group?.visible).length,
            trafficActive: this.trafficCars.filter((c) => c.active).length,
          };
        },
        freezeTraffic: (on: boolean) => { this.debugFreezeTraffic = on; return on; },
        buildingStats: () => [...this.buildingGroups.entries()].map(([id, g]) => {
          let n = 0; g.traverse((o) => { if ((o as THREE.Mesh).isMesh) n++; });
          return [id, n, g.visible];
        }).sort((a, b) => Number(b[1]) - Number(a[1])).slice(0, 10),
        // Dirige o streaming sem teleporte (reproduz cruzar fronteira)
        streamAt: (x: number, z: number) => {
          this.playerX = x; this.playerZ = z;
          this.updateWorldStreaming(false);
          return this.chunkQueue.length;
        },
        houseAction: () => this.doHouseAction(),
        buyHouse: (id: string) => this.buyHouseById(id),
        cycleWeapon: () => this.cycleWeapon(),
        reload: () => { this.magAmmo = Math.max(0, this.magAmmo - 1); this.reloadWeapon(); },
        weaponGrip: () => ({
          player: auditWeaponGrip(this.playerRig),
          gang: this.npcs.filter((n) => n.gangGroup).map((n) => ({
            name: n.state.name, action: n.state.actionState, ...auditWeaponGrip(n.rig),
          })),
          police: this.npcs.filter((n) => n.state.role === 'policial').map((n) => ({
            name: n.state.name, action: n.state.actionState, ...auditWeaponGrip(n.rig),
          })),
        }),
        setClock: (h: number) => { this.clockMin = h * 60; },
        setWeather: (w: 'sol' | 'chuva' | 'neblina') => { this.weather = w; },
        giveCash: (v: number) => { this.profile.cash += v; this.emitHud(); },
        drop: (h: number) => { this.playerY += h; this.playerVy = 0; this.playerGrounded = false; },
        setPitch: (v: number) => { this.camPitch = v; this.lastCamDragAt = this.elapsedSim + 60; },
        setCam: (yaw: number, pitch = 0.28, dist = 6.4) => {
          this.camYaw = yaw; this.camPitch = pitch;
          this.lastCamDragAt = this.elapsedSim + 60;
          this.camPosCurrent.set(
            this.playerX + Math.sin(yaw) * dist,
            this.playerY + 1.2 + dist * 0.42,
            this.playerZ + Math.cos(yaw) * dist
          );
        },
        moveVehicle: (kind: string, x: number, z: number, yaw?: number) => {
          const v = this.vehicles.find((n) => n.state.kind === kind);
          if (!v) return false;
          v.state.x = x;
          v.state.z = z;
          v.state.y = groundHeightAt(x, z);
          v.state.speed = 0;
          if (yaw !== undefined) { v.state.yaw = yaw; v.group.rotation.y = yaw; }
          v.group.position.set(x, v.state.y, z);
          if (this.currentVehicle === v) {
            this.playerX = x;
            this.playerZ = z;
            this.playerY = v.state.y;
          }
          return true;
        },
        buy: (id: string) => { const item = SHOP_CATALOG.find((i) => i.id === id); return item ? this.buyShopItem(item) : null; },
        customization: () => ({ ...this.profile.customization }),
        phoneEffect: (id: string) => this.phoneCallEffect(id),
        stepTraffic: (seconds: number) => {
          const steps = Math.round(seconds / 0.05);
          for (let i = 0; i < steps; i++) this.updateTraffic(0.05);
          return this.trafficCars.map((c) => ({
            axis: c.axis, road: c.road, dir: c.dir,
            x: Math.round(c.group.position.x * 10) / 10,
            z: Math.round(c.group.position.z * 10) / 10,
            speed: Math.round(c.speed * 10) / 10, turning: Boolean(c.turn),
          }));
        },
        setTrafficPhase: (p: number) => { this.trafficPhase = p; },
        vehicles: () => this.vehicles.map((v) => ({
          id: v.state.id, kind: v.state.kind,
          x: Math.round(v.state.x * 10) / 10, z: Math.round(v.state.z * 10) / 10,
          yaw: Math.round(v.state.yaw * 100) / 100, visible: v.group.visible,
        })),
        capture: (front: boolean) => { const ph = this.capturePhoto(front); return ph ? ph.length : 0; },
        npcs: () => this.npcs.map((n) => ({ name: n.state.name, mode: n.mode ?? null, phase: n.visitorPhase ?? null, kind: n.visitorKind ?? null, x: Math.round(n.state.x), z: Math.round(n.state.z), hp: Math.round(n.state.hp) })),
        // Auditoria pe-no-chao: y do grupo vs chao, offset/inclinacao do corpo
        auditNpcs: () => ({
          npcs: this.npcs.map((n) => ({
            name: n.state.name, mode: n.mode ?? null, action: n.state.actionState,
            x: Math.round(n.state.x * 10) / 10, z: Math.round(n.state.z * 10) / 10,
            groupY: Math.round(n.rig.group.position.y * 100) / 100,
            groundY: Math.round(groundHeightAt(n.state.x, n.state.z) * 100) / 100,
            bodyY: Math.round(n.rig.bodyGroup.position.y * 100) / 100,
            pitch: Math.round(n.rig.bodyGroup.rotation.x * 100) / 100,
            roll: Math.round(n.rig.bodyGroup.rotation.z * 100) / 100,
            visible: n.rig.group.visible,
            weapon: n.rig.weaponKind, weaponVisible: n.rig.weaponMesh.visible,
          })),
          peds: this.trafficPeds.map((ped) => ({
            x: Math.round(ped.group.position.x * 10) / 10,
            z: ped.laneZ, dir: ped.dir, t: Math.round(ped.t * 100) / 100,
            groupY: Math.round(ped.group.position.y * 100) / 100,
            groundY: Math.round(groundHeightAt(ped.group.position.x, ped.laneZ) * 100) / 100,
            bodyY: Math.round(ped.bodyGroup.position.y * 100) / 100,
            pitch: Math.round(ped.bodyGroup.rotation.x * 100) / 100,
            roll: Math.round(ped.bodyGroup.rotation.z * 100) / 100,
          })),
        }),
        equipWeapon: (id: string) => {
          if (!WEAPONS.some((w) => w.id === id)) return false;
          const owned = [...(this.profile.weapons ?? ['pistola'])];
          if (!owned.includes(id)) owned.push(id);
          this.profile.weapons = owned;
          this.profile.currentWeapon = id;
          this.magAmmo = weaponDef(id).magSize;
          setRigWeapon(this.playerRig, id);
          this.emitHud();
          return true;
        },
        locations: () => WORLD_LOCATIONS.map((l) => l.id),
        exitInterior: () => this.exitInterior(),
        enterInterior: (id: string) => {
          const loc = WORLD_LOCATIONS.find((l) => l.id === id);
          if (loc) this.enterInterior(loc);
        },
        // Debug de teste: avança a simulação sem depender do FPS do render.
        step: (seconds = 1) => {
          let left = Math.max(0, Math.min(180, seconds));
          while (left > 0) {
            const dt = Math.min(0.033, left);
            this.update(dt);
            left -= dt;
          }
          this.updateCamera(0.033);
          this.emitHud();
          return Math.round(this.elapsedSim * 10) / 10;
        },
        damage: (v: number) => this.hurtPlayer(v, 'Você morreu baleado', this.playerX + 5, this.playerZ),
        setHp: (v: number) => { this.profile.hp = v; this.emitHud(); return this.profile.hp; },
        setArmor: (v: number) => { this.profile.armor = v; this.emitHud(); return this.profile.armor; },
        crime: (stars = 1) => { this.addCrime(stars, '🚔 Crime de teste'); return this.profile.wantedStars; },
        surrender: () => this.surrenderToPolice(),
        payBail: () => this.payPrisonBail(),
        wakeDeath: () => this.wakeFromDeath(),
        explodeVehicle: () => {
          const v = this.currentVehicle ?? this.vehicles.find((n) => n.state.kind === 'carro_gol');
          if (!v) return false;
          v.state.health = 0;
          this.explodeVehicle(v);
          return true;
        },
        state: () => ({
          screen: this.screen,
          playerX: Math.round(this.playerX * 10) / 10,
          playerZ: Math.round(this.playerZ * 10) / 10,
          playerYaw: Math.round(this.playerYaw * 100) / 100,
          camYaw: Math.round(this.camYaw * 100) / 100,
          camPitch: Math.round(this.camPitch * 100) / 100,
          hp: Math.round(this.profile.hp),
          cash: Math.round(this.profile.cash),
          vehicle: this.currentVehicle?.state.kind ?? null,
          interior: this.interiorLocation?.id ?? null,
          doors: Object.fromEntries(this.shopDoors.map((d) => [d.loc.id, Math.round(d.open * 100) / 100])),
          ammo: this.profile.ammo,
          region: this.currentRegion,
          chunks: this.chunks.size,
          drawCalls: this.renderer.info.render.calls,
          triangles: this.renderer.info.render.triangles,
          geometries: this.renderer.info.memory.geometries,
          textures: this.renderer.info.memory.textures,
          programs: this.renderer.info.programs?.length ?? 0,
          sceneObjects: (() => { let n = 0; this.scene.traverse(() => { n += 1; }); return n; })(),
          visibleMeshes: (() => {
            let n = 0;
            this.scene.traverse((o) => {
              const m = o as THREE.Mesh;
              if (m.isMesh && m.visible) {
                let p: THREE.Object3D | null = m;
                let vis = true;
                while (p) { if (!p.visible) { vis = false; break; } p = p.parent; }
                if (vis) n += 1;
              }
            });
            return n;
          })(),
          pixelRatio: this.renderer.getPixelRatio(),
          fps: Math.round(this.fpsAvg * 10) / 10,
          quality: this.qualityMode,
          qualityTier: this.qualityTier,
          sirenOn: Boolean(this.currentVehicle?.state.sirenActive),
          altitude: Math.round(this.playerY * 10) / 10,
          speed: this.currentVehicle ? Math.round(this.currentVehicle.state.speed * 10) / 10 : 0,
          lastSound: audioEngine.lastSamplePlayed,
          action: this.playerActionState,
          job: this.activeJob
            ? {
                id: this.activeJob.def.id,
                stage: this.activeJob.stage,
                stageLabel: this.activeJob.stageLabel,
                actionLabel: this.activeJob.actionLabel,
                progress: this.activeJob.progress,
                targetX: this.activeJob.targetX,
                targetZ: this.activeJob.targetZ,
              }
            : null,
          fireHp: this.fire ? Math.round(this.fire.hp) : null,
          spraying: this.sprayingWater,
          jobs: this.profile.jobs,
          playerY: Math.round(this.playerY * 10) / 10,
          swimming: this.swimming,
          breath: Math.round(this.breath),
          clock: this.clockLabel(),
          weather: this.weather,
          wanted: this.profile.wantedStars,
          weapon: this.profile.currentWeapon,
          mag: this.magAmmo,
          ownedHouses: this.profile.ownedHouses ?? [],
          houseAction: this.currentVehicle?.state.kind === 'bicicleta' ? null : this.houseActionInfo(),
      qualityMode: this.qualityMode,
          vehicleHealth: this.currentVehicle?.state.health ?? null,
          damageLevel: this.currentVehicle?.damageLevel ?? null,
          flatTire: Boolean(this.currentVehicle?.flatTire),
          vehicleY: this.currentVehicle ? Math.round(this.currentVehicle.state.y * 10) / 10 : null,
          vehicleVy: this.currentVehicle ? Math.round(this.currentVehicle.state.vy * 10) / 10 : null,
          playerVy: Math.round(this.playerVy * 10) / 10,
          grounded: this.playerGrounded,
          vehicleFuel: this.currentVehicle?.state.fuel ?? null,
          npcCount: this.npcs.length,
          traffic: {
            lightZ: this.trafficLightFor('z'),
            lightX: this.trafficLightFor('x'),
            cap: this.trafficCap(),
            phase: Math.round((this.trafficPhase % 24) * 10) / 10,
            cars: this.trafficCars.map((c) => ({
              kind: c.kind, variant: c.variant, active: c.active,
              helmet: c.riderHelmet, garupa: c.garupa,
              axis: c.axis, road: c.road, dir: c.dir,
              pos: Math.round(c.pos * 10) / 10, speed: Math.round(c.speed * 10) / 10,
              x: Math.round(c.group.position.x * 10) / 10,
              z: Math.round(c.group.position.z * 10) / 10,
              turning: Boolean(c.turn), stuck: Math.round(c.stuck * 10) / 10,
              visible: c.group.visible,
            })),
            peds: this.trafficPeds.map((p) => Math.round(p.t * 100) / 100),
          },
          armor: Math.round(this.profile.armor),
          bank: Math.round(this.profile.bankBalance),
          damageFlash: Math.round(this.damageFlash * 100) / 100,
          damageAngle: this.damageAngle,
          deathPhase: this.deathPhase,
          deathCause: this.deathCause,
          deathCashLost: this.deathCashLost,
          hospitalBill: this.hospitalBill,
          arrestPhase: this.arrest?.phase ?? null,
          arrestLabel: this.arrest?.label ?? null,
          canSurrender: this.canSurrenderNow(),
          prisonRemaining: Math.round((this.profile.prisonRemaining ?? 0) * 10) / 10,
          prisonBail: this.profile.prisonBail ?? 0,
          arrests: this.profile.arrests ?? 0,
          deaths: this.profile.deaths ?? 0,
          weapons: [...(this.profile.weapons ?? [])],
          gateOpen: Math.round(this.prisonGateOpen * 100) / 100,
          handcuffs: Boolean(this.handcuffs?.visible),
          respect: this.profile.respect ?? 0,
        }),
      };
    } catch {
      // ignore
    }
  }

  private loadProfile(): PlayerProfile {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return structuredClone(DEFAULT_PROFILE);
      const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
      const prisonRemaining = Math.max(0, Math.min(300, Number(parsed.prisonRemaining ?? 0) || 0));
      return {
        ...structuredClone(DEFAULT_PROFILE),
        ...parsed,
        hp: parsed.hp && parsed.hp > 0 ? parsed.hp : 100,
        armor: Math.max(0, Number(parsed.armor ?? DEFAULT_PROFILE.armor) || 0),
        deaths: Math.max(0, Math.floor(Number(parsed.deaths ?? 0) || 0)),
        arrests: Math.max(0, Math.floor(Number(parsed.arrests ?? 0) || 0)),
        prisonRemaining,
        prisonBail: prisonRemaining > 0 ? Math.max(0, Number(parsed.prisonBail ?? 0) || 0) : 0,
        prisonStars: prisonRemaining > 0 ? Math.max(0, Math.min(5, Number(parsed.prisonStars ?? 0) || 0)) : 0,
        weapons: Array.isArray(parsed.weapons) && parsed.weapons.length ? parsed.weapons : ['pistola'],
        currentWeapon: parsed.currentWeapon || 'pistola',
        wantedStars: 0,
        customization: {
          ...DEFAULT_PROFILE.customization,
          ...(parsed.customization ?? {}),
        },
        jobs: { ...(parsed.jobs ?? {}) },
        // v3.0: a casa do Cauã é do protagonista (save antigo ganha a
        // casa sem perder nada); respeito/história saneados.
        ownedHouses: Array.from(new Set([...(parsed.ownedHouses ?? []), 'casa_caua'])),
        respect: Math.max(0, Math.floor(Number(parsed.respect ?? 0) || 0)),
        story: parsed.story && MISSOES_HISTORIA.some((m) => m.id === parsed.story!.missionId)
          ? {
              missionId: parsed.story.missionId,
              stepIndex: Math.max(0, Math.floor(Number(parsed.story.stepIndex) || 0)),
              choice: parsed.story.choice ?? null,
            }
          : undefined,
      };
    } catch {
      return structuredClone(DEFAULT_PROFILE);
    }
  }

  private saveProfile(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.profile));
    } catch {
      // Ignore storage quota errors
    }
  }

  private detectSoftwareGl(): boolean {
    try {
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2');
      if (!gl) return true;
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
      const gpu = String(gl.getParameter(param));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    } catch {
      return true;
    }
  }

  private loadQualityMode(): void {
    try {
      const saved = localStorage.getItem('terra-brasil-qualidade');
      if (saved === 'leve' || saved === 'normal' || saved === 'bonito') {
        this.qualityMode = saved;
      }
    } catch { /* sem storage: normal */ }
    this.qualityTier = this.qualityMode === 'leve' ? 0 : this.qualityMode === 'bonito' ? 2 : 1;
  }

  public setQualityMode(mode: 'leve' | 'normal' | 'bonito'): void {
    this.qualityMode = mode;
    this.qualityTier = mode === 'leve' ? 0 : mode === 'bonito' ? 2 : 1;
    this.qualityCooldown = 4;
    try { localStorage.setItem('terra-brasil-qualidade', mode); } catch { /* ok */ }
    this.applyQualityTier(false);
    this.emitHud();
  }

  /** Aplica o nível efetivo: pixelRatio, sombra, distância de desenho. */
  private applyQualityTier(restream = true): void {
    if (!this.renderer) return;
    const tier = this.qualityTier;
    const dprCap = tier === 0 ? 1.0 : tier === 1 ? 1.2 : 1.6;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1
      : Math.min(window.devicePixelRatio || 1, dprCap) * this.dprScale);
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.renderer.setSize(width, height);
    this.camera.far = tier === 0 ? 700 : tier === 1 ? 850 : 1000;
    this.camera.updateProjectionMatrix();
    if (this.scene.fog instanceof THREE.FogExp2) {
      this.scene.fog.density = tier === 0 ? 0.0025 : tier === 1 ? 0.0019 : 0.0015;
    }
    if (this.sunLight && !this.isSoftwareGl) {
      const mapSize = tier === 0 ? 512 : tier === 1 ? 768 : 1280;
      if (this.sunLight.shadow.mapSize.x !== mapSize) {
        this.sunLight.shadow.mapSize.set(mapSize, mapSize);
        if (this.sunLight.shadow.map) {
          this.sunLight.shadow.map.dispose();
          this.sunLight.shadow.map = null;
        }
      }
      const r = tier === 0 ? 58 : tier === 1 ? 82 : 110;
      const cam = this.sunLight.shadow.camera;
      cam.left = -r; cam.right = r; cam.top = r; cam.bottom = -r;
      cam.updateProjectionMatrix();
      this.renderer.shadowMap.needsUpdate = true;
    }
    if (this.rain) {
      const total = this.rain.geometry.attributes.position.count;
      this.rain.geometry.setDrawRange(0, tier === 0 ? Math.floor(total / 3) : tier === 1 ? Math.floor(total * 0.65) : total);
    }
    // Trocar qualidade só muda distância de LOD/DPR: o mundo NÃO é
    // reconstruído (antes o restream forçado remontava os chunks e
    // cintilava no Moto G9). Nível novo aplica na hora, sem rebuild.
    void restream;
    this.updateLod();
    this.updateActorLod();
  }

  private drawRangeScale(): number {
    return this.qualityTier === 0 ? 0.52 : this.qualityTier === 1 ? 0.72 : 1.0;
  }

  private initRendererAndScene(): void {
    this.isSoftwareGl = this.detectSoftwareGl();
    this.loadQualityMode();
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.qualityMode !== 'leve',
      powerPreference: 'high-performance',
    });
    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, this.qualityTier === 0 ? 1.1 : this.qualityTier === 1 ? 1.3 : 1.8));
    // Cor GTA San Andreas (17/12 17:35): grade ÚNICO no shader
    // (installSanAndreasColorGrade). Sem filtro CSS por cima — na v1.8
    // os dois empilhados apagaram a cor (preto e branco) e filtro em
    // canvas ainda custa composição no Moto G9. HUD (DOM) legível.
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.13;
    // SEM SOMBRAS dinamicas (ordem do Gilberto 17/12: derruba o FPS).
    // Contato visual fica nas manchas fundidas sob personagem/veiculo.
    this.renderer.shadowMap.enabled = false;
    // Sombra não redesenha todo frame: atualiza em ritmo certo (G9 agradece)
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#8fd0ee');
    this.scene.fog = new THREE.FogExp2('#cfe6f2', 0.0016);

    this.camera = new THREE.PerspectiveCamera(66, width / height, 0.8, 850);

    // Studio Environment Reflections (Mandatory on every device)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    // Reflexo de estúdio contido: visual fosco/terroso, sem brilho plástico saturado
    this.scene.environmentIntensity = 0.9;
    pmrem.dispose();

    // Céu: domo com degradê de verdade (buildSkyExtras). Antes era
    // scene.background de cor chapada — no pôr do sol virava parede
    // laranja (defeito do print de Porto das Palmeiras 17/12 17:50).

    // Warm/Cool Outdoor 3-Point Rig
    const hemi = new THREE.HemisphereLight('#bfe3ff', '#8a7a5a', 1.05);
    this.scene.add(hemi);
    this.hemiLight = hemi;

    const sunLight = new THREE.DirectionalLight('#fff1d6', 2.7);
    sunLight.position.set(65, 95, 55);
    sunLight.castShadow = false;
    sunLight.shadow.mapSize.set(1024, 1024);
    sunLight.shadow.camera.left = -95;
    sunLight.shadow.camera.right = 95;
    sunLight.shadow.camera.top = 95;
    sunLight.shadow.camera.bottom = -95;
    sunLight.shadow.camera.near = 10;
    sunLight.shadow.camera.far = 260;
    sunLight.shadow.bias = -0.0005;
    sunLight.shadow.normalBias = 0.02;
    this.scene.add(sunLight);
    this.scene.add(sunLight.target);
    this.sunLight = sunLight;

    const rimLight = new THREE.DirectionalLight('#bcd9f2', 0.4);
    rimLight.position.set(-70, 40, -60);
    this.scene.add(rimLight);
    this.buildSkyExtras();
  }

  /**
   * Céu VIVO estilo GTA V (arte original, 17/12 17:50): domo com
   * degradê de verdade (topo azul vivo -> horizonte claro; no pôr do
   * sol, laranja perto do sol e rosa-lavanda do outro lado), disco
   * do sol com brilho, estrelas à noite, nuvens brancas cruzadas
   * (visíveis de qualquer direção — antes eram planos de frente só
   * pro sul e sumiam olhando pro mar) e névoa baixa sutil no
   * horizonte. Nunca parede chapada de uma cor só.
   * 4 desenhos no total, custo ~zero no Moto G9.
   */
  private buildSkyExtras(): void {
    const makeTex = (w: number, h: number, draw: (c: CanvasRenderingContext2D) => void) => {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      draw(canvas.getContext('2d')!);
      const tex = new THREE.CanvasTexture(canvas);
      tex.colorSpace = THREE.SRGBColorSpace;
      return tex;
    };
    // ---- Domo do céu (degradê + sol + estrelas) ----
    this.skyDomeMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color('#2470c8') },
        uHorizonWarm: { value: new THREE.Color('#cfeaf6') },
        uHorizonCool: { value: new THREE.Color('#bfe0f2') },
        uBottom: { value: new THREE.Color('#9db8a4') },
        uSunDir: { value: new THREE.Vector3(0.4, 0.8, 0.3).normalize() },
        uSunColor: { value: new THREE.Color('#fff3d0') },
        uNight: { value: 0 },
      },
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mv;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform vec3 uTop;
        uniform vec3 uHorizonWarm;
        uniform vec3 uHorizonCool;
        uniform vec3 uBottom;
        uniform vec3 uSunDir;
        uniform vec3 uSunColor;
        uniform float uNight;
        varying vec3 vDir;
        float hash(vec3 p) {
          return fract(sin(dot(p, vec3(12.9898, 78.233, 45.164))) * 43758.5453);
        }
        void main() {
          vec3 d = normalize(vDir);
          float h = d.y;
          // Horizonte quente perto do sol, frio/rosa do lado oposto
          vec2 dxz = normalize(d.xz + vec2(0.0001));
          vec2 sxz = normalize(uSunDir.xz + vec2(0.0001));
          float towardSun = dot(dxz, sxz) * 0.5 + 0.5;
          vec3 horizon = mix(uHorizonCool, uHorizonWarm, pow(towardSun, 1.6));
          vec3 col = mix(horizon, uTop, pow(clamp(h, 0.0, 1.0), 0.36));
          col = mix(uBottom, col, smoothstep(-0.14, 0.015, h));
          // Disco do sol + brilho ao redor
          float sd = dot(d, normalize(uSunDir));
          col += uSunColor * (smoothstep(0.9993, 0.9997, sd) * 2.4
                 + pow(max(sd, 0.0), 90.0) * 0.55
                 + pow(max(sd, 0.0), 7.0) * 0.16);
          // Estrelas à noite (só no alto do céu)
          if (uNight > 0.02 && h > 0.04) {
            vec3 cell = floor(d * 160.0);
            float star = step(0.9975, hash(cell));
            col += vec3(0.9, 0.95, 1.0) * star * uNight * smoothstep(0.04, 0.35, h) * 0.85;
          }
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(680, 28, 16), this.skyDomeMat);
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -3;
    this.scene.add(this.skyDome);
    // ---- Nuvens brancas achatadas, planos CRUZADOS (visíveis de todo lado) ----
    const cloudTex = makeTex(256, 128, (ctx) => {
      for (let i = 0; i < 30; i++) {
        const x = 34 + Math.random() * 188;
        const y = 52 + Math.random() * 34;
        const r = 18 + Math.random() * 34;
        const grad = ctx.createRadialGradient(x, y, 1, x, y, r);
        grad.addColorStop(0, 'rgba(255,255,255,0.85)');
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.ellipse(x, y, r * 1.5, r * 0.55, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    });
    this.cloudMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: {
        uMap: { value: cloudTex },
        uOpacity: { value: 0.8 },
        uColor: { value: new THREE.Color('#ffffff') },
      },
      vertexShader: /* glsl */ `
        attribute vec3 iOffset;
        attribute float iScale;
        attribute float iAlpha;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          vUv = uv;
          vAlpha = iAlpha;
          vec4 center = modelMatrix * vec4(iOffset, 1.0);
          vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          vec3 world = center.xyz
            + right * position.x * iScale
            + up * position.y * iScale;
          gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uMap;
        uniform float uOpacity;
        uniform vec3 uColor;
        varying vec2 vUv;
        varying float vAlpha;
        void main() {
          vec4 tex = texture2D(uMap, vUv);
          gl_FragColor = vec4(uColor, tex.a * uOpacity * vAlpha);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const cloudCount = 36;
    const cloudGeo = new THREE.InstancedBufferGeometry();
    const plane = new THREE.PlaneGeometry(1, 0.34);
    cloudGeo.index = plane.index;
    cloudGeo.attributes.position = plane.attributes.position;
    cloudGeo.attributes.uv = plane.attributes.uv;
    const offsets = new Float32Array(cloudCount * 3);
    const scales = new Float32Array(cloudCount);
    const alphas = new Float32Array(cloudCount);
    let seed = 1234567;
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    for (let i = 0; i < cloudCount; i++) {
      const ang = rand() * Math.PI * 2;
      const dist = 190 + rand() * 300;
      offsets[i * 3] = Math.sin(ang) * dist;
      offsets[i * 3 + 1] = 78 + rand() * 95;
      offsets[i * 3 + 2] = Math.cos(ang) * dist;
      scales[i] = 105 + rand() * 155;
      alphas[i] = 0.65 + rand() * 0.35;
    }
    cloudGeo.setAttribute('iOffset', new THREE.InstancedBufferAttribute(offsets, 3));
    cloudGeo.setAttribute('iScale', new THREE.InstancedBufferAttribute(scales, 1));
    cloudGeo.setAttribute('iAlpha', new THREE.InstancedBufferAttribute(alphas, 1));
    cloudGeo.instanceCount = cloudCount;
    this.cloudGroup = new THREE.Group();
    const clouds = new THREE.Mesh(cloudGeo, this.cloudMat);
    clouds.frustumCulled = false;
    clouds.renderOrder = -2;
    this.cloudGroup.add(clouds);
    this.scene.add(this.cloudGroup);
    // Brilho do sol (sprite radial quente, dentro do far do Leve)
    const glowTex = makeTex(128, 128, (ctx) => {
      const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 64);
      grad.addColorStop(0, 'rgba(255,244,214,0.95)');
      grad.addColorStop(0.25, 'rgba(255,214,140,0.5)');
      grad.addColorStop(1, 'rgba(255,190,110,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 128, 128);
    });
    this.sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTex, transparent: true, depthWrite: false, fog: false,
      blending: THREE.AdditiveBlending, opacity: 0.85,
    }));
    this.sunGlow.scale.setScalar(200);
    this.scene.add(this.sunGlow);
    // Névoa BAIXA e sutil no horizonte (antes: cilindro alto opaco que
    // virava parede laranja no pôr do sol — defeito do print da praia)
    const hazeTex = makeTex(64, 128, (ctx) => {
      const grad = ctx.createLinearGradient(0, 128, 0, 0);
      grad.addColorStop(0, 'rgba(255,255,255,0.55)');
      grad.addColorStop(0.4, 'rgba(255,255,255,0.20)');
      grad.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 64, 128);
    });
    this.hazeMat = new THREE.MeshBasicMaterial({
      map: hazeTex, transparent: true, depthWrite: false, fog: false,
      side: THREE.BackSide, opacity: 0.3,
    });
    this.hazeRing = new THREE.Mesh(
      new THREE.CylinderGeometry(620, 620, 64, 32, 1, true), this.hazeMat
    );
    this.hazeRing.position.y = 16;
    this.hazeRing.frustumCulled = false;
    this.hazeRing.renderOrder = -1;
    this.scene.add(this.hazeRing);
  }

  /** Praças/ruas das cidades novas + placas de rodovia com nome e distância. */
  private buildRegionPadsAndSigns(maxAniso: number): void {
    const padMat = new THREE.MeshStandardMaterial({ map: createConcreteTexture(maxAniso), roughness: 0.92 });
    // Asfalto liso ÚNICO (19:40): mesmo material em toda rua do jogo
    const streetMat = smoothAsphaltMaterial(maxAniso);
    for (const r of REGIONS) {
      if (r.name === 'Vila Brasil' || r.kind === 'favela') continue;
      const g = new THREE.Group();
      const size = r.kind === 'cidade' ? 210 : 150;
      // Laje da cidade desce até abaixo do terreno (sem base flutuando)
      const pad = new THREE.Mesh(scaleBoxUv(new THREE.BoxGeometry(size, 1.2, size * 0.9), size / 5.8, size * 0.9 / 5.8), padMat);
      pad.position.set(r.x, -0.56, r.z);
      pad.receiveShadow = true;
      g.add(pad);
      for (const seg of [-1, 1]) {
        const len = size / 2 - 5.5;
        const st1 = new THREE.Mesh(scaleBoxUvRotated(new THREE.BoxGeometry(len, 0.06, 11), len / 14, 1), streetMat);
        st1.position.set(r.x + seg * (5.5 + len / 2), 0.07, r.z);
        g.add(st1);
      }
      const st2 = new THREE.Mesh(scaleBoxUv(new THREE.BoxGeometry(11, 0.06, size * 0.9), 1, size * 0.9 / 14), streetMat);
      st2.position.set(r.x, 0.07, r.z);
      g.add(st2);
      // Calçada elevada (topo 0,16) ao longo das ruas cruzadas
      const walkMatR = new THREE.MeshStandardMaterial({
        map: createSidewalkTexture(maxAniso), roughness: 0.9,
      });
      for (const side of [-6.75, 6.75]) {
        for (const seg of [-1, 1]) {
          const lenX = size / 2 - 8;
          const m1 = new THREE.Mesh(
            scaleBoxUv(new THREE.BoxGeometry(lenX, 0.24, 2.5), lenX / 2.5, 1), walkMatR);
          m1.position.set(r.x + seg * (8 + lenX / 2), 0.04, r.z + side);
          g.add(m1);
          const lenZ = (size * 0.9) / 2 - 8;
          const m2 = new THREE.Mesh(
            scaleBoxUv(new THREE.BoxGeometry(2.5, 0.24, lenZ), 1, lenZ / 2.5), walkMatR);
          m2.position.set(r.x + side, 0.04, r.z + seg * (8 + lenZ / 2));
          g.add(m2);
        }
      }
      mergeStaticGroup(g);
      this.scene.add(g);
      this.registerLod(`regiao_${r.name}`, r.x, r.z, g, makeRegionPadLow(r), makeLodEmpty(), 2.2, 'regiao');
    }
    // Vagas marcadas das regiões (1 carro estacionado por cidade)
    const padTex = null; void padTex;
    for (const pad of PARKING_PADS) {
      if (Math.abs(pad.x) <= 320) continue;
      const g = new THREE.Group();
      const padMesh = new THREE.Mesh(
        scaleBoxUv(new THREE.BoxGeometry(pad.w, 0.07, pad.d), pad.w / 11, pad.d / 14),
        smoothAsphaltMaterial(maxAniso)
      );
      padMesh.position.set(pad.x, 0.075, pad.z); // topo 0,11
      padMesh.receiveShadow = true;
      g.add(padMesh);
      const lineMatPad = new THREE.MeshStandardMaterial({ color: '#cfc9b8', roughness: 0.85 });
      for (let i = 0; i <= pad.bays; i++) {
        const lz = pad.z - pad.d / 2 + (pad.d / pad.bays) * i;
        const line = new THREE.Mesh(new THREE.BoxGeometry(pad.w - 0.6, 0.04, 0.14), lineMatPad);
        line.position.set(pad.x, 0.125, lz);
        g.add(line);
      }
      mergeStaticGroup(g);
      this.scene.add(g);
      this.registerLod(`vaga_${pad.id}`, pad.x, pad.z, g, makeLodEmpty(), makeLodEmpty(), 1.1, 'prop');
    }
    // Placas: entrada de cada cidade/vilarejo + destinos nos cruzamentos
    const poleMat = new THREE.MeshStandardMaterial({ color: '#64748b', roughness: 0.5, metalness: 0.5 });
    const makeSign = (text: string, x: number, z: number, rotY: number, bg = '#166534') => {
      const g = new THREE.Group();
      for (const px of [-2.6, 2.6]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 4.6, 6), poleMat);
        pole.position.set(px, 2.3, 0);
        g.add(pole);
      }
      const board = new THREE.Mesh(
        new THREE.BoxGeometry(7.4, 1.7, 0.14),
        new THREE.MeshStandardMaterial({
          map: createSignTexture(text, bg, '#facc15', maxAniso),
          roughness: 0.55,
        })
      );
      board.position.y = 4.4;
      g.add(board);
      g.position.set(x, groundHeightAt(x, z), z);
      g.rotation.y = rotY;
      this.scene.add(g);
      this.registerLod(`placa_${x}_${z}`, x, z, g, makeSignLow(x, z, rotY, 7.4, 1.7, bg), makeLodEmpty(), 1.15, 'prop');
    };
    for (const r of REGIONS) {
      if (r.name === 'Vila Brasil' || r.kind === 'favela') continue;
      // placa na beira da rodovia mais perto, virada pra quem chega
      let bx = r.x;
      let bz = r.z;
      let rot = 0;
      if (Math.abs(r.z) < 200) { bx = r.x - 130; bz = -10; rot = Math.PI; }
      else if (Math.abs(r.x) < 200) { bx = 10; bz = r.z + (r.z > 0 ? -130 : 130); rot = r.z > 0 ? Math.PI / 2 : -Math.PI / 2; }
      else { bx = r.x + (r.x > 0 ? 95 : -95); bz = r.z + (r.z > 0 ? 95 : -95); rot = Math.atan2(r.x - bx, r.z - bz); }
      makeSign(r.name, bx, bz, rot);
    }
    makeSign('Porto das Palmeiras 2,6 km →', 120, -11, Math.PI);
    makeSign('Santa Rita do Sertão 2,6 km', -120, 11, 0);
    makeSign('Serra Verde 2,4 km', -11, 120, -Math.PI / 2);
    makeSign('Vila Brasil 1,8 km', 1911, 900, Math.PI / 2);
    makeSign('Vila Brasil 1,8 km', -1911, -900, -Math.PI / 2);
    makeSign('Rodovia do Sol', 620, -11, Math.PI, '#1d4ed8');
    makeSign('Ponte Rio Claro', 11, 540, Math.PI / 2, '#1d4ed8');
    makeSign('Aeroporto Vila Brasil', 70, -20, -Math.PI / 2, '#1d4ed8');
    // Pista do aeroporto + heliponto
    const runway = new THREE.Group();
    const runwayTex = createRoadTexture('rodovia', maxAniso);
    const strip = new THREE.Mesh(
      scaleBoxUv(new THREE.BoxGeometry(16, 0.06, 120), 1.2, 120 / 14),
      new THREE.MeshStandardMaterial({ map: runwayTex.map, color: '#9aa0a6', roughness: 0.88 })
    );
    strip.position.set(88, 0.03, -42);
    runway.add(strip);
    for (let i = -5; i <= 5; i++) {
      const dash = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.08, 4),
        new THREE.MeshBasicMaterial({ color: '#f8fafc' })
      );
      dash.position.set(88, 0.05, -42 + i * 11);
      runway.add(dash);
    }
    const heliPad = new THREE.Mesh(
      new THREE.CylinderGeometry(5, 5, 0.08, 24),
      new THREE.MeshStandardMaterial({ map: createConcreteTexture(maxAniso), color: '#8f96a0', roughness: 0.88 })
    );
    heliPad.position.set(86, 0.09, -28); // topo 0,13 > pad 0,12
    runway.add(heliPad);
    const hTex = createSignTexture('H', '#374151', '#facc15', maxAniso);
    const hMark = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 4.4),
      new THREE.MeshBasicMaterial({ map: hTex, transparent: true })
    );
    hMark.rotation.x = -Math.PI / 2;
    hMark.position.set(86, 0.145, -28);
    runway.add(hMark);
    this.scene.add(runway);
    this.registerLod('pista_aeroporto', 88, -42, runway, makeRunwayLow(), makeLodEmpty(), 1.5, 'prop');
  }

  /**
   * MUNDO CEARENSE (v3.0): placas de BAIRRO (favela continua SEM
   * placa), escola do SEJA por fora, barracas da feira, plataforma
   * da rodoviária e o sertão de verdade — caatinga com xique-xique
   * e mandacaru, casa de taipa, açude e cerca de madeira. Tudo
   * fundido (mergeStaticGroup) e com culling por distância
   * (LOD 3 níveis) pro Moto G9; topos sempre separados (sem piscar).
   */
  private buildMundoCearense(maxAniso: number): void {
    const mat = (c: string, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    const signMesh = (text: string, bg: string, fg: string, w: number, h: number) =>
      new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.14),
        new THREE.MeshStandardMaterial({ map: createSignTexture(text, bg, fg, maxAniso), roughness: 0.55 }));

    // ---- Placas de bairro (entrada do bairro, viradas pra rua) ----
    for (const b of BAIRROS_CEARA) {
      const g = new THREE.Group();
      const gy = groundHeightAt(b.placaX, b.placaZ);
      for (const px of [-2.2, 2.2]) {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.6, 6), mat('#64748b', 0.5));
        pole.position.set(px, 1.8, 0);
        g.add(pole);
      }
      const board = signMesh(`BAIRRO ${b.nome.toUpperCase()}`, '#166534', '#ffffff', 6.4, 1.35);
      board.position.y = 3.55;
      g.add(board);
      const sub = signMesh(b.descricao.split(':')[0], '#facc15', '#14532d', 5.2, 0.62);
      sub.position.y = 2.55;
      g.add(sub);
      g.position.set(b.placaX, gy, b.placaZ);
      g.rotation.y = b.placaRotY;
      mergeStaticGroup(g);
      this.scene.add(g);
      this.registerLod(`bairro_${b.nome}`, b.placaX, b.placaZ, g, makeSignLow(b.placaX, b.placaZ, b.placaRotY, 6.4, 1.35), makeLodEmpty(), 1.1, 'prop');
    }

    // ---- Centro: escola SEJA por fora, feira e rodoviária ----
    {
      const g = new THREE.Group();
      const box = (x: number, y: number, z: number, w: number, h: number, d: number, m: THREE.Material) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        mesh.position.set(x, y, z);
        g.add(mesh);
        return mesh;
      };
      const cyl = (x: number, y: number, z: number, r: number, h: number, m: THREE.Material) => {
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), m);
        mesh.position.set(x, y, z);
        g.add(mesh);
        return mesh;
      };
      // Placa da escola sobre a porta + bandeira + bicicletário
      const escSign = signMesh('ESCOLA MUNICIPAL LAGOA DO MATO · SEJA', '#0284c7', '#ffffff', 11, 1.15);
      escSign.position.set(24, 4.6, -39.72);
      g.add(escSign);
      cyl(14.5, 3.4, -37.5, 0.06, 6.8, mat('#94a3b8', 0.4));
      box(15.7, 6.15, -37.5, 2.3, 1.45, 0.05, mat('#16a34a'));
      box(15.7, 6.15, -37.44, 1.15, 0.72, 0.05, mat('#facc15'));
      for (let i = 0; i < 5; i++) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 6, 14, Math.PI), mat('#475569', 0.5));
        hoop.position.set(16.5 + i * 1.1, 0.18, -36.2);
        g.add(hoop);
      }
      // Muro baixo da escola com portão aberto (não fecha a porta)
      box(17.5, 0.55, -37.8, 5, 1.1, 0.22, mat('#e7ddc8'));
      box(30.5, 0.55, -37.8, 5, 1.1, 0.22, mat('#e7ddc8'));
      // Barracas da Feira do Sol dos lados do galpão (fora da pista)
      const cores = ['#b91c1c', '#16a34a', '#d97706', '#1d4ed8'];
      [-76.5, -47.5].forEach((sx, side) => {
        for (let i = 0; i < 3; i++) {
          const sz = -80 + i * 7.5;
          box(sx, 0.6, sz, 3.4, 1.2, 2.2, mat('#8a6a42'));
          for (let t = 0; t < 6; t++) {
            box(sx - 1.65 + t * 0.66, 2.55, sz, 0.64, 0.08, 3.0,
              mat(t % 2 ? '#f8fafc' : cores[(side * 3 + i) % 4]));
          }
          for (const px of [-1.55, 1.55]) for (const pz of [-1.3, 1.3]) {
            cyl(sx + px, 1.25, sz + pz, 0.05, 2.5, mat('#6b4a2b'));
          }
          for (let f = 0; f < 4; f++) {
            const fruta = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6),
              mat(['#f97316', '#84cc16', '#eab308', '#dc2626'][f]));
            fruta.position.set(sx - 1.1 + f * 0.72, 1.42, sz + (f % 2 ? 0.45 : -0.45));
            g.add(fruta);
          }
        }
      });
      const feiraSign = signMesh('FEIRA LIVRE DO SOL', '#b45309', '#ffffff', 9, 1.2);
      feiraSign.position.set(-62, 4.4, -66.72);
      g.add(feiraSign);
      // Plataforma da rodoviária: cobertura, bancos e placa de horários
      box(24, 0.1, 90.5, 20, 0.12, 5.5, mat('#9aa0a6')); // piso da plataforma (topo 0,16)
      for (const px of [15.5, 20.5, 27.5, 32.5]) cyl(px, 1.7, 88.6, 0.09, 3.4, mat('#334155', 0.5));
      box(24, 3.55, 90.2, 20.5, 0.16, 4.6, mat('#1d4ed8', 0.55));
      box(24, 3.72, 90.2, 20.5, 0.18, 0.5, mat('#facc15', 0.55));
      for (const bx of [18, 24, 30]) {
        box(bx, 0.62, 91.4, 3.4, 0.12, 0.65, mat('#7a5230'));
        box(bx, 1.05, 91.78, 3.4, 0.75, 0.09, mat('#7a5230'));
      }
      const rodSign = signMesh('RODOVIÁRIA LAGOA DO MATO', '#1d4ed8', '#ffffff', 11, 1.2);
      rodSign.position.set(24, 4.9, 96.72);
      rodSign.rotation.y = Math.PI;
      g.add(rodSign);
      mergeStaticGroup(g);
      this.scene.add(g);
      this.registerLod('centro_cearense', 0, 0, g, makeCentroPropsLow(), makeLodEmpty(), 1.5, 'prop');
    }

    // ---- Sertão do Açude DE VERDADE (v3.1): caatinga cearense ----
    // Sem blob verde-água nem árvore-bola: chão seco (cor do
    // terreno), mandacaru, xique-xique, juazeiro, umbuzeiro, capim
    // seco, pedra em escala normal, taipa, cerca, bode e açude no
    // nível do chão com margem úmida. Tudo fundido + culling.
    {
      const g = new THREE.Group();
      const box = (x: number, y: number, z: number, w: number, h: number, d: number, m: THREE.Material) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        mesh.position.set(x, y, z);
        g.add(mesh);
        return mesh;
      };
      const cyl = (x: number, y: number, z: number, r1: number, r2: number, h: number, m: THREE.Material) => {
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r1, r2, h, 8), m);
        mesh.position.set(x, y, z);
        g.add(mesh);
        return mesh;
      };
      const verdeCacto = mat('#3f6d31', 1);
      const verdeCactoClaro = mat('#5f8a44', 1);
      const troncoSeco = mat('#6e5136', 1);
      // Mandacaru: coluna alta com braços e flor branca no topo
      const mandacaru = (x: number, z: number, h: number) => {
        const gy = groundHeightAt(x, z);
        cyl(x, gy + h / 2, z, 0.19, 0.27, h, verdeCacto);
        for (const side of [-1, 1]) {
          cyl(x + side * 0.46, gy + h * 0.64, z, 0.12, 0.15, h * 0.36, verdeCacto);
          const cotovelo = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 6), verdeCacto);
          cotovelo.position.set(x + side * 0.46, gy + h * 0.47, z);
          g.add(cotovelo);
          const bracoH = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.58, 7), verdeCacto);
          bracoH.rotation.z = Math.PI / 2;
          bracoH.position.set(x + side * 0.24, gy + h * 0.47, z);
          g.add(bracoH);
        }
        const flor = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), mat('#f8fafc'));
        flor.position.set(x, gy + h + 0.07, z);
        g.add(flor);
      };
      // Xique-xique: moita baixa de cactos redondos espinhosos
      const xique = (x: number, z: number) => {
        const gy = groundHeightAt(x, z);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * Math.PI * 2;
          const bola = new THREE.Mesh(new THREE.SphereGeometry(0.26 + (i % 3) * 0.08, 9, 7),
            i % 2 ? verdeCacto : verdeCactoClaro);
          bola.position.set(x + Math.cos(a) * 0.4, gy + 0.26, z + Math.sin(a) * 0.4);
          bola.scale.y = 1.3;
          g.add(bola);
        }
      };
      // Juazeiro: tronco retorcido, copa verde-escura (fica verde na seca)
      const juazeiro = (x: number, z: number, esc: number) => {
        const gy = groundHeightAt(x, z);
        const tronco = cyl(x, gy + 1.3 * esc, z, 0.17 * esc, 0.34 * esc, 2.6 * esc, troncoSeco);
        tronco.rotation.z = 0.14;
        for (let i = 0; i < 3; i++) {
          const galho = cyl(x + Math.sin(i * 2.1) * 0.7 * esc, gy + 2.9 * esc, z + Math.cos(i * 2.1) * 0.7 * esc,
            0.07 * esc, 0.12 * esc, 1.7 * esc, troncoSeco);
          galho.rotation.z = Math.sin(i * 2.1) * 0.55;
          galho.rotation.x = Math.cos(i * 2.1) * 0.55;
        }
        for (let i = 0; i < 5; i++) {
          const copa = new THREE.Mesh(new THREE.SphereGeometry((1.35 - i * 0.14) * esc, 8, 6), mat('#33551f', 1));
          copa.position.set(x + Math.sin(i * 1.7) * 1.05 * esc, gy + (3.6 + (i % 2) * 0.55) * esc,
            z + Math.cos(i * 1.7) * 1.05 * esc);
          copa.scale.y = 0.58;
          g.add(copa);
        }
      };
      // Umbuzeiro: tronco curto e grosso, copa larga que dá sombra
      const umbuzeiro = (x: number, z: number) => {
        const gy = groundHeightAt(x, z);
        cyl(x, gy + 0.8, z, 0.42, 0.62, 1.6, mat('#7a5c3e', 1));
        for (let i = 0; i < 6; i++) {
          const copa = new THREE.Mesh(new THREE.SphereGeometry(1.5 - (i % 3) * 0.25, 8, 6), mat('#55763a', 1));
          const a = (i / 6) * Math.PI * 2;
          copa.position.set(x + Math.cos(a) * 1.5, gy + 2.5 + (i % 2) * 0.4, z + Math.sin(a) * 1.5);
          copa.scale.y = 0.5;
          g.add(copa);
        }
      };
      let seed = 18122026;
      const rand = () => {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        return seed / 0x7fffffff;
      };
      const foraDoAcude = (x: number, z: number, folga: number) => {
        const ex = (x - ACUDE_SERTAO.x) / (ACUDE_SERTAO.rx + folga);
        const ez = (z - ACUDE_SERTAO.z) / (ACUDE_SERTAO.rz + folga);
        return ex * ex + ez * ez >= 1;
      };
      // Vegetação da caatinga espalhada, fora de rua/cidade/açude
      for (let i = 0; i < 150; i++) {
        const x = -2100 + rand() * 600;
        const z = -2050 + rand() * 700;
        if (Math.abs(x + 1900) < 15 || Math.abs(z + 1800) < 15) continue;
        if (Math.abs(x + 1820) < 116 && Math.abs(z + 1720) < 100) continue;
        if (!foraDoAcude(x, z, 5)) continue;
        if (SERTAO_TAIPA.some((c) => Math.hypot(x - c.x, z - c.z) < 9)) continue;
        if (Math.abs(x + 1918) < 3 && z < -1590 && z > -1795) continue; // cerca
        const tipo = rand();
        if (tipo < 0.34) mandacaru(x, z, 2.8 + rand() * 1.9);
        else if (tipo < 0.66) xique(x, z);
        else if (tipo < 0.88) juazeiro(x, z, 0.85 + rand() * 0.45);
        else umbuzeiro(x, z);
      }
      // Capim seco ralo: tufos cor de palha pelo chão de terra
      const capimMats = [mat('#c2a15a', 1), mat('#a89a55', 1), mat('#d3b878', 1)];
      for (let i = 0; i < 320; i++) {
        const x = -2080 + rand() * 560;
        const z = -2030 + rand() * 660;
        if (Math.abs(x + 1900) < 9 || Math.abs(z + 1800) < 9) continue;
        if (Math.abs(x + 1820) < 108 && Math.abs(z + 1720) < 92) continue;
        if (!foraDoAcude(x, z, 1)) continue;
        const tufo = new THREE.Mesh(new THREE.ConeGeometry(0.42 + rand() * 0.3, 0.75 + rand() * 0.5, 5),
          capimMats[i % 3]);
        tufo.position.set(x, groundHeightAt(x, z) + 0.24, z);
        tufo.rotation.y = rand() * Math.PI;
        g.add(tufo);
      }
      // Pedras cinza/marrom em escala normal (mesmos pontos da física)
      for (const rock of SERTAO_ROCKS) {
        const pedra = new THREE.Mesh(new THREE.DodecahedronGeometry(rock.r),
          mat(rock.tom < 0.5 ? '#8d8577' : '#96765a', 1));
        pedra.position.set(rock.x, groundHeightAt(rock.x, rock.z) + rock.r * 0.45, rock.z);
        pedra.scale.y = 0.68;
        pedra.rotation.set(rock.rot * 0.4, rock.rot, rock.rot * 0.23);
        g.add(pedra);
      }
      // Casas de taipa: parede de barro com varas, telha e alpendre
      const taipa = (x: number, z: number, rotY: number) => {
        const gy = groundHeightAt(x, z);
        const casa = new THREE.Group();
        const parede = new THREE.Mesh(new THREE.BoxGeometry(6.4, 2.9, 5), mat('#c9a876', 1));
        parede.position.y = 1.45;
        casa.add(parede);
        for (let i = 0; i < 7; i++) {
          const vara = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.7, 0.06), mat('#8a6a42', 1));
          vara.position.set(-2.7 + i * 0.9, 1.4, 2.53);
          casa.add(vara);
        }
        const telhado = new THREE.Mesh(new THREE.ConeGeometry(4.9, 1.9, 4), mat('#a85a38', 1));
        telhado.position.y = 3.85;
        telhado.rotation.y = Math.PI / 4;
        telhado.scale.set(1, 1, 0.82);
        casa.add(telhado);
        const porta = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.05, 0.08), mat('#6b4a2b', 1));
        porta.position.set(-1.4, 1.03, 2.54);
        casa.add(porta);
        const janela = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 0.08), mat('#3a4a56', 0.6));
        janela.position.set(1.5, 1.65, 2.54);
        casa.add(janela);
        for (const px of [-2.8, 0, 2.8]) {
          const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.3, 6), mat('#6b4a2b', 1));
          poste.position.set(px, 1.15, 3.6);
          casa.add(poste);
        }
        const alpendre = new THREE.Mesh(new THREE.BoxGeometry(6.6, 0.1, 1.7), mat('#b06a42', 1));
        alpendre.position.set(0, 2.42, 3.25);
        alpendre.rotation.x = 0.16;
        casa.add(alpendre);
        casa.position.set(x, gy, z);
        casa.rotation.y = rotY;
        g.add(casa);
      };
      for (const casa of SERTAO_TAIPA) taipa(casa.x, casa.z, casa.rotY);
      // Açude de verdade: água no nível do chão, margem de terra
      // úmida escura e areia clara — sem plataforma, sem disco
      {
        const ax = ACUDE_SERTAO.x;
        const az = ACUDE_SERTAO.z;
        const margemAreia = new THREE.Mesh(new THREE.CircleGeometry(1, 30),
          new THREE.MeshStandardMaterial({ color: '#c8a76e', roughness: 1, polygonOffset: true, polygonOffsetFactor: -1 }));
        margemAreia.rotation.x = -Math.PI / 2;
        margemAreia.scale.set(ACUDE_SERTAO.rx + 4.5, ACUDE_SERTAO.rz + 3.5, 1);
        margemAreia.position.set(ax, ACUDE_SERTAO.waterY - 0.14, az);
        g.add(margemAreia);
        const margemUmida = new THREE.Mesh(new THREE.CircleGeometry(1, 30),
          new THREE.MeshStandardMaterial({ color: '#6e5233', roughness: 1, polygonOffset: true, polygonOffsetFactor: -2 }));
        margemUmida.rotation.x = -Math.PI / 2;
        margemUmida.scale.set(ACUDE_SERTAO.rx + 1.8, ACUDE_SERTAO.rz + 1.5, 1);
        margemUmida.position.set(ax, ACUDE_SERTAO.waterY - 0.07, az);
        g.add(margemUmida);
        const agua = new THREE.Mesh(new THREE.CircleGeometry(1, 30),
          new THREE.MeshStandardMaterial({ color: '#2f7d96', roughness: 0.14, metalness: 0.08, polygonOffset: true, polygonOffsetFactor: -4 }));
        agua.rotation.x = -Math.PI / 2;
        agua.scale.set(ACUDE_SERTAO.rx, ACUDE_SERTAO.rz, 1);
        agua.position.set(ax, ACUDE_SERTAO.waterY, az);
        g.add(agua);
        // Placa rústica de madeira, menor, na margem
        const placa = signMesh('AÇUDE DO SERTÃO', '#7a5a38', '#fff7e0', 3.6, 0.72);
        placa.position.set(ax + ACUDE_SERTAO.rx + 4.5, groundHeightAt(ax + ACUDE_SERTAO.rx + 4.5, az + 6) + 1.55, az + 6);
        placa.rotation.y = Math.PI / 2;
        g.add(placa);
        cyl(ax + ACUDE_SERTAO.rx + 4.5, groundHeightAt(ax + ACUDE_SERTAO.rx + 4.5, az + 4.6) + 0.65, az + 4.6, 0.06, 0.07, 1.3, troncoSeco);
        cyl(ax + ACUDE_SERTAO.rx + 4.5, groundHeightAt(ax + ACUDE_SERTAO.rx + 4.5, az + 7.4) + 0.65, az + 7.4, 0.06, 0.07, 1.3, troncoSeco);
        // Juazeiros e mandacarus na margem (sombra de açude)
        juazeiro(ax + 24, az - 17, 1.1);
        juazeiro(ax - 26, az + 14, 0.95);
        mandacaru(ax + 30, az + 12, 3.6);
        xique(ax - 20, az - 20);
      }
      // Cerca de madeira do curral (mourões + varas, com porteira)
      {
        const fx = -1918;
        for (let z = -1596; z >= -1788; z -= 6) {
          if (z < -1684 && z > -1704) continue; // porteira aberta
          const gy = groundHeightAt(fx, z);
          cyl(fx, gy + 0.75, z, 0.09, 0.11, 1.5, mat('#7a5a38', 1));
        }
        for (const [z0, z1] of [[-1596, -1684], [-1704, -1788]] as const) {
          for (const hy of [0.55, 1.05, 1.42]) {
            const gy = groundHeightAt(fx, (z0 + z1) / 2);
            box(fx, gy + hy, (z0 + z1) / 2, 0.09, 0.11, Math.abs(z1 - z0), mat('#8a6a42', 1));
          }
        }
      }
      // Bodes do curral e perto do açude: corpo, cabeça, chifre, perna
      const bode = (x: number, z: number, rotY: number, cor: string) => {
        const gy = groundHeightAt(x, z);
        const b = new THREE.Group();
        const corpo = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.5, 0.42), mat(cor, 1));
        corpo.position.y = 0.68;
        b.add(corpo);
        const cabeca = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.26), mat(cor, 1));
        cabeca.position.set(0.58, 0.92, 0);
        b.add(cabeca);
        for (const side of [-1, 1]) {
          const chifre = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.34, 5), mat('#d8cbb2', 1));
          chifre.position.set(0.46, 1.14, side * 0.1);
          chifre.rotation.z = 0.7;
          b.add(chifre);
          const orelha = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.05, 0.1), mat(cor, 1));
          orelha.position.set(0.5, 1.0, side * 0.2);
          b.add(orelha);
        }
        for (const px of [-0.32, 0.32]) for (const pz of [-0.14, 0.14]) {
          const perna = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.48, 5), mat(cor, 1));
          perna.position.set(px, 0.24, pz);
          b.add(perna);
        }
        const rabo = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.03, 0.3, 5), mat(cor, 1));
        rabo.position.set(-0.48, 0.85, 0);
        rabo.rotation.z = -0.7;
        b.add(rabo);
        b.position.set(x, gy, z);
        b.rotation.y = rotY;
        g.add(b);
      };
      bode(-1932, -1660, 0.6, '#e8e0d0');
      bode(-1938, -1672, 2.4, '#8a6a4a');
      bode(-1928, -1748, -1.2, '#5c4a38');
      bode(-1944, -1538, 1.1, '#e8e0d0');
      bode(-1712, -1588, -0.5, '#a8845c');
      bode(-1943, -1657, 0.9, '#e8e0d0');
      mergeStaticGroup(g);
      this.scene.add(g);
      this.registerLod('sertao_acude', -1920, -1630, g, makeSertaoLow(), makeSertaoBillboard(), 2.3, 'sertao');
    }
  }

  private updateRegionBanner(): void {
    const bairro = bairroAt(this.playerX, this.playerZ);
    const r = regionAt(this.playerX, this.playerZ);
    const name = bairro ? bairro.nome : r ? r.name : '';
    if (name && name !== this.currentRegion) {
      this.currentRegion = name;
      this.showToast(`📍 ${name}`);
      this.voiceSubtitle = { speaker: 'Mapa', text: `Você chegou em ${name}.` };
      this.voiceTimer = 4;
    } else if (!name && this.currentRegion) {
      this.currentRegion = '';
    }
  }

  /** Monta/desmonta pedaços do mundo (300 m) em volta do jogador. */
  private chunkQueue: { key: string; cx: number; cz: number; ring: number }[] = [];

  private registerLod(
    id: string, x: number, z: number,
    near: THREE.Object3D, mid: THREE.Object3D, far: THREE.Object3D,
    scale = 1, category = 'predio'
  ): void {
    this.scene.add(near, mid, far);
    mid.visible = false;
    far.visible = false;
    this.lodEntries.push({ id, x, z, near, mid, far, level: -1, scale, category });
  }

  /**
   * Troca o nível de LOD pela distância, com histerese (não pisca na
   * fronteira) e distância conforme a qualidade Leve/Normal/Bonito.
   * Só liga/desliga visibilidade: NUNCA reconstrói o mundo.
   */
  private updateLod(): void {
    const dist = lodDistancesForTier(this.qualityTier);
    for (const e of this.lodEntries) {
      const d = distance2D(this.playerX, this.playerZ, e.x, e.z);
      const level = lodLevelForDistance(d, e.level, dist, e.scale);
      if (level !== e.level) {
        e.level = level;
        e.near.visible = level === 0;
        e.mid.visible = level === 1;
        e.far.visible = level === 2;
      }
    }
  }

  /**
   * LOD de veículo/NPC/trânsito (v3.2): perto modelo completo, meio
   * low-poly, longe imagem 2D, depois some. Quem o jogador dirige e
   * quem está em cena de prisão/trabalho fica sempre no perto.
   * Roda no ritmo do streaming (0,45 s); a posição dos objetos do
   * meio/longe sincroniza todo frame em syncLodObjects().
   */
  private updateActorLod(): void {
    const tier = this.qualityTier;
    const nearD = tier === 0 ? 30 : tier === 1 ? 40 : 60;
    const midD = tier === 0 ? 82 : tier === 1 ? 115 : 170;
    const farD = tier === 0 ? 170 : tier === 1 ? 240 : 360;
    const levelOf = (d: number, prev: number, mult = 1): number => {
      // Mesma histerese dos prédios, em escala de pessoa/veículo
      return lodLevelForDistance(d, prev,
        { near: nearD * mult, mid: midD * mult, far: farD * mult });
    };
    for (const v of this.vehicles) {
      if (!v.lodLow || !v.lodFar) continue;
      const d = distance2D(this.playerX, this.playerZ, v.state.x, v.state.z);
      const big = v.state.kind === 'aviao' || v.state.kind === 'helicoptero'
        || v.state.kind === 'caminhao_lixo' || v.state.kind === 'van_onibus';
      const level = v === this.currentVehicle || v.state.occupiedByPlayer
        ? 0 : levelOf(d, v.lodLevel ?? -1, big ? 1.9 : 1.25);
      v.lodLevel = level;
      v.group.visible = level === 0;
      v.lodLow.visible = level === 1;
      v.lodFar.visible = level === 2;
    }
    for (const c of this.trafficCars) {
      if (!c.lodLow || !c.lodFar) continue;
      if (!c.active) {
        c.group.visible = false;
        c.lodLow.visible = false;
        c.lodFar.visible = false;
        continue;
      }
      const d = distance2D(this.playerX, this.playerZ, c.group.position.x, c.group.position.z);
      const level = levelOf(d, c.lodLevel ?? -1, 1.25);
      c.lodLevel = level;
      c.group.visible = level === 0;
      c.lodLow.visible = level === 1;
      c.lodFar.visible = level === 2;
    }
    for (const node of this.npcs) {
      if (!node.lodLow || !node.lodFar) continue;
      const n = node.state;
      const d = distance2D(this.playerX, this.playerZ, n.x, n.z);
      const emCena = Boolean(node.arrestControlled || node.jobTag || n.inVehicleId
        || (n.exitAnimTimer && n.exitAnimTimer > 0));
      const level = emCena ? 0 : levelOf(d, node.lodLevel ?? -1);
      node.lodLevel = level;
      if (level === 0) {
        // Perto: rig completo (a visibilidade fina continua no streaming)
        if (!n.inVehicleId) node.rig.group.visible = true;
        node.lodLow.visible = false;
        node.lodFar.visible = false;
      } else {
        node.rig.group.visible = false;
        node.lodLow.visible = level === 1;
        node.lodFar.visible = level === 2;
      }
    }
    this.syncLodObjects();
  }

  /** Cria os objetos de LOD (meio/longe) de quem ainda não tem. */
  private attachActorLod(): void {
    for (const v of this.vehicles) {
      if (v.lodLow) continue;
      v.lodLow = makeVehicleLow(v.state.kind, v.state.color);
      v.lodFar = makeVehicleBillboard(v.state.kind, v.state.color);
      v.lodLow.visible = false;
      v.lodFar.visible = false;
      v.lodLevel = -1;
      this.scene.add(v.lodLow, v.lodFar);
    }
    for (const c of this.trafficCars) {
      if (c.lodLow) continue;
      c.lodLow = makeVehicleLow(c.kind,
        c.kind === 'policia' ? '#1e293b' : c.kind === 'ambulancia' ? '#f8fafc'
          : c.kind === 'taxi' ? '#facc15' : c.kind === 'moto' ? '#b03a30' : '#c8ccd2');
      c.lodFar = makeVehicleBillboard(c.kind,
        c.kind === 'policia' ? '#1e293b' : c.kind === 'ambulancia' ? '#f8fafc'
          : c.kind === 'taxi' ? '#facc15' : c.kind === 'moto' ? '#b03a30' : '#c8ccd2');
      c.lodLow.visible = false;
      c.lodFar.visible = false;
      c.lodLevel = -1;
      this.scene.add(c.lodLow, c.lodFar);
    }
    for (const node of this.npcs) {
      if (node.lodLow) continue;
      node.lodLow = makeNpcLow(node.state.shirtColor, node.state.pantsColor, node.state.skinTone);
      node.lodFar = makeNpcBillboard(node.state.shirtColor);
      if (node.scale) {
        node.lodLow.scale.setScalar(node.scale);
        node.lodFar.scale.multiplyScalar(node.scale);
      }
      node.lodLow.visible = false;
      node.lodFar.visible = false;
      node.lodLevel = -1;
      this.scene.add(node.lodLow, node.lodFar);
    }
  }

  /** Posição/rotação dos objetos meio/longe acompanha o dono todo frame. */
  private syncLodObjects(): void {
    for (const v of this.vehicles) {
      if (v.lodLow && v.lodFar && v.lodLevel !== undefined && v.lodLevel >= 0) {
        v.group.visible = v.lodLevel === 0;
        v.lodLow.visible = v.lodLevel === 1;
        v.lodFar.visible = v.lodLevel === 2;
      }
      if (v.lodLevel === 1 && v.lodLow) {
        v.lodLow.position.copy(v.group.position);
        v.lodLow.rotation.copy(v.group.rotation);
      } else if (v.lodLevel === 2 && v.lodFar) {
        v.lodFar.position.set(v.state.x, v.state.y, v.state.z);
      }
    }
    for (const c of this.trafficCars) {
      if (c.lodLow && c.lodFar && c.lodLevel !== undefined && c.lodLevel >= 0) {
        c.group.visible = c.active && c.lodLevel === 0;
        c.lodLow.visible = c.active && c.lodLevel === 1;
        c.lodFar.visible = c.active && c.lodLevel === 2;
      }
      if (c.lodLevel === 1 && c.lodLow) {
        c.lodLow.position.copy(c.group.position);
        c.lodLow.rotation.copy(c.group.rotation);
      } else if (c.lodLevel === 2 && c.lodFar) {
        c.lodFar.position.copy(c.group.position);
      }
    }
    for (const node of this.npcs) {
      if (node.lodLow && node.lodFar && node.lodLevel !== undefined && node.lodLevel >= 0) {
        node.rig.group.visible = node.lodLevel === 0 && !node.state.inVehicleId;
        node.lodLow.visible = node.lodLevel === 1;
        node.lodFar.visible = node.lodLevel === 2;
      }
      if (node.lodLevel === 1 && node.lodLow) {
        node.lodLow.position.set(node.state.x,
          groundHeightAt(node.state.x, node.state.z), node.state.z);
        node.lodLow.rotation.y = node.state.yaw;
      } else if (node.lodLevel === 2 && node.lodFar) {
        node.lodFar.position.set(node.state.x,
          groundHeightAt(node.state.x, node.state.z), node.state.z);
      }
    }
  }

  private updateWorldStreaming(force: boolean): void {
    // TUDO FIXO (17/12 19:28): pedaço que só muda de anel/nível NÃO
    // sai de cena antes do substituto ficar pronto — era isso que
    // abria buraco no terreno dirigindo e mostrava a água do oceano
    // embaixo da grama ("pisca no mapa"). Só remove quem ficou fora
    // do alcance; a troca é feita com o novo já montado.
    const existing = new Map([...this.chunks.entries()].map(([k, e]) => [k, e.level]));
    const plan = planChunkStreaming(this.playerX, this.playerZ, existing, force ? 999 : 3);
    const disposeChunk = (group: THREE.Group) => {
      this.scene.remove(group);
      group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        // geometria própria do pedaço (terreno/rio/estrada) é descartada;
        // instanciada/compartilhada (vegetação real) fica
        if (mesh.geometry && !(mesh as THREE.InstancedMesh).isInstancedMesh) {
          mesh.geometry.dispose();
        }
      });
    };
    for (const key of plan.remove) {
      const entry = this.chunks.get(key);
      if (entry) disposeChunk(entry.group);
      this.chunks.delete(key);
    }
    // Fila: monta poucos pedaços por vez (teleporte/forçado monta tudo),
    // pra não travar o frame quando cruza a fronteira do chunk. Quem
    // está na fila continua visível no nível antigo (plan.keepVisible).
    this.chunkQueue = plan.queue;
    for (const { key, cx, cz, ring } of plan.build) {
      const group = this.buildChunk(cx, cz, ring);
      this.scene.add(group);
      const old = this.chunks.get(key);
      this.chunks.set(key, { group, level: ring });
      if (old) disposeChunk(old.group);
    }
    // LOD COMPLETO (v3.2): prédio, favela, sertão, praia, props,
    // veículo, trânsito e NPC — perto/meio/longe com histerese.
    this.updateLod();
    this.updateActorLod();
    // Sombra acompanha o jogador (não fica presa na Vila Brasil)
    if (this.sunLight) {
      const sx = Math.round(this.playerX / 8) * 8;
      const sz = Math.round(this.playerZ / 8) * 8;
      this.sunLight.position.set(sx + 65, 95, sz + 55);
      this.sunLight.target.position.set(sx, 0, sz);
    }
    void force;
  }

  private buildChunk(cx: number, cz: number, level: number): THREE.Group {
    const CH = 300;
    const x0 = cx * CH - 3000;
    const z0 = cz * CH - 3000;
    const group = new THREE.Group();
    // Terreno com cor por bioma
    const seg = TERRAIN_SEG; // malha = física (bilinear dos vértices)
    const geo = new THREE.PlaneGeometry(CH, CH, seg, seg);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const palette: Record<string, THREE.Color> = {
      cidade: new THREE.Color('#5d8f4a'),
      campo: new THREE.Color('#558f42'),
      caatinga: new THREE.Color('#b98a52'),
      serra: new THREE.Color('#3d7a44'),
      floresta: new THREE.Color('#3f8a4c'),
      praia: new THREE.Color('#f0d896'),
      rio: new THREE.Color('#a08a58'),
    };
    // Chão seco da caatinga: terra avermelhada <-> areia seca
    const terraVermelha = new THREE.Color('#8a5527');
    const areiaSeca = new THREE.Color('#bd9254');
    const capimSeco = new THREE.Color('#a89a55');
    const tmpC = new THREE.Color();
    const dryC = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const wx = x0 + CH / 2 + pos.getX(i);
      const wz = z0 + CH / 2 + pos.getZ(i);
      // Vértice = mesma função da física (terrainVertexHeightAt):
      // o chão desenhado e o chão pisado são o mesmo, sem atravessar.
      pos.setY(i, terrainVertexHeightAt(wx, wz));
      tmpC.copy(wx > 1925 && wz > 1100 ? palette.praia : palette[biomeAt(wx, wz)]);
      // Transição cidade -> sertão: a grama vai secando aos poucos,
      // com manchas de terra/areia/capim (sem corte, sem piscar)
      const dry = sertaoDryness(wx, wz);
      if (dry > 0.01) {
        const mancha = 0.5 + 0.5 * Math.sin(wx * 0.021 + Math.sin(wz * 0.017) * 2.4)
          * Math.cos(wz * 0.019 + Math.sin(wx * 0.013) * 2.1);
        dryC.copy(terraVermelha).lerp(areiaSeca, mancha);
        if (mancha > 0.72) dryC.lerp(capimSeco, (mancha - 0.72) * 1.6);
        tmpC.lerp(dryC, dry);
      }
      colors[i * 3] = tmpC.r;
      colors[i * 3 + 1] = tmpC.g;
      colors[i * 3 + 2] = tmpC.b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const tuv = geo.attributes.uv;
    for (let i = 0; i < tuv.count; i++) tuv.setXY(i, tuv.getX(i) * 46, tuv.getY(i) * 46);
    geo.computeVertexNormals();
    const terrain = new THREE.Mesh(geo, GameEngine.terrainMat);
    terrain.position.set(x0 + CH / 2, 0, z0 + CH / 2);
    terrain.receiveShadow = true;
    terrain.userData.ownGeo = true;
    group.add(terrain);
    // Água do rio neste pedaço
    if (z0 < RIVER.z1 && z0 + CH > RIVER.z0) {
      const riverMat = this.riverWaterMat();
      const water = new THREE.Mesh(
        new THREE.PlaneGeometry(CH, RIVER.z1 - RIVER.z0, 24, 6),
        riverMat
      );
      water.rotation.x = -Math.PI / 2;
      water.userData.ownGeo = true;
      water.position.set(x0 + CH / 2, -0.35, (RIVER.z0 + RIVER.z1) / 2);
      group.add(water);
    }
    // Rodovias que cruzam o pedaço (+ ponte sobre o rio)
    const roadMat = GameEngine.chunkRoadMat;
    for (const h of HIGHWAYS) {
      const horizontal = h.z1 === h.z2;
      if (horizontal) {
        if (h.z1 < z0 - 8 || h.z1 > z0 + CH + 8) continue;
        const a = Math.max(x0, Math.min(h.x1, h.x2));
        const b = Math.min(x0 + CH, Math.max(h.x1, h.x2));
        if (b - a < 2) continue;
        const road = new THREE.Mesh(
          scaleBoxUvRotated(new THREE.BoxGeometry(b - a, 0.07, 13), (b - a) / 14, 1.15), roadMat);
        road.position.set((a + b) / 2, 0.02, h.z1);
        road.receiveShadow = true;
        group.add(road);
        const marksH = new THREE.Group();
        for (let mx = a + 3; mx < b - 2; mx += 6) {
          const dash = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.02, 0.16), GameEngine.roadMarkMat);
          dash.position.set(mx, 0.085, h.z1);
          marksH.add(dash);
        }
        mergeStaticGroup(marksH);
        group.add(marksH);
      } else {
        if (h.x1 < x0 - 8 || h.x1 > x0 + CH + 8) continue;
        const a = Math.max(z0, Math.min(h.z1, h.z2));
        const b = Math.min(z0 + CH, Math.max(h.z1, h.z2));
        if (b - a < 2) continue;
        const road = new THREE.Mesh(
          scaleBoxUv(new THREE.BoxGeometry(13, 0.07, b - a), 1.15, (b - a) / 14), roadMat);
        road.position.set(h.x1, 0.02, (a + b) / 2);
        road.receiveShadow = true;
        group.add(road);
        const marksV = new THREE.Group();
        for (let mz = a + 3; mz < b - 2; mz += 6) {
          const dash = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.02, 2.4), GameEngine.roadMarkMat);
          dash.position.set(h.x1, 0.085, mz);
          marksV.add(dash);
        }
        mergeStaticGroup(marksV);
        group.add(marksV);
        // Ponte onde cruza o rio
        if (RIVER.bridgesX.includes(h.x1) && z0 < RIVER.z1 + 40 && z0 + CH > RIVER.z0 - 40) {
          const deck = new THREE.Mesh(
            scaleBoxUv(new THREE.BoxGeometry(15, 0.5, RIVER.z1 - RIVER.z0 + 70), 1.25, (RIVER.z1 - RIVER.z0 + 70) / 14), roadMat);
          deck.position.set(h.x1, 0.12, (RIVER.z0 + RIVER.z1) / 2);
          group.add(deck);
          for (const side of [-7.2, 7.2]) {
            const rail = new THREE.Mesh(
              new THREE.BoxGeometry(0.35, 0.9, RIVER.z1 - RIVER.z0 + 70),
              GameEngine.chunkRailMat
            );
            rail.position.set(h.x1 + side, 0.8, (RIVER.z0 + RIVER.z1) / 2);
            group.add(rail);
          }
        }
      }
    }
    // Vegetação por nível de LOD do pedaço:
    // 0 (perto) modelo real, 1 (meio) low poly, 2 (longe) imagem 2D cruzada
    let seed = (cx * 73856093) ^ (cz * 19349663);
    const rand = () => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed / 0x7fffffff;
    };
    // Mesma geração determinística da física: o que desenha é o
    // que bloqueia (sertão sem árvore-bola, sem nada no açude)
    const spots = vegetationSpots(cx, cz);
    const trees = spots.filter((s) => s.biome !== 'caatinga' && s.biome !== 'praia');
    const cactus = spots.filter((s) => s.biome === 'caatinga');
    const palms = spots.filter((s) => s.biome === 'praia');
    const dummy = new THREE.Object3D();
    const addInstanced = (
      list: { x: number; z: number }[],
      geoI: THREE.BufferGeometry,
      mat: THREE.Material,
      yOff: number,
      sMin: number,
      sMax: number
    ) => {
      if (!list.length) return;
      const inst = new THREE.InstancedMesh(geoI, mat, list.length);
      list.forEach((s, i) => {
        const sc = sMin + rand() * (sMax - sMin);
        dummy.position.set(s.x, groundHeightAt(s.x, s.z) + yOff * sc, s.z);
        dummy.scale.setScalar(sc);
        dummy.rotation.y = rand() * Math.PI * 2;
        dummy.updateMatrix();
        inst.setMatrixAt(i, dummy.matrix);
      });
      inst.castShadow = !this.isSoftwareGl;
      group.add(inst);
    };
    if (level >= 2) {
      // LONGE: impostores 2D (planos cruzados com textura desenhada)
      const imp = (list: { x: number; z: number }[], kind: 'tree' | 'palm' | 'cactus', w: number, h: number) => {
        if (!list.length) return;
        const inst = new THREE.InstancedMesh(vegImpostorGeometry(), vegImpostorMaterial(kind), list.length);
        list.forEach((sp, i) => {
          const sc = 0.85 + rand() * 0.5;
          dummy.position.set(sp.x, groundHeightAt(sp.x, sp.z), sp.z);
          dummy.scale.set(w * sc, h * sc, w * sc);
          dummy.rotation.y = rand() * Math.PI;
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);
        });
        group.add(inst);
      };
      imp(trees, 'tree', 7.5, 9);
      imp(palms, 'palm', 7, 9.5);
      imp(cactus, 'cactus', 3.2, 4.2);
      return group;
    }
    // Árvores/palmeiras REAIS (Kenney Nature Kit) entram via instancing das
    // malhas do modelo quando carregam; até lá, tronco/copa instanciados.
    // No nível 1 (meio) fica o low poly tronco+copa mesmo com modelo real.
    const veg = level === 0 ? GameEngine.vegAssets : null;
    if (veg) {
      addInstanced(trees, veg.treeGeo, veg.treeMat, 0, 3.4, 5.2);
      addInstanced(palms, veg.palmGeo, veg.palmMat, 0, 3.8, 5.4);
      addInstanced(spots.filter((sp) => sp.biome !== 'caatinga').slice(0, 14), veg.rockGeo, veg.rockMat, 0, 1.2, 2.6);
    } else {
      addInstanced(trees, GameEngine.trunkGeo, GameEngine.trunkMat, 1.3, 0.8, 1.5);
      addInstanced(trees, GameEngine.canopyGeo, GameEngine.canopyMat, 3.6, 0.8, 1.5);
      addInstanced(palms, GameEngine.palmTrunkGeo, GameEngine.palmTrunkMat, 2.1, 0.8, 1.3);
      addInstanced(palms, GameEngine.palmTopGeo, GameEngine.palmTopMat, 4.5, 0.8, 1.3);
      addInstanced(spots.filter((sp) => sp.biome !== 'caatinga').slice(0, 14), GameEngine.rockGeo, GameEngine.rockMat, 0.4, 0.6, 1.8);
    }
    addInstanced(cactus, GameEngine.cactusGeo, GameEngine.cactusMat, 0, 0.75, 1.35);
    return group;
  }

  private buildWorld(): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    if (!GameEngine.terrainMat.map) {
      GameEngine.terrainMat.map = createGroundTexture(maxAniso);
      GameEngine.terrainMat.needsUpdate = true;
    }
    // Rodovia = MESMO asfalto liso da cidade/Morro (nunca troca de tipo)
    GameEngine.chunkRoadMat = smoothAsphaltMaterial(maxAniso);

    // Oceano realista leve: shader com normal procedural, brilho do sol,
    // transparência azul-esverdeada (sem textura pesada pro Moto G9)
    const oceanMat = makeWaterMaterial('#0b5e84', '#2fbfae');
    this.waterMats.push(oceanMat);
    const ocean = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000, 48, 48), oceanMat);
    ocean.rotation.x = -Math.PI / 2;
    ocean.position.set(0, -0.55, 0);
    this.scene.add(ocean);
    this.buildStreetProps(maxAniso);
    this.buildBeach(maxAniso);
    this.buildHouseSigns(maxAniso);
    this.buildRain();

    // Urban Sidewalk Plaza Pad
    const sidewalkTex = createSidewalkTexture(maxAniso);
    const plaza = new THREE.Mesh(
      new THREE.BoxGeometry(230, 1.2, 198),
      new THREE.MeshStandardMaterial({ map: sidewalkTex, roughness: 0.85 })
    );
    plaza.position.set(0, -0.56, 5);
    plaza.receiveShadow = true;
    this.scene.add(plaza);

    // ASFALTO LISO ÚNICO (19:40): um material só em toda rua/avenida,
    // topo fixo em 0,10 (praça em 0,04) — cruzamento sobreposto usa o
    // MESMO material, então não pisca nem troca de chão. Faixa é
    // decalque fino fundido por cima, não textura trocando.
    const roadMat = smoothAsphaltMaterial(maxAniso);
    for (const rx of ROAD_COORDS) {
      const roadNS = new THREE.Mesh(
        scaleBoxUv(new THREE.BoxGeometry(11, 0.08, 196), 11 / 6, 196 / 6), roadMat);
      roadNS.position.set(rx, 0.06, 5);
      roadNS.receiveShadow = true;
      this.scene.add(roadNS);
    }
    for (const rz of ROAD_COORDS) {
      // Segmentos fora das bandas NS: cruzamento com UM asfalto só
      // (dois topos idênticos a 0,10 = z-fighting/piscar no cruzamento)
      for (const [a, b] of [[-112, -65.5], [-54.5, -5.5], [5.5, 54.5], [65.5, 112]] as const) {
        const len = b - a;
        const roadEW = new THREE.Mesh(
          scaleBoxUvRotated(new THREE.BoxGeometry(len, 0.08, 11), len / 6, 11 / 6), roadMat);
        roadEW.position.set((a + b) / 2, 0.06, rz);
        roadEW.receiveShadow = true;
        this.scene.add(roadEW);
      }
    }
    {
      // Faixas: dupla amarela na avenida central, tracejado nas demais
      const marks = new THREE.Group();
      const yellow = new THREE.MeshStandardMaterial({ color: '#b98f3a', roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -3 });
      const dash = (x: number, z: number, w: number, d: number) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), yellow);
        m.position.set(x, 0.125, z);
        marks.add(m);
      };
      for (const rx of ROAD_COORDS) {
        if (rx === 0) { dash(-0.35, 5, 0.16, 196); dash(0.35, 5, 0.16, 196); }
        else for (let z = -88; z <= 98; z += 6) dash(rx, z, 0.16, 2.4);
      }
      for (const rz of ROAD_COORDS) {
        if (rz === 0) { dash(0, -0.35, 224, 0.16); dash(0, 0.35, 224, 0.16); }
        else for (let x = -104; x <= 104; x += 6) dash(x, rz, 2.4, 0.16);
      }
      mergeStaticGroup(marks);
      this.scene.add(marks);
    }

    // CALÇADA BRASILEIRA ELEVADA (v2.7, pedido do Gilberto): faixa
    // de 2,5 m dos dois lados de cada rua, topo 0,16 (meio-fio de
    // 6 cm sobre o asfalto 0,10), piso quadriculado de concreto,
    // esquina livre pra rampa/faixa. Física = mesmo topo (0,16).
    {
      const walkMat = new THREE.MeshStandardMaterial({
        map: createSidewalkTexture(maxAniso), roughness: 0.9,
      });
      const curbEdgeMat = new THREE.MeshStandardMaterial({
        map: createConcreteTexture(maxAniso), color: '#b7ae9c', roughness: 0.92,
      });
      const gWalk = new THREE.Group();
      const strip = (x: number, z: number, w: number, d: number) => {
        const m = new THREE.Mesh(
          scaleBoxUv(new THREE.BoxGeometry(w, 0.24, d), w / 2.5, d / 2.5), walkMat);
        m.position.set(x, 0.04, z); // topo 0,16
        m.receiveShadow = true;
        gWalk.add(m);
        // guia/meio-fio na borda da rua (face do degrau)
        const vertical = d > w;
        const edge = new THREE.Mesh(
          new THREE.BoxGeometry(vertical ? 0.3 : w, 0.26, vertical ? d : 0.3), curbEdgeMat);
        const ex = vertical ? x + (x > 0 && ROAD_COORDS.some((r) => Math.abs(x - 6.75 - r) < 0.1) ? -1.1 : 1.1) : x;
        const ez = vertical ? z : z + (ROAD_COORDS.some((r) => Math.abs(z - 6.75 - r) < 0.1) ? -1.1 : 1.1);
        edge.position.set(vertical ? ex : x, 0.005, vertical ? z : ez); // topo 0,135 < calçada 0,16
        gWalk.add(edge);
      };
      const spansZ: [number, number][] = [[-93, -68], [-52, -8], [8, 52], [68, 103]];
      const spansX: [number, number][] = [[-112, -68], [-52, -8], [8, 52], [68, 112]];
      for (const r of ROAD_COORDS) {
        for (const side of [-6.75, 6.75]) {
          for (const [a, b] of spansZ) strip(r + side, (a + b) / 2, 2.5, b - a);
          for (const [a, b] of spansX) strip((a + b) / 2, r + side, b - a, 2.5);
        }
      }
      mergeStaticGroup(gWalk);
      this.scene.add(gWalk);
    }

    // Meio-fio, faixa de pedestre, rampa com piso tátil, bueiro e sarjeta
    // (design de rua brasileira; tudo fundido num grupo só)
    {
      const g = new THREE.Group();
      const curbMat = new THREE.MeshStandardMaterial({
        map: createConcreteTexture(maxAniso), color: '#cfc8b8', roughness: 0.9,
      });
      const curbYellow = new THREE.MeshStandardMaterial({ color: '#a8893a', roughness: 0.85 });
      const gutterMat = new THREE.MeshStandardMaterial({ color: '#4a463f', roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
      const crossMat = new THREE.MeshStandardMaterial({
        map: createCrosswalkTexture(maxAniso), transparent: true, roughness: 0.85,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      });
      const tactileMat = new THREE.MeshStandardMaterial({
        map: createTactileTexture(maxAniso), roughness: 0.85,
      });
      const manholeMat = new THREE.MeshStandardMaterial({
        map: createManholeTexture(maxAniso), transparent: true, roughness: 0.8,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      });
      const bx = (x: number, y: number, z: number, w: number, h: number, d: number, m: THREE.Material) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        mesh.position.set(x, y, z);
        mesh.receiveShadow = true;
        g.add(mesh);
        return mesh;
      };
      const flat = (x: number, y: number, z: number, w: number, d: number, m: THREE.Material, rotY = 0) => {
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m);
        mesh.rotation.x = -Math.PI / 2;
        mesh.rotation.z = rotY;
        mesh.position.set(x, y, z);
        mesh.receiveShadow = true;
        g.add(mesh);
        return mesh;
      };
      // Trechos de meio-fio entre cruzamentos (não fecha a esquina)
      const spans: [number, number][] = [[-92, -68], [-52, -8], [8, 52], [68, 100]];
      for (const rx of ROAD_COORDS) {
        for (const side of [-5.85, 5.85]) {
          for (const [a, b] of spans) {
            bx(rx + side, 0.01, (a + b) / 2, 0.55, 0.24, b - a, curbMat); // topo 0,13
            bx(rx + side * 0.93, 0.105, (a + b) / 2, 0.5, 0.03, b - a, gutterMat);
          }
          // Meio-fio amarelo perto das esquinas
          for (const rz of ROAD_COORDS) {
            bx(rx + side, 0.055, rz - 9.5, 0.57, 0.25, 5, curbYellow); // topo 0,18
            bx(rx + side, 0.055, rz + 9.5, 0.57, 0.25, 5, curbYellow);
          }
        }
      }
      const spansX: [number, number][] = [[-108, -68], [-52, -8], [8, 52], [68, 108]];
      for (const rz of ROAD_COORDS) {
        for (const side of [-5.85, 5.85]) {
          for (const [a, b] of spansX) {
            bx((a + b) / 2, 0.01, rz + side, b - a, 0.24, 0.55, curbMat); // topo 0,13
            bx((a + b) / 2, 0.105, rz + side * 0.93, b - a, 0.03, 0.5, gutterMat);
          }
        }
      }
      // Faixas de pedestre + rampas com piso tátil nos cruzamentos
      for (const rx of ROAD_COORDS) {
        for (const rz of ROAD_COORDS) {
          for (const sgn of [-1, 1]) {
            flat(rx, 0.135, rz + sgn * 9.2, 9.6, 3.4, crossMat);
            flat(rx + sgn * 9.2, 0.135, rz, 3.4, 9.6, crossMat, Math.PI / 2);
            for (const side of [-1, 1]) {
              const ramp = bx(rx + side * 6.15, 0.07, rz + sgn * 9.2, 1.5, 0.16, 3.2, curbMat);
              ramp.rotation.z = side * 0.16;
              flat(rx + side * 6.7, 0.16, rz + sgn * 9.2, 0.9, 2.6, tactileMat);
              const ramp2 = bx(rx + sgn * 9.2, 0.07, rz + side * 6.15, 3.2, 0.16, 1.5, curbMat);
              ramp2.rotation.x = -side * 0.16;
              flat(rx + sgn * 9.2, 0.16, rz + side * 6.7, 2.6, 0.9, tactileMat);
            }
          }
        }
      }
      // Linha de retenção + seta no asfalto nas aproximações com
      // semáforo (cruzamento central e avenida x=0 em z=±60): pintura
      // gasta, polygonOffset pra não cintilar com o asfalto.
      const stopMat = new THREE.MeshStandardMaterial({
        color: '#d8d2c0', roughness: 0.9, transparent: true, opacity: 0.72,
        polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      });
      const arrowMat = new THREE.MeshStandardMaterial({
        map: createRoadArrowTexture(maxAniso), transparent: true,
        roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
        depthWrite: false,
      });
      const approach = (axis: 'x' | 'z', road: number, cross: number, dir: 1 | -1) => {
        const lane = road + trafficLaneOffset(axis, dir, 5.5);
        const stopPos = cross - dir * 11.6;
        const arrowPos = cross - dir * 17.5;
        if (axis === 'z') {
          flat(lane, 0.14, stopPos, 4.6, 0.42, stopMat);
          const ar = flat(lane, 0.145, arrowPos, 1.7, 3.6, arrowMat);
          ar.rotation.z = dir > 0 ? Math.PI : 0;
        } else {
          flat(stopPos, 0.14, lane, 0.42, 4.6, stopMat);
          const ar = flat(arrowPos, 0.145, lane, 1.7, 3.6, arrowMat);
          ar.rotation.z = dir > 0 ? -Math.PI / 2 : Math.PI / 2;
        }
      };
      for (const dir of [1, -1] as const) {
        approach('z', 0, 0, dir);
        approach('x', 0, 0, dir);
        approach('z', 0, -60, dir);
        approach('z', 0, 60, dir);
        approach('x', -60, 0, dir);
        approach('x', 60, 0, dir);
      }
      // Bueiros/tampas de esgoto e bocas de lobo na sarjeta
      let mhSeed = 171250;
      const mhRand = () => {
        mhSeed = (mhSeed * 1103515245 + 12345) & 0x7fffffff;
        return mhSeed / 0x7fffffff;
      };
      for (const rx of ROAD_COORDS) {
        for (let z = -84; z <= 92; z += 24) {
          flat(rx + (mhRand() > 0.5 ? 2.6 : -2.6), 0.11, z + mhRand() * 6, 1.15, 1.15, manholeMat);
          bx(rx + 5.15, 0.05, z + 9, 0.85, 0.05, 1.5, gutterMat);
        }
      }
      for (const rz of ROAD_COORDS) {
        for (let x = -96; x <= 96; x += 28) {
          flat(x + mhRand() * 6, 0.11, rz + (mhRand() > 0.5 ? 2.6 : -2.6), 1.15, 1.15, manholeMat);
        }
      }
      mergeStaticGroup(g);
      this.scene.add(g);
    }

    // Named Brazilian City Buildings (o bairro da favela é construído à parte)
    for (const loc of WORLD_LOCATIONS) {
      if (loc.id === 'morro_esperanca') continue;
      const built = createBuildingGroup(loc, maxAniso);
      this.buildingGroups.set(loc.id, built.group);
      if (built.cellGate) this.prisonGate = built.cellGate;
      if (built.door) {
        built.door.left.userData.keep = true; // porta abre: fora da fusão
        built.door.right.userData.keep = true;
        this.shopDoors.push({ loc, door: built.door, open: 0 });
      }
      // OTIMIZAÇÃO: prédio estático fundido (era ~50 meshes por prédio)
      mergeVertexColorGroup(built.group);
      mergeStaticGroup(built.group);
      const lodScale = Math.max(0.7, Math.min(1.75,
        Math.max(loc.width, loc.depth, loc.height) / 21));
      this.registerLod(loc.id, loc.x, loc.z, built.group,
        makeBuildingLow(loc), makeBuildingBillboard(loc), lodScale, 'predio');
    }
    this.buildRegionPadsAndSigns(maxAniso);
    this.buildMundoCearense(maxAniso);
    const favelaGroup = this.buildFavela(maxAniso);
    this.registerLod('morro_esperanca', 190, -35, favelaGroup,
      makeFavelaLow(), makeFavelaBillboard(), 1.55, 'favela');
    this.buildMiniFavelas(maxAniso);
    this.updateWorldStreaming(true);


    // Mirante Cristo / Serra Landmark on North Hill (visible from spawn!)
    const mirante = createMiranteLandmark();
    mirante.position.set(0, groundHeightAt(0, -135) - 0.5, -135);
    this.registerLod('mirante', 0, -135, mirante,
      makeMiranteLow(0, -135), makeLodEmpty(), 1.2, 'prop');

    // Palm Trees (Instanced-style grouped placement along avenues & coast)
    const palmSpots: [number, number][] = [
      [-8, -8],
      [8, -8],
      [-8, 8],
      [8, 8],
      [-52, -8],
      [52, -8],
      [-52, 8],
      [52, 8],
      [-8, -52],
      [8, -52],
      [-8, 52],
      [8, 52],
      [-35, 98],
      [-15, 98],
      [15, 98],
      [35, 98],
      [55, 98],
      [-55, 98],
    ];
    palmSpots.forEach(([px, pz], i) => {
      const palm = createPalmTreeGroup();
      palm.position.set(px, groundHeightAt(px, pz), pz);
      palm.scale.setScalar(0.9 + ((Math.abs(px + pz) % 5) * 0.06));
      // Meio: coqueiro impostor 2D cruzado; longe: some na névoa
      const mid = new THREE.Mesh(vegImpostorGeometry(), vegImpostorMaterial('palm'));
      mid.position.set(px, groundHeightAt(px, pz), pz);
      mid.scale.set(7, 9.5, 7);
      this.registerLod(`palmeira_${i}`, px, pz, palm, mid, makeLodEmpty(), 0.8, 'vegetacao');
    });

    // Mission & GPS Waypoint Beacons
    this.missionBeacon = this.createWaypointBeacon('#facc15');
    this.scene.add(this.missionBeacon);

    this.gpsBeacon = this.createWaypointBeacon('#06b6d4');
    this.gpsBeacon.visible = false;
    this.scene.add(this.gpsBeacon);

    this.jobBeacon = this.createWaypointBeacon('#f97316');
    this.jobBeacon.scale.setScalar(0.72);
    this.jobBeacon.visible = false;
    this.scene.add(this.jobBeacon);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }
  }

  /**
   * AS 19 MINI-FAVELAS (total 20 com o Morro da Esperança): estilo
   * da foto do Gilberto, SEM placa na entrada, barricada,
   * plataforma sólida assentada, LOD agressivo (perto detalhado
   * fundido, meio blocos, longe billboard) pro Moto G9.
   */
  private buildMiniFavelas(maxAniso: number): void {
    const wallMats = new Map<string, THREE.MeshStandardMaterial>();
    const wallMat = (style: 'tijolo' | 'bloco' | 'reboco', seed: number) => {
      const key = `${style}|${seed % 4}`;
      let m = wallMats.get(key);
      if (!m) {
        m = new THREE.MeshStandardMaterial({
          map: createFavelaWallTexture(style, maxAniso, seed), roughness: 0.95,
        });
        wallMats.set(key, m);
      }
      return m;
    };
    const concrete = new THREE.MeshStandardMaterial({
      map: createConcreteTexture(maxAniso), color: '#a89c88', roughness: 0.95,
    });
    const lajeMat = new THREE.MeshStandardMaterial({
      map: createConcreteTexture(maxAniso), color: '#9d9484', roughness: 0.95,
    });
    const zincoMat = new THREE.MeshStandardMaterial({
      map: createRoofTexture('zinco', maxAniso), color: '#b9bcbe', roughness: 0.8,
    });
    const tankMat = new THREE.MeshStandardMaterial({ color: '#1d6fd1', roughness: 0.55 });
    const winMat = new THREE.MeshStandardMaterial({
      color: '#1f2937', emissive: '#0b1220', emissiveIntensity: 0.25, roughness: 0.35,
    });
    const doorMat = new THREE.MeshStandardMaterial({ color: '#3a2e26', roughness: 0.9 });
    const tireMat = new THREE.MeshStandardMaterial({ color: '#232326', roughness: 0.92 });
    const asphalt = smoothAsphaltMaterial(maxAniso);

    for (const f of MINI_FAVELAS) {
      const g = new THREE.Group();
      const box = (x: number, y: number, z: number, w: number, h: number, d: number,
        m: THREE.Material) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        mesh.position.set(x, y, z);
        mesh.receiveShadow = true;
        g.add(mesh);
        return mesh;
      };
      // Plataforma sólida: desce 7 m abaixo da base (nunca flutua)
      const platH = 7;
      const plat = new THREE.Mesh(
        scaleBoxUv(new THREE.BoxGeometry(66, platH, 46), 7, 5), concrete);
      plat.position.set(f.x, f.baseY - platH / 2 + 0.02, f.z);
      g.add(plat);
      // Terraços (topo = física: 0 / +2,8 / +5,6)
      box(f.x, f.baseY + 1.4 - 0.01, f.z - 1, 64, 2.8, 10, concrete);
      box(f.x, f.baseY + 2.8 - 0.01, f.z - 11, 64, 5.6, 10, concrete);
      box(f.x, f.baseY + 2.8 - 0.01, f.z - 19, 64, 5.6, 6, concrete);
      // Rua da entrada (asfalto liso único) + beco central
      const street = new THREE.Mesh(
        scaleBoxUv(new THREE.BoxGeometry(64, 0.1, 9), 6, 1), asphalt);
      street.position.set(f.x, f.baseY - 0.03, f.z + 18);
      g.add(street);
      const beco = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.12, 32), concrete);
      beco.position.set(f.x, f.baseY + 2.75, f.z - 2);
      beco.rotation.x = Math.atan2(5.6, 31);
      g.add(beco);
      // Casinhas encostadas no estilo da foto
      const houses = MINI_FAVELA_HOUSES.filter((h) => h.favelaId === f.id);
      houses.forEach((h, i) => {
        const mesh = new THREE.Mesh(
          scaleBoxUv(new THREE.BoxGeometry(h.w, h.h, h.d),
            Math.max(h.w, h.d) / 6, h.h / 6),
          wallMat(h.style, i + f.seed));
        mesh.position.set(h.x, h.baseY + h.h / 2, h.z);
        mesh.receiveShadow = true;
        g.add(mesh);
        const roof = box(h.x, h.baseY + h.h + (h.ondulada ? 0.3 : 0.13), h.z,
          h.w + 0.5, h.ondulada ? 0.1 : 0.26, h.d + 0.5,
          h.ondulada ? zincoMat : lajeMat);
        if (h.ondulada) roof.rotation.x = 0.14;
        const frontZ = h.z + h.d / 2;
        box(h.x - h.w * 0.22, h.baseY + 1.05, frontZ + 0.05, 0.9, 2.1, 0.08, doorMat);
        box(h.x + h.w * 0.24, h.baseY + 1.7, frontZ + 0.05, 1.05, 0.95, 0.08, winMat);
        if (i % 3 === 1) {
          box(h.x + h.w * 0.24, h.baseY + 2.45, frontZ + 0.22, 0.78, 0.55, 0.34,
            new THREE.MeshStandardMaterial({ color: '#c9cdd1', roughness: 0.6 }));
        }
        if (h.waterTank) {
          const tank = new THREE.Mesh(
            new THREE.CylinderGeometry(0.85, 0.85, 1.1, 12), tankMat);
          tank.position.set(h.x + h.w * 0.28, h.baseY + h.h + 0.8, h.z - h.d * 0.22);
          g.add(tank);
        }
      });
      // SEM placa na entrada (pedido do Gilberto 17/12): só a
      // barricada (gap 2 m só a pé/moto). Nome fica no GPS/minimapa.
      const seg = (cx: number, w: number) => {
        const n = Math.max(1, Math.round(w / 1.6));
        for (let i = 0; i < n; i++) {
          const bx2 = cx - w / 2 + (i + 0.5) * (w / n);
          box(bx2, f.baseY + 0.55, f.z + 23, w / n - 0.08, 1.1, 1.15, concrete);
          box(bx2, f.baseY + 1.22, f.z + 23, w / n - 0.3, 0.26, 0.9, concrete);
        }
      };
      seg(f.x - 4.4, 3.2);
      seg(f.x + 2.6, 6.8);
      for (const mx of [f.x + 1.2, f.x + 4.6]) {
        const manilha = new THREE.Mesh(
          new THREE.CylinderGeometry(0.62, 0.62, 1.1, 14), concrete);
        manilha.position.set(mx, f.baseY + 0.62, f.z + 24.1);
        manilha.rotation.x = Math.PI / 2;
        g.add(manilha);
      }
      for (let t = 0; t < 3; t++) {
        const tire = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.15, 8, 16), tireMat);
        tire.position.set(f.x - 0.2, f.baseY + 0.2 + t * 0.3, f.z + 21.9);
        tire.rotation.x = Math.PI / 2;
        g.add(tire);
      }
      mergeStaticGroup(g);
      // LOD meio: blocos simplificados das fileiras; longe: billboard
      const mid = new THREE.Group();
      const midMats = [wallMat('tijolo', f.seed), wallMat('bloco', f.seed + 1),
        wallMat('reboco', f.seed + 2)];
      const midBox = (x: number, y: number, z: number, w: number, h: number, d: number,
        m: THREE.Material) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
        mesh.position.set(x, y, z);
        mid.add(mesh);
      };
      midBox(f.x, f.baseY - 3.4, f.z, 66, 7, 46, concrete);
      midBox(f.x - 17, f.baseY + 2.2, f.z + 9, 28, 4.4, 9, midMats[0]);
      midBox(f.x + 17, f.baseY + 2.2, f.z + 9, 28, 4.4, 9, midMats[1]);
      midBox(f.x - 17, f.baseY + 5, f.z - 1, 28, 4.4, 9, midMats[1]);
      midBox(f.x + 17, f.baseY + 5, f.z - 1, 28, 4.4, 9, midMats[2]);
      midBox(f.x - 17, f.baseY + 7.8, f.z - 12, 28, 4.4, 12, midMats[2]);
      midBox(f.x + 17, f.baseY + 7.8, f.z - 12, 28, 4.4, 12, midMats[0]);
      midBox(f.x, f.baseY + 0.65, f.z + 23, 12, 1.3, 1.2, concrete);
      mergeStaticGroup(mid);
      const far = new THREE.Group();
      const bb = new THREE.Mesh(
        new THREE.PlaneGeometry(64, 13),
        new THREE.MeshBasicMaterial({
          // LOD longe SEM nome (sem placa): só textura de parede
          map: createFavelaWallTexture('tijolo', maxAniso, f.seed),
          transparent: false,
        }));
      bb.position.set(f.x, f.baseY + 6.5, f.z);
      far.add(bb);
      this.registerLod(f.id, f.x, f.z + 8, g, mid, far, 1.3, 'favela');
    }
  }

  /**
   * FAVELA Morro da Esperança: terraços com casinhas coloridas empilhadas,
   * escadaria principal, becos, quadra, arco de entrada e laje mirante.
   * Tudo estático fundido por material (poucos desenhos pro Moto G9).
   */
  private buildFavela(maxAniso: number): THREE.Group {
    const g = new THREE.Group();
    const matCache = new Map<string, THREE.MeshStandardMaterial>();
    const mat = (c: string, r = 0.88) => {
      const key = `${c}|${r}`;
      let m = matCache.get(key);
      if (!m) {
        m = new THREE.MeshStandardMaterial({ color: c, roughness: r });
        matCache.set(key, m);
      }
      return m;
    };
    const box = (x: number, y: number, z: number, w: number, h: number, d: number, m: THREE.Material, shadow = false) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.position.set(x, y, z);
      mesh.castShadow = shadow && !this.isSoftwareGl;
      mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };
    const cyl = (x: number, y: number, z: number, r: number, h: number, m: THREE.Material, seg = 10) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), m);
      mesh.position.set(x, y, z);
      mesh.castShadow = !this.isSoftwareGl;
      g.add(mesh);
      return mesh;
    };
    const sign = (text: string, x: number, y: number, z: number, w: number, bg: string, fg = '#ffffff', rotY = 0) => {
      const mesh = new THREE.Mesh(
        new THREE.PlaneGeometry(w, w * 0.25),
        new THREE.MeshStandardMaterial({
          map: createSignTexture(text, bg, fg, maxAniso),
          side: THREE.DoubleSide, roughness: 0.6,
        })
      );
      mesh.position.set(x, y, z);
      mesh.rotation.y = rotY;
      g.add(mesh);
      return mesh;
    };
    const concreteTex = createConcreteTexture(maxAniso);
    const concrete = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.95 });
    const concreteDark = new THREE.MeshStandardMaterial({
      map: concreteTex, color: '#a79c8a', roughness: 0.95,
    });
    // MESMO asfalto liso da cidade/rodovia: entrada do Morro nunca
    // troca de chão (antes: textura bairro a 5mm da rodovia = piscava)
    const asphalt = smoothAsphaltMaterial(maxAniso);
    const graffitiMats = [0, 1, 2, 3].map((i) => new THREE.MeshStandardMaterial({
      map: createGraffitiTexture(i, maxAniso), roughness: 0.92,
    }));
    const boxUv = (x: number, y: number, z: number, w: number, h: number, d: number,
      m: THREE.Material, rotated = false) => {
      const geo = rotated
        ? scaleBoxUvRotated(new THREE.BoxGeometry(w, h, d), w / 14, d / 11)
        : scaleBoxUv(new THREE.BoxGeometry(w, h, d), w / 11, d / 14);
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.receiveShadow = true;
      g.add(mesh);
      return mesh;
    };

    // MORRO SÓLIDO até o chão (correção 19:28: favela flutuando).
    // Cada faixa desce até MORRO_BOTTOM: encosta fechada de frente,
    // de lado e de trás, sem vão escuro embaixo da plataforma.
    for (const s of MORRO_SOLID) {
      const h = s.topY - MORRO_BOTTOM;
      const mesh = new THREE.Mesh(
        scaleBoxUv(new THREE.BoxGeometry(s.w, h, s.d), s.w / 9, h / 9),
        s.topY === 0 ? concrete : concreteDark
      );
      mesh.position.set(s.x, MORRO_BOTTOM + h / 2, s.z);
      mesh.receiveShadow = true;
      g.add(mesh);
    }
    // Rua de entrada e rua da base sobre a laje do bairro
    boxUv(190, 0.06, -22, 8, 0.16, 48, asphalt); // entrada desde a rodovia (topo 0,14)
    boxUv(190, 0.06, -42, 168, 0.16, 8, asphalt, true); // rua da base (pé da escadaria)
    {
      // Tracejado central da entrada/base, decalque fundido no grupo
      const yellow = new THREE.MeshStandardMaterial({ color: '#b98f3a', roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -3 });
      for (let z = -44; z <= 0; z += 6) box(190, 0.165, z, 0.16, 0.02, 2.4, yellow);
      for (let x = 112; x <= 268; x += 6) box(x, 0.165, -42, 2.4, 0.02, 0.16, yellow);
    }

    // Quadra do Morro (base, oeste): piso, linhas, traves, cerca com portões
    box(159, 0.06, -25, 26, 0.12, 22, mat('#3d7a52', 0.9));
    box(159, 0.13, -25, 22, 0.03, 18, mat('#4a6d9a', 0.9));
    const lineMat = mat('#f8fafc', 0.7);
    box(159, 0.16, -25, 0.28, 0.03, 18, lineMat);
    box(159, 0.16, -16.2, 22, 0.03, 0.28, lineMat);
    box(159, 0.16, -33.8, 22, 0.03, 0.28, lineMat);
    const circle = new THREE.Mesh(new THREE.RingGeometry(2.6, 2.9, 24), lineMat);
    circle.rotation.x = -Math.PI / 2;
    circle.position.set(159, 0.16, -25);
    g.add(circle);
    for (const gx of [148.5, 169.5]) {
      cyl(gx, 1.2, -27.4, 0.09, 2.4, lineMat, 6);
      cyl(gx, 1.2, -22.6, 0.09, 2.4, lineMat, 6);
      const bar = cyl(gx, 2.4, -25, 0.09, 4.8, lineMat, 6);
      bar.rotation.x = Math.PI / 2;
    }
    const fenceMat = mat('#64748b', 0.5);
    const fenceRun = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(1, Math.round(len / 3.25));
      for (let i = 0; i <= steps; i++) {
        cyl(x0 + ((x1 - x0) * i) / steps, 1.35, z0 + ((z1 - z0) * i) / steps, 0.06, 2.7, fenceMat, 6);
      }
      for (const ry of [2.65, 1.5]) {
        const rail = box((x0 + x1) / 2, ry, (z0 + z1) / 2,
          Math.abs(x1 - x0) || 0.08, 0.08, Math.abs(z1 - z0) || 0.08, fenceMat);
        void rail;
      }
    };
    fenceRun(146, -36, 172, -36);
    fenceRun(146, -14, 156, -14);
    fenceRun(162, -14, 172, -14);
    fenceRun(146, -36, 146, -14);
    fenceRun(172, -36, 172, -28);
    fenceRun(172, -22, 172, -14);
    // Arquibancada simples fora da quadra + bola
    for (let i = 0; i < 3; i++) {
      box(143.6 - i * 0.9, 0.35 + i * 0.55, -25, 1.1, 0.7 + i * 1.1, 14, i % 2 ? mat('#f59e0b') : mat('#38bdf8'));
    }
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), mat('#f8fafc', 0.5));
    ball.position.set(161, 0.46, -23);
    g.add(ball);
    sign('QUADRA DO MORRO', 159, 3.4, -35.7, 9, '#14532d', '#facc15');

    // Muros de arrimo grafitados na frente de cada terraço (a massa
    // sólida já foi posta acima; aqui é só a cara colorida do morro)
    const bands: [number, number][] = [
      [-64.4, 3.2], [-80.4, 6.4], [-96.4, 9.6],
    ];
    bands.forEach(([zSul, baseY], bi) => {
      const wall = new THREE.Mesh(
        scaleBoxUv(new THREE.BoxGeometry(168, 3.3, 0.24), 168 / 18, 0.75),
        graffitiMats[bi % graffitiMats.length]
      );
      wall.position.set(190, baseY - 1.72, zSul + 0.32);
      wall.receiveShadow = true;
      g.add(wall);
    });
    for (const beco of FAVELA.becos) {
      boxUv(190, beco.y + 0.03, beco.z, 168, 0.07, 4.9, concreteDark);
    }
    sign('PAZ NO MORRO', 163, 1.7, -59.5, 10, '#7c3aed', '#facc15');
    sign('ESPERANÇA', 219, 1.7, -59.5, 9, '#0369a1', '#ffffff');
    sign('MORRO VIVE', 163, 8.1, -91.5, 9, '#b91c1c', '#facc15');
    sign('LAJE MIRANTE', 190, 14.6, -115.6, 8, '#14532d', '#facc15');

    // Escadaria principal: degraus, muretas grafitadas e corrimão
    const stepColors = ['#c98a3d', '#5d8aa8', '#c46a7d', '#6d9a5f'];
    for (let i = 0; i < 33; i++) {
      const z = -47 - i * 2;
      const topY = favelaStairY(z - 1);
      boxUv(190, topY - 0.55, z, 9.2, 1.1, 2.05,
        i % 4 === 0
          ? new THREE.MeshStandardMaterial({
              map: concreteTex, color: stepColors[(i / 4) % 4 | 0], roughness: 0.92 })
          : concrete);
    }
    for (let i = 0; i < 6; i++) {
      const z = -51.5 - i * 11;
      const y = favelaStairY(z);
      const muretaL = new THREE.Mesh(
        scaleBoxUv(new THREE.BoxGeometry(0.5, 1.15, 11), 11 / 9, 0.5), graffitiMats[i % 4]);
      muretaL.position.set(185.1, y + 0.55, z);
      g.add(muretaL);
      const muretaR = new THREE.Mesh(
        scaleBoxUv(new THREE.BoxGeometry(0.5, 1.15, 11), 11 / 9, 0.5), graffitiMats[(i + 2) % 4]);
      muretaR.position.set(194.9, y + 0.55, z);
      g.add(muretaR);
    }
    for (const rx of [185.6, 194.4]) {
      const rail = box(rx, favelaStairY(-79) + 1.25, -79, 0.12, 0.12, 67.5, mat('#334155', 0.45));
      rail.rotation.x = Math.atan2(FAVELA.stairTopY, 66);
    }
    // Bolardos no pé da escadaria (moto passa, carro não)
    cyl(188.2, 0.5, -44.6, 0.3, 1.0, mat('#facc15', 0.5), 8);
    cyl(191.8, 0.5, -44.6, 0.3, 1.0, mat('#facc15', 0.5), 8);

    // Casinhas no estilo da foto do Gilberto: tijolo aparente, bloco
    // cinza sem reboco, laje plana, telha ondulada em algumas, caixa
    // d'água AZUL, janelinha escura, ar-condicionado, varanda leve.
    const doorMat = mat('#3a2e26', 0.9);
    const winMat = new THREE.MeshStandardMaterial({
      color: '#1f2937', emissive: '#0b1220', emissiveIntensity: 0.25, roughness: 0.35,
    });
    const tankMats = [mat('#1d6fd1', 0.55), mat('#1d6fd1', 0.55), mat('#2563eb', 0.55)];
    const lajeMat = new THREE.MeshStandardMaterial({
      map: createConcreteTexture(maxAniso), color: '#a49a8a', roughness: 0.95,
    });
    const frameMatFav = mat('#e3dac6', 0.85);
    const barMatFav = mat('#3c3a36', 0.55);
    FAVELA_HOUSES.forEach((h, i) => {
      const wallStyle = i % 9 < 4 ? 'tijolo' : i % 9 < 7 ? 'bloco' : 'reboco';
      const wallMatFav = new THREE.MeshStandardMaterial({
        map: createFavelaWallTexture(wallStyle, maxAniso, i),
        color: i % 11 === 5 ? '#7d8b96' : i % 13 === 7 ? '#7a8471' : '#ffffff',
        roughness: 0.95,
      });
      const houseMesh = new THREE.Mesh(
        scaleBoxUv(new THREE.BoxGeometry(h.w, h.h, h.d), Math.max(h.w, h.d) / 6, h.h / 6),
        wallMatFav
      );
      houseMesh.position.set(h.x, h.baseY + h.h / 2, h.z);
      houseMesh.castShadow = !this.isSoftwareGl;
      houseMesh.receiveShadow = true;
      g.add(houseMesh);
      // Laje plana de concreto na maioria; telha ondulada cinza
      // inclinada em algumas (igual à foto)
      const ondulada = i % 3 === 0;
      const roofMesh = new THREE.Mesh(
        scaleBoxUv(new THREE.BoxGeometry(h.w + 0.55, ondulada ? 0.1 : 0.26, h.d + 0.55),
          (h.w + 0.55) / 3.6, (h.d + 0.55) / 3.6),
        ondulada
          ? new THREE.MeshStandardMaterial({
              map: createRoofTexture('zinco', maxAniso), color: '#b9bcbe', roughness: 0.8,
            })
          : lajeMat
      );
      roofMesh.position.set(h.x, h.baseY + h.h + (ondulada ? 0.32 : 0.13), h.z);
      if (ondulada) roofMesh.rotation.x = 0.14;
      roofMesh.castShadow = !this.isSoftwareGl;
      g.add(roofMesh);
      const frontZ = h.z + h.d / 2;
      // Porta com batente + telhadinho, janela com grade, medidor de luz
      box(h.x - h.w * 0.22, h.baseY + 1.08, frontZ + 0.03, 1.13, 2.24, 0.07, frameMatFav);
      box(h.x - h.w * 0.22, h.baseY + 1.05, frontZ + 0.06, 0.95, 2.1, 0.08, doorMat);
      const doorRoof = box(h.x - h.w * 0.22, h.baseY + 2.42, frontZ + 0.42, 1.7, 0.09, 0.95,
        new THREE.MeshStandardMaterial({ map: createRoofTexture('telha', maxAniso), roughness: 0.9 }));
      doorRoof.rotation.x = 0.38;
      box(h.x + h.w * 0.24, h.baseY + 1.7, frontZ + 0.03, 1.33, 1.18, 0.07, frameMatFav);
      box(h.x + h.w * 0.24, h.baseY + 1.7, frontZ + 0.06, 1.15, 1.0, 0.08, winMat);
      for (let bIdx = -1; bIdx <= 1; bIdx++) {
        box(h.x + h.w * 0.24 + bIdx * 0.34, h.baseY + 1.7, frontZ + 0.13, 0.055, 1.05, 0.055, barMatFav);
      }
      if (i % 4 === 1) box(h.x + h.w * 0.42, h.baseY + 1.55, frontZ + 0.12, 0.34, 0.5, 0.16, mat('#d8d2c4', 0.6));
      if (i % 3 === 1) { // ar-condicionado na parede
        box(h.x + h.w * 0.24, h.baseY + 2.45, frontZ + 0.22, 0.78, 0.55, 0.34, mat('#c9cdd1', 0.6));
        box(h.x + h.w * 0.24, h.baseY + 2.45, frontZ + 0.4, 0.62, 0.4, 0.03, mat('#6b7280', 0.7));
      }
      if (i % 4 === 2) { // varanda com cobertura leve de zinco
        const cover = box(h.x, h.baseY + 2.62, frontZ + 0.85, h.w * 0.82, 0.07, 1.8,
          new THREE.MeshStandardMaterial({ map: createRoofTexture('zinco', maxAniso), color: '#aeb2b5', roughness: 0.85 }));
        cover.rotation.x = 0.18;
        for (const px of [-h.w * 0.36, h.w * 0.36]) {
          cyl(h.x + px, h.baseY + 1.25, frontZ + 1.55, 0.05, 2.5, mat('#6b5a48', 0.8), 6);
        }
      }
      if (h.h > 4.5) {
        box(h.x - h.w * 0.2, h.baseY + 4.1, frontZ + 0.03, 1.33, 1.18, 0.07, frameMatFav);
        box(h.x - h.w * 0.2, h.baseY + 4.1, frontZ + 0.06, 1.15, 1.0, 0.08, winMat);
        box(h.x + h.w * 0.26, h.baseY + 4.1, frontZ + 0.06, 0.95, 1.0, 0.08, winMat);
        if (i % 3 === 0) box(h.x + h.w * 0.26, h.baseY + 3.42, frontZ + 0.24, 0.72, 0.5, 0.36, mat('#b9bcb4', 0.6));
      }
      if (h.waterTank) {
        cyl(h.x + h.w * 0.28, h.baseY + h.h + 0.8, h.z - h.d * 0.22, 0.85, 1.1, tankMats[i % 3], 12);
      }
      if (h.clothesline) {
        // Varal com roupa colorida na frente da casa
        for (let c = 0; c < 3; c++) {
          box(h.x - 1.1 + c * 1.1, h.baseY + h.h - 0.75, frontZ + 0.32, 0.85, 1.05, 0.05,
            mat(stepColors[(i + c) % 4], 0.95));
        }
      }
      if (i % 5 === 0) {
        cyl(h.x - h.w * 0.32, h.baseY + h.h + 1.3, h.z, 0.035, 2.6, mat('#475569', 0.5), 5);
        box(h.x - h.w * 0.32, h.baseY + h.h + 2.35, h.z, 1.1, 0.05, 0.05, mat('#475569', 0.5));
      }
    });

    // BARRICADA da entrada (v2.7): blocos de concreto, manilhas e
    // pneus empilhados barrando a rua em z=-17, passagem estreita
    // de 1,6 m (x 187,2..188,8) só pra pedestre/moto devagar.
    {
      const blockMat = new THREE.MeshStandardMaterial({
        map: createConcreteTexture(maxAniso), color: '#b5ab98', roughness: 0.95,
      });
      const tireMat = mat('#232326', 0.92);
      const barricadeSeg = (cx: number, w: number) => {
        const n = Math.max(1, Math.round(w / 1.6));
        for (let i = 0; i < n; i++) {
          const bx2 = cx - w / 2 + (i + 0.5) * (w / n);
          box(bx2, 0.55, -9.5, w / n - 0.08, 1.1, 1.15, blockMat, true);
          box(bx2, 1.22, -9.5, w / n - 0.3, 0.26, 0.9, blockMat);
        }
      };
      barricadeSeg(186.0, 2.4);
      barricadeSeg(192.0, 6.4);
      // manilhas de concreto deitadas + pilha de pneus
      for (const mx of [190.2, 193.6]) {
        const manilha = cyl(mx, 0.62, -8.4, 0.62, 1.1, blockMat, 14);
        manilha.rotation.x = Math.PI / 2;
      }
      for (let t = 0; t < 3; t++) {
        const tire = new THREE.Mesh(
          new THREE.TorusGeometry(0.34, 0.15, 8, 16), tireMat);
        tire.position.set(189.6, 0.2 + t * 0.3, -10.6);
        tire.rotation.x = Math.PI / 2;
        g.add(tire);
      }
    }

    // Arco de entrada SEM placa (pedido do Gilberto 17/12) +
    // bandeirinhas de festa. Nome fica no GPS/minimapa/aviso na tela.
    box(185.2, 3.1, -12, 1.15, 6.2, 1.15, mat('#c98a3d'), true);
    box(194.8, 3.1, -12, 1.15, 6.2, 1.15, mat('#5d8aa8'), true);
    box(190, 6.35, -12, 11.4, 0.5, 1.3, mat('#14532d'));
    const flagColors = ['#4f9a5f', '#d9b84a', '#5d8aa8', '#c46a7d', '#c97e4a'];
    for (const fz of [-12, -40]) {
      for (let i = 0; i < 17; i++) {
        const fx = 182 + i;
        const fy = (fz === -12 ? 4.45 : 4.9) - Math.sin((i / 16) * Math.PI) * 0.55;
        const flag = box(fx, fy, fz, 0.62, 0.8, 0.04, mat(flagColors[i % 5], 0.95));
        flag.rotation.z = 0.12 * Math.sin(i * 1.7);
      }
    }

    // Postes com fios emaranhados (a cara da favela) + luminárias
    const poleMat = mat('#78716c', 0.9);
    const lampMat = new THREE.MeshStandardMaterial({
      color: '#fef9c3', emissive: '#fde68a', emissiveIntensity: 0.8, roughness: 0.4,
    });
    const poles: [number, number, number][] = [
      [150, -40, 0], [176, -40, 0], [206, -40, 0], [232, -40, 0],
      [152, -62, 3.2], [228, -62, 3.2], [152, -94, 9.6], [228, -94, 9.6],
    ];
    for (const [px, pz, py] of poles) {
      cyl(px, py + 3, pz, 0.14, 6, poleMat, 7);
      box(px, py + 5.7, pz, 1.7, 0.12, 0.12, poleMat);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), lampMat);
      lamp.position.set(px + 0.7, py + 5.45, pz);
      g.add(lamp);
    }
    const wireMat = new THREE.LineBasicMaterial({ color: '#1f2937' });
    const wire = (a: [number, number, number], b: [number, number, number], sag = 0.7) => {
      const pts: THREE.Vector3[] = [];
      for (let t = 0; t <= 8; t++) {
        const f = t / 8;
        pts.push(new THREE.Vector3(
          a[0] + (b[0] - a[0]) * f,
          a[1] + (b[1] - a[1]) * f - Math.sin(f * Math.PI) * sag,
          a[2] + (b[2] - a[2]) * f
        ));
      }
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat);
      line.userData.keep = true;
      g.add(line);
    };
    wire([150, 5.7, -40], [176, 5.7, -40]);
    wire([176, 5.7, -40], [206, 5.7, -40]);
    wire([206, 5.7, -40], [232, 5.7, -40]);
    wire([152, 8.9, -62], [228, 8.9, -62], 1.4);
    wire([152, 15.3, -94], [228, 15.3, -94], 1.4);
    wire([176, 5.7, -40], [185.2, 6.0, -12], 0.9);

    // Laje mirante: parapeito, bandeira, caixa d'água grande
    box(179, 13.35, -111, 10, 1.1, 0.4, mat('#f59e0b'));
    box(201, 13.35, -111, 10, 1.1, 0.4, mat('#38bdf8'));
    cyl(190, 16.3, -116, 0.07, 7, mat('#94a3b8', 0.4), 6);
    box(191.4, 18.9, -116, 2.7, 1.75, 0.06, mat('#16a34a', 0.85));
    const diamond = box(191.4, 18.9, -115.95, 1.5, 1.5, 0.05, mat('#facc15', 0.85));
    diamond.rotation.z = Math.PI / 4;
    cyl(205, 14.1, -121, 2.0, 2.6, tankMats[0], 14);
    // Engradados e lixeira perto da vendinha
    box(214.5, 0.4, -18.5, 1.6, 0.8, 1.1, mat('#b91c1c'));
    box(216.3, 0.4, -18.5, 1.6, 0.8, 1.1, mat('#1d4ed8'));
    cyl(196.5, 0.5, -17.5, 0.36, 1.0, mat('#16a34a', 0.6), 9);

    // CALÇADÃO do Morro: piso largo, bancos, postes, barracas, palco do baile
    const calcadaoMesh = new THREE.Mesh(
      scaleBoxUvRotated(new THREE.BoxGeometry(172, 0.18, 5.5), 172 / 11, 1),
      new THREE.MeshStandardMaterial({ map: createCalcadaoTexture(maxAniso), roughness: 0.9 })
    );
    calcadaoMesh.position.set(190, 0.09, -10.5);
    calcadaoMesh.receiveShadow = true;
    g.add(calcadaoMesh);
    const tactileStrip = new THREE.Mesh(
      scaleBoxUvRotated(new THREE.BoxGeometry(168, 0.05, 0.55), 168 / 1.1, 0.5),
      new THREE.MeshStandardMaterial({ map: createTactileTexture(maxAniso), roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
    );
    tactileStrip.position.set(190, 0.2, -8.35);
    g.add(tactileStrip);
    for (const bx of [122, 146, 170, 210, 234, 258]) {
      box(bx, 0.55, -9.2, 2.2, 0.12, 0.6, mat('#7a5230', 0.9));
      box(bx - 0.9, 0.28, -9.2, 0.14, 0.55, 0.55, mat('#475569', 0.7));
      box(bx + 0.9, 0.28, -9.2, 0.14, 0.55, 0.55, mat('#475569', 0.7));
      cyl(bx + 4, 3, -8.6, 0.13, 6, poleMat, 7);
      const lamp2 = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), lampMat);
      lamp2.position.set(bx + 4, 5.9, -8.6); g.add(lamp2);
    }
    const barraca = (x: number, cor: string, nome: string) => {
      box(x, 1.0, -13.6, 3.2, 2.0, 1.6, mat('#e7ddc8', 0.9));
      box(x, 2.35, -13.6, 3.7, 0.14, 2.1, mat(cor, 0.85));
      sign(nome, x, 2.75, -12.6, 3.4, cor, '#ffffff');
    };
    barraca(136, '#b91c1c', 'PASTEL DA TIA');
    barraca(160, '#0369a1', 'ACAI DO MORRO');
    barraca(222, '#15803d', 'COCO GELADO');
    barraca(246, '#b45309', 'CHURRASQUINHO');
    // Palco do baile + caixa de som (leste do calçadão)
    box(262, 0.55, -38, 14, 1.1, 7, mat('#3f3f46', 0.9));
    box(262, 3.4, -41.6, 14, 4.6, 0.4, mat('#7c3aed', 0.85));
    sign('BAILE DO MORRO', 262, 4.6, -41.3, 9, '#4c1d95', '#facc15');
    box(256.5, 1.8, -36, 1.4, 2.4, 1.2, mat('#111827', 0.7));
    box(267.5, 1.8, -36, 1.4, 2.4, 1.2, mat('#111827', 0.7));
    // Checkpoint da entrada: cones, barreira e guarita da gangue
    box(184.6, 1.25, -13, 0.5, 2.5, 3.2, mat('#b91c1c', 0.8));
    box(195.4, 1.25, -13, 0.5, 2.5, 3.2, mat('#b91c1c', 0.8));
    box(183.2, 1.5, -17, 2.6, 3.0, 2.6, mat('#e7ddc8', 0.9));
    box(183.2, 3.25, -17, 3.2, 0.5, 3.2, mat('#b91c1c', 0.85));
    // Cancela listrada LEVANTADA + faixa sinalizando a passagem livre
    const gateArm = box(187.6, 3.6, -13, 5.2, 0.16, 0.16, mat('#e8e4da', 0.5));
    gateArm.rotation.z = 0.62;
    for (let i = 0; i < 4; i++) {
      const stripe = box(186.4 + i * 0.85, 3.05 + i * 0.52, -13, 0.42, 0.18, 0.18, mat('#b8524a', 0.5));
      stripe.rotation.z = 0.62;
    }
    box(190, 0.15, -13, 5.6, 0.03, 7, mat('#c9a94e', 0.85)); // faixa da passagem
    for (const cx of [186.5, 193.5]) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.42, 0.95, 10), mat('#ea580c', 0.7));
      cone.position.set(cx, 0.55, -9.5); g.add(cone);
    }
    sign('CALCADAO DO MORRO', 150, 3.2, -12.4, 10, '#14532d', '#ffffff');
    sign('FORTALEZA E RIO NO CORACAO', 232, 8.1, -91.5, 11, '#0369a1', '#ffffff');
    mergeVertexColorGroup(g);
    mergeStaticGroup(g);
    return g;
  }

  /** Props brasileiros da rua: orelhão, ponto de ônibus, poste com fio,
   *  banco, lixeira, semáforo, bomba de posto, bandeira no prédio público. */
  private buildStreetProps(maxAniso: number): void {
    const g = new THREE.Group();
    const mat = (c: string, r = 0.8) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    const box = (x: number, y: number, z: number, w: number, h: number, d: number, m: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      mesh.position.set(x, y, z);
      mesh.castShadow = !this.isSoftwareGl;
      g.add(mesh);
      return mesh;
    };
    const cyl = (x: number, y: number, z: number, r: number, h: number, m: THREE.Material) => {
      const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, 8), m);
      mesh.position.set(x, y, z);
      g.add(mesh);
      return mesh;
    };
    for (const pr of STREET_PROPS) {
      const y = groundHeightAt(pr.x, pr.z);
      if (pr.kind === 'orelhao') {
        cyl(pr.x, y + 1.1, pr.z, 0.09, 2.2, mat('#475569', 0.5));
        const egg = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), mat('#f97316', 0.45));
        egg.scale.set(1, 1.25, 0.75);
        egg.position.set(pr.x, y + 1.95, pr.z);
        g.add(egg);
        box(pr.x, y + 1.45, pr.z, 0.34, 0.5, 0.2, mat('#1f2937'));
      } else if (pr.kind === 'ponto_onibus') {
        for (const dx of [-1.5, 1.5]) cyl(pr.x + dx, y + 1.2, pr.z, 0.07, 2.4, mat('#334155', 0.5));
        box(pr.x, y + 2.5, pr.z, 3.6, 0.12, 1.5, mat('#16a34a', 0.5));
        box(pr.x, y + 0.55, pr.z, 3.0, 0.1, 0.5, mat('#92400e'));
        const sign = new THREE.Mesh(
          new THREE.PlaneGeometry(1.7, 0.5),
          new THREE.MeshStandardMaterial({ map: createSignTexture('PONTO DE ÔNIBUS', '#166534', '#ffffff', maxAniso), side: THREE.DoubleSide })
        );
        sign.position.set(pr.x, y + 2.05, pr.z + 0.78);
        g.add(sign);
      } else if (pr.kind === 'banco') {
        box(pr.x, y + 0.5, pr.z, 1.9, 0.1, 0.55, mat('#92400e'));
        box(pr.x, y + 0.85, pr.z - 0.28, 1.9, 0.45, 0.09, mat('#92400e'));
        box(pr.x - 0.8, y + 0.25, pr.z, 0.12, 0.5, 0.5, mat('#475569'));
        box(pr.x + 0.8, y + 0.25, pr.z, 0.12, 0.5, 0.5, mat('#475569'));
      } else if (pr.kind === 'lixeira') {
        cyl(pr.x, y + 0.5, pr.z, 0.34, 1.0, mat('#16a34a', 0.6));
        cyl(pr.x, y + 1.04, pr.z, 0.38, 0.1, mat('#14532d', 0.6));
      } else if (pr.kind === 'semaforo') {
        cyl(pr.x, y + 2.1, pr.z, 0.09, 4.2, mat('#334155', 0.5));
        box(pr.x, y + 3.9, pr.z, 0.42, 1.15, 0.42, mat('#111827', 0.5));
        const colors = ['#c0392b', '#d9a441', '#4a7a52'];
        const mats: THREE.MeshStandardMaterial[] = [];
        colors.forEach((c, i) => {
          const m = new THREE.MeshStandardMaterial({
            color: c, emissive: c, emissiveIntensity: i === 2 ? 1.6 : 0.12,
          });
          mats.push(m);
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), m);
          lamp.position.set(pr.x, y + 4.28 - i * 0.38, pr.z + 0.24);
          const lampBack = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), m);
          lampBack.position.set(pr.x, y + 4.28 - i * 0.38, pr.z - 0.24);
          g.add(lamp, lampBack);
        });
        this.trafficLampMats.push(mats);
      } else if (pr.kind === 'poste') {
        cyl(pr.x, y + 3, pr.z, 0.14, 6, mat('#78716c', 0.9));
        box(pr.x, y + 5.7, pr.z, 1.7, 0.12, 0.12, mat('#57534e'));
        if (!this.streetLampMat) {
          this.streetLampMat = new THREE.MeshStandardMaterial({
            color: '#fef9c3', emissive: '#fbbf24', emissiveIntensity: 0.3,
          });
        }
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 8), this.streetLampMat);
        // Halo de luz do poste (barato, acende junto à noite via emissive)
        const halo = new THREE.Mesh(
          new THREE.CircleGeometry(3.4, 18),
          new THREE.MeshBasicMaterial({
            color: '#fbbf24', transparent: true, opacity: 0.10, depthWrite: false,
          })
        );
        halo.rotation.x = -Math.PI / 2;
        halo.position.set(pr.x + 0.7, y + 0.06, pr.z);
        g.add(halo);
        lamp.position.set(pr.x + 0.7, y + 5.45, pr.z);
        g.add(lamp);
      } else if (pr.kind === 'hidrante') {
        cyl(pr.x, y + 0.38, pr.z, 0.2, 0.76, mat('#b03a2e', 0.55));
        const cap = new THREE.Mesh(new THREE.SphereGeometry(0.21, 10, 8), mat('#8c2f26', 0.55));
        cap.position.set(pr.x, y + 0.8, pr.z);
        g.add(cap);
        cyl(pr.x + 0.22, y + 0.52, pr.z, 0.09, 0.22, mat('#d8d2c4', 0.4));
      } else if (pr.kind === 'correio') {
        box(pr.x, y + 0.62, pr.z, 0.62, 1.24, 0.5, mat('#c9a227', 0.55));
        box(pr.x, y + 1.3, pr.z, 0.7, 0.12, 0.56, mat('#8a6d1d', 0.6));
        box(pr.x, y + 1.02, pr.z + 0.27, 0.44, 0.07, 0.04, mat('#1f2937'));
      } else if (pr.kind === 'banca') {
        box(pr.x, y + 1.05, pr.z, 2.2, 2.1, 1.5, mat('#7a6a52', 0.85));
        box(pr.x, y + 2.32, pr.z, 2.6, 0.14, 1.9, mat('#3f6b5a', 0.8));
        box(pr.x, y + 1.35, pr.z + 0.78, 1.9, 1.0, 0.06, mat('#d8cfb8', 0.7));
        const bancaSign = new THREE.Mesh(
          new THREE.PlaneGeometry(2.0, 0.42),
          new THREE.MeshStandardMaterial({ map: createSignTexture('BANCA DO ZÉ', '#14532d', '#ffffff', maxAniso), side: THREE.DoubleSide })
        );
        bancaSign.position.set(pr.x, y + 2.02, pr.z + 0.8);
        g.add(bancaSign);
        for (let i = 0; i < 4; i++) {
          box(pr.x - 0.72 + i * 0.48, y + 1.18, pr.z + 0.84, 0.4, 0.55, 0.04,
            mat(['#b03a2e', '#54677d', '#c9a227', '#3f6b5a'][i], 0.8));
        }
      } else if (pr.kind === 'bomba') {
        box(pr.x, y + 0.8, pr.z, 0.8, 1.6, 0.55, mat('#f8fafc', 0.4));
        box(pr.x, y + 1.25, pr.z + 0.3, 0.55, 0.45, 0.06, mat('#16a34a', 0.3));
        box(pr.x, y + 0.55, pr.z + 0.3, 0.55, 0.3, 0.06, mat('#facc15', 0.3));
      }
    }
    // Fios entre postes (linhas baratas)
    const postes = STREET_PROPS.filter((p) => p.kind === 'poste');
    const wireMat = new THREE.LineBasicMaterial({ color: '#1f2937' });
    for (let i = 0; i + 1 < postes.length; i++) {
      const a = postes[i];
      const b = postes[i + 1];
      if (Math.hypot(a.x - b.x, a.z - b.z) > 45) continue;
      const pts: THREE.Vector3[] = [];
      for (let t = 0; t <= 8; t++) {
        const f = t / 8;
        pts.push(new THREE.Vector3(
          a.x + (b.x - a.x) * f,
          5.7 - Math.sin(f * Math.PI) * 0.55,
          a.z + (b.z - a.z) * f
        ));
      }
      g.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wireMat));
    }
    // Bandeira verde-amarela discreta na delegacia/prédio público
    const flagPole = cyl(-52, 4.5, -30, 0.07, 9, mat('#94a3b8', 0.4));
    void flagPole;
    const flag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 1.7),
      new THREE.MeshStandardMaterial({ color: '#5c7a52', side: THREE.DoubleSide, roughness: 0.8 }));
    flag.position.set(-50.6, 8, -30);
    const diamond = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5),
      new THREE.MeshStandardMaterial({ color: '#c2a95c', side: THREE.DoubleSide, roughness: 0.8 }));
    diamond.rotation.z = Math.PI / 4;
    diamond.position.set(-50.6, 8, -29.88);
    const globe = new THREE.Mesh(new THREE.CircleGeometry(0.42, 16),
      new THREE.MeshStandardMaterial({ color: '#55688a', side: THREE.DoubleSide }));
    globe.position.set(-50.6, 8, -29.76);
    g.add(flag, diamond, globe);
    // SHOPPING: estacionamento marcado + placa CINEMA na fachada
    // Asfalto limpo (sem faixa amarela no meio do estacionamento)
    const parkingTex = null; void parkingTex;
    const parking = new THREE.Mesh(
      scaleBoxUvRotated(new THREE.BoxGeometry(30, 0.08, 7), 30 / 14, 0.65),
      smoothAsphaltMaterial(maxAniso)
    );
    parking.position.set(28, 0.07, -8); // topo 0,11
    parking.receiveShadow = true;
    g.add(parking);
    for (let i = 0; i < 8; i++) box(15.5 + i * 3.6, 0.125, -8, 0.14, 0.04, 5.6, mat('#cfc9b8', 0.85));
    // Vagas marcadas de serviço/Morro: pad de asfalto + linhas de vaga
    // (carro parado só aqui; calçada e calçadão livres)
    for (const pad of PARKING_PADS) {
      if (pad.existing || Math.abs(pad.x) > 320) continue;
      const padMesh = new THREE.Mesh(
        scaleBoxUv(new THREE.BoxGeometry(pad.w, 0.07, pad.d), pad.w / 11, pad.d / 14),
        smoothAsphaltMaterial(maxAniso)
      );
      padMesh.position.set(pad.x, 0.075, pad.z); // topo 0,11
      padMesh.receiveShadow = true;
      g.add(padMesh);
      const lineMatPad = mat('#cfc9b8', 0.85);
      for (let i = 0; i <= pad.bays; i++) {
        if (pad.bayAxis === 'z') {
          const lz = pad.z - pad.d / 2 + (pad.d / pad.bays) * i;
          box(pad.x, 0.125, lz, pad.w - 0.6, 0.04, 0.14, lineMatPad);
        } else {
          const lx = pad.x - pad.w / 2 + (pad.w / pad.bays) * i;
          box(lx, 0.125, pad.z, 0.14, 0.04, pad.d - 0.6, lineMatPad);
        }
      }
    }
    const cinemaSign = new THREE.Mesh(new THREE.PlaneGeometry(13.5, 2.2),
      new THREE.MeshStandardMaterial({ map: createSignTexture('CINEMA LUZ', '#4c1d95', '#facc15', maxAniso), side: THREE.DoubleSide }));
    cinemaSign.position.set(28, 10.5, -15.6); g.add(cinemaSign);
    const shopSign = new THREE.Mesh(new THREE.PlaneGeometry(16, 2.6),
      new THREE.MeshStandardMaterial({ map: createSignTexture('SHOPPING VILA BRASIL', '#0f766e', '#ffffff', maxAniso), side: THREE.DoubleSide }));
    shopSign.position.set(28, 13.2, -15.6); g.add(shopSign);
    // PREFEITURA: praca, jardim, bancos, escadaria e bandeiras
    const pracaPref = new THREE.Mesh(
      scaleBoxUv(new THREE.BoxGeometry(16, 0.1, 26), 16 / 11, 26 / 5.5),
      new THREE.MeshStandardMaterial({ map: createCalcadaoTexture(maxAniso), roughness: 0.9 })
    );
    pracaPref.position.set(-64, 0.05, 72);
    pracaPref.receiveShadow = true;
    g.add(pracaPref);
    box(-64, 0.12, 62, 12, 0.16, 5, mat('#4a6b35', 0.95));
    box(-64, 0.12, 82, 12, 0.16, 5, mat('#4a6b35', 0.95));
    for (const bz of [66, 72, 78]) {
      box(-62, 0.55, bz, 0.6, 0.12, 2.2, mat('#7a5230', 0.9));
      box(-62, 0.28, bz - 0.9, 0.55, 0.55, 0.14, mat('#475569', 0.7));
      box(-62, 0.28, bz + 0.9, 0.55, 0.55, 0.14, mat('#475569', 0.7));
    }
    for (let i = 0; i < 4; i++) box(-70.5 + i * 0.9, 0.14 + i * 0.14, 72, 0.95, 0.28 + i * 0.28, 9, mat('#b8b0a4', 0.95));
    const prefSign = new THREE.Mesh(new THREE.PlaneGeometry(13, 2.4),
      new THREE.MeshStandardMaterial({ map: createSignTexture('PREFEITURA', '#166534', '#ffffff', maxAniso), side: THREE.DoubleSide }));
    prefSign.position.set(-71.6, 9.5, 72); prefSign.rotation.y = Math.PI / 2; g.add(prefSign);
    for (const [fx, fz, cor] of [[-66, 64, '#16a34a'], [-66, 80, '#1d4ed8']] as const) {
      cyl(fx, 4.5, fz, 0.07, 9, mat('#94a3b8', 0.4));
      box(fx + 1.2, 8, fz, 2.4, 1.5, 0.06, mat(cor, 0.85));
    }
    mergeStaticGroup(g);
    this.scene.add(g);
    this.registerLod('props_rua', 0, 0, g, makeStreetPropsLow(), makeLodEmpty(), 1.35, 'prop');
  }

  /**
   * Praia de Porto das Palmeiras VIVA (correção do print 17/12 17:50:
   * areia bege chapada, mar sumido, props minúsculos/flutuando).
   * Agora: areia texturizada em rampa descendo pro mar, faixa molhada
   * brilhante, espuma na beira certa, fileiras de guarda-sol/cadeira/
   * toalha, coqueiros procedurais ao longo do calçadão, quiosques,
   * salva-vidas, rede de vôlei, barcos ancorados, pousadas da orla e
   * postes do calçadão. Tudo fundido (mergeStaticGroup) = poucos
   * desenhos; colisores vêm de BEACH_PROPS nos mesmos pontos.
   */
  private buildBeach(maxAniso: number): void {
    const g = new THREE.Group();
    const mat = (c: string, r = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: r });
    // Calçadão português ondulado (pedrinhas preto/branco, textura original)
    const boardwalk = new THREE.Mesh(
      scaleBoxUv(new THREE.BoxGeometry(7, 0.09, 460), 0.65, 460 / 5.5),
      new THREE.MeshStandardMaterial({ map: createCalcadaoTexture(maxAniso), roughness: 0.9 })
    );
    boardwalk.position.set(1938, 0.05, 1700);
    boardwalk.receiveShadow = true;
    g.add(boardwalk);
    const beachTactile = new THREE.Mesh(
      scaleBoxUv(new THREE.BoxGeometry(0.55, 0.05, 456), 0.5, 456 / 1.1),
      new THREE.MeshStandardMaterial({ map: createTactileTexture(maxAniso), roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })
    );
    beachTactile.position.set(1940.8, 0.11, 1700);
    g.add(beachTactile);
    // ---- Areia texturizada em rampa até dentro do mar ----
    const sandProfile = (wx: number) => {
      const t = THREE.MathUtils.smoothstep(wx, 1970, 2016);
      const ramp = 0.04 - t * 1.12;
      // Terreno do chunk desce -(x-1980)/220*3.4: areia fica por cima dele
      const terrain = wx > 1980 ? -((wx - 1980) / 220) * 3.4 + 0.04 : 0.04;
      return Math.max(ramp, terrain);
    };
    const makeSand = (cx: number, wdt: number, wet: boolean, yOff: number) => {
      const geo = new THREE.PlaneGeometry(wdt, 470, 26, 40);
      geo.rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const wx = cx + pos.getX(i);
        const wz = 1700 + pos.getZ(i);
        let y = sandProfile(wx) + yOff;
        // Duninhas suaves longe da água (não na faixa dos guarda-sóis)
        if (wx < 1972) y += Math.max(0, Math.sin(wz * 0.045 + wx * 0.11)) * 0.13;
        pos.setY(i, y);
      }
      geo.computeVertexNormals();
      const tex = createSandTexture(maxAniso, wet);
      tex.repeat.set(wdt / 7, 470 / 7);
      const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        map: tex, roughness: wet ? 0.32 : 0.94,
      }));
      mesh.position.set(cx, 0, 1700);
      mesh.receiveShadow = true;
      mesh.userData.keep = true; // 1 desenho, sem fundir (textura própria)
      return mesh;
    };
    g.add(makeSand(1984, 112, false, 0));
    g.add(makeSand(2002, 38, true, 0.018)); // faixa molhada brilhante
    // ---- Coqueiros procedurais ao longo do calçadão e da areia ----
    const trunkMat = mat('#8a6a42', 0.95);
    const frondMat = mat('#1faa4e', 0.9);
    const frondMat2 = mat('#35c75e', 0.9);
    const cocoMat = mat('#6b8f3a', 0.8);
    let pseed = 987654;
    const prand = () => {
      pseed = (pseed * 1103515245 + 12345) & 0x7fffffff;
      return pseed / 0x7fffffff;
    };
    const palmAt = (x: number, z: number, scale: number) => {
      const y = Math.max(0, sandProfile(x));
      const lean = (prand() - 0.5) * 0.35 + 0.12; // inclina pro mar
      let px = x;
      let py = y;
      for (let i = 0; i < 4; i++) {
        const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.24, 1.5, 6), trunkMat);
        px += lean * 0.55;
        py += 1.32;
        seg.position.set(px, py, z);
        seg.rotation.z = -lean * 0.55;
        seg.scale.setScalar(scale);
        g.add(seg);
      }
      const topX = px + lean * 0.5;
      const topY = py + 0.85;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + prand() * 0.5;
        const frond = new THREE.Mesh(new THREE.ConeGeometry(0.85, 3.1, 5), i % 2 ? frondMat : frondMat2);
        frond.position.set(topX + Math.cos(a) * 1.35 * scale, topY - 0.25, z + Math.sin(a) * 1.35 * scale);
        frond.rotation.set(Math.sin(a) * 1.45, 0, -Math.cos(a) * 1.45);
        frond.scale.set(1, scale, 0.5);
        g.add(frond);
      }
      for (let i = 0; i < 3; i++) {
        const coco = new THREE.Mesh(new THREE.SphereGeometry(0.21, 7, 6), cocoMat);
        coco.position.set(topX + (prand() - 0.5) * 0.7, topY - 0.45, z + (prand() - 0.5) * 0.7);
        g.add(coco);
      }
    };
    for (let z = 1492; z <= 1912; z += 30) palmAt(1945 + (prand() - 0.5) * 3, z + prand() * 8, 0.95 + prand() * 0.35);
    for (const [x, z] of [[1964, 1548], [1958, 1668], [1966, 1832], [1956, 1896], [1976, 1696], [1984, 1752], [1970, 1608], [1988, 1876]] as const) palmAt(x, z, 1.05);
    // ---- Postes do calçadão (acendem à noite) + bancos ----
    const lampMat = this.streetLampMat ?? mat('#fff2c8', 0.4);
    for (let z = 1500; z <= 1900; z += 40) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 5.2, 6), mat('#3f4a52', 0.55));
      pole.position.set(1934.5, 2.6, z);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.12, 0.12), mat('#3f4a52', 0.55));
      arm.position.set(1935.3, 5.15, z);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 6), lampMat);
      lamp.position.set(1936, 5.0, z);
      const bench = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.12, 2.4), mat('#8a5a34', 0.9));
      bench.position.set(1936.2, 0.55, z + 14);
      g.add(pole, arm, lamp, bench);
    }
    // Placa de boas-vindas da orla
    for (const dz of [-4.2, 4.2]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 4.6, 6), mat('#6b4423', 0.9));
      post.position.set(1942, 2.3, 1700 + dz);
      g.add(post);
    }
    const welcome = new THREE.Mesh(new THREE.PlaneGeometry(9.5, 1.5),
      new THREE.MeshStandardMaterial({ map: createSignTexture('PORTO DAS PALMEIRAS', '#0369a1', '#ffffff', maxAniso), side: THREE.DoubleSide }));
    welcome.position.set(1942, 4.1, 1700);
    welcome.rotation.y = Math.PI / 2;
    const welcomeBack = welcome.clone();
    welcomeBack.position.x = 1941.9;
    welcomeBack.rotation.y = -Math.PI / 2;
    g.add(welcome, welcomeBack);
    // ---- Props com colisor (guarda-sol, quiosque, salva-vidas, pousada) ----
    const umbrellaColors = ['#ef4444', '#facc15', '#0ea5e9', '#22c55e', '#f97316', '#ec4899'];
    const pousadaColors = ['#fde68a', '#bae6fd', '#fecaca', '#bbf7d0', '#f5f0e1', '#fbcfe8'];
    BEACH_PROPS.forEach((pr, idx) => {
      const y = pr.kind === 'pousada_praia' ? 0 : sandProfile(pr.x) + 0.02;
      if (pr.kind === 'guarda_sol') {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.5, 6), mat('#f8fafc', 0.5));
        pole.position.set(pr.x, y + 1.25, pr.z);
        pole.rotation.z = 0.1;
        const top = new THREE.Mesh(new THREE.ConeGeometry(2.0, 0.7, 10),
          mat(umbrellaColors[idx % umbrellaColors.length], 0.7));
        top.position.set(pr.x + 0.14, y + 2.55, pr.z);
        top.rotation.z = 0.1;
        top.castShadow = !this.isSoftwareGl;
        const chair = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 1.55), mat('#f8fafc', 0.7));
        chair.position.set(pr.x + 1.5, y + 0.34, pr.z + 0.4);
        chair.rotation.x = -0.35;
        const towel = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.05, 2.1),
          mat(umbrellaColors[(idx + 3) % umbrellaColors.length], 0.95));
        towel.position.set(pr.x - 1.5, y + 0.06, pr.z - 0.5);
        towel.rotation.y = prand() * 0.7;
        const cooler = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.45), mat('#38bdf8', 0.6));
        cooler.position.set(pr.x + 0.4, y + 0.26, pr.z + 1.5);
        g.add(pole, top, chair, towel, cooler);
      } else if (pr.kind === 'coqueiro') {
        palmAt(pr.x, pr.z, 1.15);
      } else if (pr.kind === 'quiosque_praia') {
        const base = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 2.6, 10), mat('#fef3c7'));
        base.position.set(pr.x, y + 1.3, pr.z);
        const counter = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.65, 0.16, 10), mat('#b45309', 0.8));
        counter.position.set(pr.x, y + 1.35, pr.z);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(3.5, 1.7, 10), mat('#c2691e', 0.95));
        roof.position.set(pr.x, y + 3.6, pr.z);
        roof.castShadow = !this.isSoftwareGl;
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.85),
          new THREE.MeshStandardMaterial({ map: createSignTexture('QUIOSQUE DA PRAIA', '#0369a1', '#ffffff', maxAniso), side: THREE.DoubleSide }));
        sign.position.set(pr.x + 2.45, y + 2.35, pr.z);
        sign.rotation.y = Math.PI / 2;
        for (let i = 0; i < 4; i++) {
          const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.75, 7), mat('#f97316', 0.8));
          const a = -0.9 + i * 0.6;
          stool.position.set(pr.x + Math.cos(a) * 3.2, y + 0.38, pr.z + Math.sin(a) * 3.2);
          g.add(stool);
        }
        g.add(base, counter, roof, sign);
      } else if (pr.kind === 'salva_vidas') {
        for (const [dx, dz] of [[-0.85, -0.85], [0.85, -0.85], [-0.85, 0.85], [0.85, 0.85]] as const) {
          const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.9, 6), mat('#92400e'));
          leg.position.set(pr.x + dx, y + 1.45, pr.z + dz);
          g.add(leg);
        }
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(2.4, 1.6, 2.4), mat('#f8fafc', 0.6));
        cabin.position.set(pr.x, y + 3.6, pr.z);
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.42, 2.45), mat('#dc2626', 0.65));
        stripe.position.set(pr.x, y + 3.05, pr.z);
        const roof = new THREE.Mesh(new THREE.ConeGeometry(2.2, 1.0, 4), mat('#dc2626', 0.7));
        roof.position.set(pr.x, y + 4.9, pr.z);
        roof.rotation.y = Math.PI / 4;
        roof.castShadow = !this.isSoftwareGl;
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.85, 0.06),
          new THREE.MeshStandardMaterial({ color: '#dc2626', emissive: '#7f1d1d', emissiveIntensity: 0.5 }));
        cross.position.set(pr.x + 1.24, y + 3.7, pr.z);
        const ramp = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 1.1), mat('#b45309', 0.9));
        ramp.position.set(pr.x - 2.6, y + 1.35, pr.z);
        ramp.rotation.z = 0.62;
        g.add(cabin, stripe, roof, cross, ramp);
      } else if (pr.kind === 'pousada_praia') {
        const hgt = 9 + (idx % 3) * 2.6;
        const body = new THREE.Mesh(
          scaleBoxUv(new THREE.BoxGeometry(15, hgt, 20), 4.2, hgt / 3.4),
          new THREE.MeshStandardMaterial({
            map: createFacadeTexture(pousadaColors[idx % pousadaColors.length], maxAniso, 171240 + idx),
            roughness: 0.85,
          })
        );
        body.position.set(pr.x, hgt / 2, pr.z);
        body.castShadow = !this.isSoftwareGl;
        const roof = new THREE.Mesh(new THREE.ConeGeometry(13.5, 4.4, 4), mat('#c2410c', 0.95));
        roof.position.set(pr.x, hgt + 2.2, pr.z);
        roof.rotation.y = Math.PI / 4;
        roof.scale.set(0.72, 1, 1);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(8.5, 1.3),
          new THREE.MeshStandardMaterial({
            map: createSignTexture(idx % 2 ? 'POUSADA BEIRA-MAR' : 'HOTEL PALMEIRAS', '#0369a1', '#ffffff', maxAniso),
            side: THREE.DoubleSide,
          }));
        sign.position.set(pr.x + 7.7, hgt - 1.2, pr.z);
        sign.rotation.y = Math.PI / 2;
        g.add(body, roof, sign);
      }
    });
    // ---- Rede de vôlei + bola + castelinho de areia ----
    for (const dz of [-4.5, 4.5]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 2.6, 6), mat('#e2e8f0', 0.5));
      post.position.set(1969, 1.3, 1660 + dz);
      g.add(post);
    }
    const net = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.05),
      new THREE.MeshBasicMaterial({ color: '#f8fafc', transparent: true, opacity: 0.38, side: THREE.DoubleSide, depthWrite: false }));
    net.position.set(1969, 1.75, 1660);
    net.rotation.y = Math.PI / 2;
    net.userData.keep = true;
    g.add(net);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.34, 10, 8), mat('#facc15', 0.55));
    ball.position.set(1972.5, 0.36, 1654);
    g.add(ball);
    for (const [dx, dz, hgt] of [[0, 0, 0.85], [0.85, 0.3, 0.6], [-0.8, 0.35, 0.65]] as const) {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.55, hgt, 8), mat('#e3c184', 0.95));
      tower.position.set(1976 + dx, hgt / 2, 1756 + dz);
      g.add(tower);
    }
    // Conchinhas/estrelas-do-mar espalhadas (fundidas, custo ~zero)
    const shellMats = [mat('#f6e3ce', 0.8), mat('#f59e0b', 0.8), mat('#e8a7a0', 0.8)];
    for (let i = 0; i < 110; i++) {
      const sx = 1952 + prand() * 46;
      const sz = 1490 + prand() * 430;
      const shell = new THREE.Mesh(new THREE.SphereGeometry(0.1 + prand() * 0.13, 6, 5), shellMats[i % 3]);
      shell.position.set(sx, Math.max(0.02, sandProfile(sx)) + 0.05, sz);
      shell.scale.y = 0.45;
      g.add(shell);
    }
    // ---- Barcos de pesca ancorados no mar ----
    for (const [bx, bz, cor] of [[2062, 1596, '#0ea5e9'], [2078, 1828, '#ef4444'], [2054, 1908, '#22c55e']] as const) {
      const hull = new THREE.Mesh(new THREE.BoxGeometry(7.5, 1.5, 2.6), mat(cor, 0.65));
      hull.position.set(bx, -0.15, bz);
      hull.rotation.y = 0.4;
      const bow = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.6, 4), mat(cor, 0.65));
      bow.position.set(bx + 4.6, -0.15, bz - 1.8);
      bow.rotation.set(0, 0.4, -Math.PI / 2);
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, 6.5, 6), mat('#8a5a34', 0.9));
      mast.position.set(bx, 3.4, bz);
      const cabinB = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.5, 2.0), mat('#f8fafc', 0.7));
      cabinB.position.set(bx - 1.6, 1.2, bz + 0.6);
      cabinB.rotation.y = 0.4;
      g.add(hull, bow, mast, cabinB);
    }
    // ---- Espuma das ondas NA BEIRA certa (antes ficava embaixo da areia) ----
    for (const [i, baseX] of [1996, 2004, 2013, 2024, 2038].entries()) {
      const foam = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4 + i * 0.7, 470),
        new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.55, depthWrite: false })
      );
      foam.rotation.x = -Math.PI / 2;
      foam.position.set(baseX, -0.42, 1700);
      foam.renderOrder = 2;
      g.add(foam);
      foam.userData.keep = true;
      this.foamMeshes.push({ mesh: foam, baseX, phase: i * 1.3 });
    }
    // Espuma nas margens do rio perto da ponte central
    for (const fz of [582, 658]) {
      const foam = new THREE.Mesh(
        new THREE.PlaneGeometry(420, 2.6),
        new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.4, depthWrite: false })
      );
      foam.rotation.x = -Math.PI / 2;
      foam.position.set(0, -0.3, fz);
      g.add(foam);
      this.foamMeshes.push({ mesh: foam, baseX: 0, phase: fz });
    }
    this.scene.add(g);
    mergeStaticGroup(g);
    this.registerLod('praia_orla', 1955, 1700, g, makeBeachLow(), makeBeachBillboard(), 1.9, 'praia');
  }

  private buildHouseSigns(maxAniso: number): void {
    for (const loc of WORLD_LOCATIONS) {
      if (loc.category !== 'moradia') continue;
      const d = doorwayFor(loc);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(3.6, 1.15),
        new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.5 })
      );
      sign.position.set(
        loc.x + d.outX * (d.frontDist + 3.35) + d.outZ * 3.4,
        groundHeightAt(loc.x, loc.z) + 1.75,
        loc.z + d.outZ * (d.frontDist + 3.35) - d.outX * 3.4
      );
      sign.rotation.y = d.faceAngle;
      this.scene.add(sign);
      this.houseSigns.set(loc.id, sign);
      this.refreshHouseSign(loc, maxAniso);
    }
  }

  private refreshHouseSign(loc: WorldLocation, maxAniso = 4): void {
    const sign = this.houseSigns.get(loc.id);
    if (!sign) return;
    const owned = (this.profile.ownedHouses ?? []).includes(loc.id);
    const text = owned
      ? `🏠 Casa de ${'IIBERTOX'}`
      : `À VENDA · R$ ${housePrice(loc).toLocaleString('pt-BR')}`;
    const m = sign.material as THREE.MeshStandardMaterial;
    m.map = createSignTexture(text, owned ? '#166534' : '#facc15', owned ? '#ffffff' : '#7c2d12', maxAniso);
    m.needsUpdate = true;
  }

  private buildRain(): void {
    const count = 900;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 90;
      pos[i * 3 + 1] = Math.random() * 35;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 90;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.rain = new THREE.Points(geo, new THREE.PointsMaterial({
      color: '#bfdbfe', size: 0.16, transparent: true, opacity: 0.75,
    }));
    this.rain.visible = false;
    this.scene.add(this.rain);
  }

  /** Respingo ao entrar na água / bater na superfície. */
  private splashBurst(x: number, y: number, z: number, big = false): void {
    if (this.splash) {
      this.scene.remove(this.splash.points);
      this.splash.points.geometry.dispose();
    }
    const count = big ? 90 : 45;
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      vel[i * 3] = (Math.random() - 0.5) * 3.4;
      vel[i * 3 + 1] = 2.2 + Math.random() * 3.2;
      vel[i * 3 + 2] = (Math.random() - 0.5) * 3.4;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({
      color: '#e0f2fe', size: 0.17, transparent: true, opacity: 0.95,
    }));
    this.scene.add(points);
    this.splash = { points, vel, life: 0.85 };
  }

  private clockLabel(): string {
    const h = Math.floor(this.clockMin / 60) % 24;
    const m = Math.floor(this.clockMin % 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  private addCrime(stars: number, msg?: string): void {
    if (this.arrest || this.deathPhase !== 'none') return;
    if (this.crimeCooldown > 0 && stars <= 1) return;
    this.crimeCooldown = stars >= 3 ? 2.5 : 6;
    this.profile.wantedStars = crimeStars(this.profile.wantedStars, stars);
    this.profile.wantedDecayTimer = 30;
    if (msg) this.showToast(msg);
    this.emitHud();
  }


  // ================= v2.6: DANO / MORTE / PRISÃO =================
  private isControlLocked(): boolean {
    return this.deathPhase !== 'none' || Boolean(this.arrest);
  }

  private ensureHandcuffs(): THREE.Group {
    if (!this.handcuffs) {
      const g = new THREE.Group();
      const metal = new THREE.MeshStandardMaterial({ color: '#cbd5e1', roughness: 0.25, metalness: 0.85 });
      for (const x of [-0.11, 0.11]) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.018, 8, 18), metal);
        ring.position.set(x, 0, 0);
        ring.rotation.y = Math.PI / 2;
        g.add(ring);
      }
      const chain = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.025, 0.025), metal);
      g.add(chain);
      g.position.set(0, 0.94, -0.34);
      g.visible = false;
      this.playerRig.bodyGroup.add(g);
      this.handcuffs = g;
    }
    return this.handcuffs;
  }

  private bloodBurst(x: number, y: number, z: number, strength = 0.6): void {
    if (this.hitFx) {
      this.scene.remove(this.hitFx.points);
      this.hitFx.points.geometry.dispose();
      (this.hitFx.points.material as THREE.Material).dispose();
    }
    const count = Math.floor(16 + strength * 24);
    const pos = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = x; pos[i * 3 + 1] = y; pos[i * 3 + 2] = z;
      vel[i * 3] = (Math.random() - 0.5) * 2.6;
      vel[i * 3 + 1] = Math.random() * 2.2;
      vel[i * 3 + 2] = (Math.random() - 0.5) * 2.6;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({
      color: '#b91c1c', size: 0.11, transparent: true, opacity: 0.95,
    }));
    this.scene.add(points);
    this.hitFx = { points, vel, life: 0.55 };
  }

  private updateHitFx(dt: number): void {
    if (!this.hitFx) return;
    const pos = this.hitFx.points.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      this.hitFx.vel[i * 3 + 1] -= 7.5 * dt;
      pos.setXYZ(i,
        pos.getX(i) + this.hitFx.vel[i * 3] * dt,
        pos.getY(i) + this.hitFx.vel[i * 3 + 1] * dt,
        pos.getZ(i) + this.hitFx.vel[i * 3 + 2] * dt);
    }
    pos.needsUpdate = true;
    this.hitFx.life -= dt;
    (this.hitFx.points.material as THREE.PointsMaterial).opacity = Math.max(0, this.hitFx.life / 0.55);
    if (this.hitFx.life <= 0) {
      this.scene.remove(this.hitFx.points);
      this.hitFx.points.geometry.dispose();
      (this.hitFx.points.material as THREE.Material).dispose();
      this.hitFx = null;
    }
  }

  /** Dano central do jogador: colete, flash, direção, trauma e morte. */
  private hurtPlayer(
    amount: number,
    cause: string,
    sourceX?: number,
    sourceZ?: number,
    opts: { ignoreArmor?: boolean; silent?: boolean } = {}
  ): boolean {
    if (amount <= 0 || this.deathPhase !== 'none' || this.screen !== 'playing') return false;
    if (this.arrest && this.arrest.phase !== 'hands' && this.arrest.phase !== 'approach') return false;
    const result = damagePlayerProfile(this.profile, amount, Boolean(opts.ignoreArmor));
    this.profile = result.profile;
    this.lastDamageCause = cause;
    this.damageFlash = Math.min(1, 0.38 + amount / 42 + (this.profile.hp <= 30 ? 0.25 : 0));
    if (sourceX !== undefined && sourceZ !== undefined) {
      const sourceYaw = Math.atan2(sourceX - this.playerX, sourceZ - this.playerZ);
      const forwardYaw = this.camYaw + Math.PI;
      let rel = sourceYaw - forwardYaw;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      this.damageAngle = -rel * 180 / Math.PI;
    } else {
      this.damageAngle = null;
    }
    this.trauma = Math.min(1, this.trauma + Math.min(0.65, 0.16 + amount / 55));
    if (!opts.silent) audioEngine.playPunch();
    if (result.died) {
      this.beginDeath(cause);
    } else if (this.profile.hp <= 30 && amount >= 4) {
      this.showToast('🩸 Vida baixa! Procure hospital, comida ou SAMU');
    }
    this.emitHud();
    return result.died;
  }

  private healPlayer(amount: number, message?: string): void {
    if (this.deathPhase !== 'none') return;
    this.profile.hp = Math.min(this.profile.maxHp, this.profile.hp + amount);
    this.damageFlash = Math.max(0, this.damageFlash - 0.45);
    if (message) this.showToast(message);
    this.emitHud();
  }

  private beginDeath(cause: string): void {
    if (this.deathPhase !== 'none') return;
    this.deathPhase = 'falling';
    this.deathTimer = 0;
    this.deathCause = cause;
    this.gameOverReason = cause;
    if (this.arrest) {
      this.arrest.officer.arrestControlled = false;
      this.arrest.officer.state.behavior = 'patrulhando';
      this.arrest.officer.state.actionState = 'idle';
      this.arrest.officer.rig.group.visible = true;
      this.arrest.vehicle.state.sirenActive = false;
      this.arrest.vehicle.state.speed = 0;
    }
    this.arrest = null;
    this.ensureHandcuffs().visible = false;
    this.isAiming = false;
    this.isCrouching = false;
    this.keys.clear();
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.virtualThrottle = 0;
    if (this.currentVehicle) {
      const v = this.currentVehicle;
      v.state.occupiedByPlayer = false;
      v.state.speed = 0;
      v.state.sirenActive = false;
      this.currentVehicle = null;
      this.playerX = v.state.x + Math.cos(v.state.yaw) * 2.3;
      this.playerZ = v.state.z - Math.sin(v.state.yaw) * 2.3;
    }
    this.playerY = this.interiorLocation ? 0.14 : groundHeightAt(this.playerX, this.playerZ);
    this.playerVy = 0;
    this.playerGrounded = true;
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.playerActionState = 'morto';
    audioEngine.playCrash(0.65);
    this.emitHud();
  }

  private updateDeath(dt: number): void {
    if (this.deathPhase === 'none') return;
    this.deathTimer += dt;
    const fall = Math.min(1, this.deathTimer / 1.15);
    const ease = 1 - Math.pow(1 - fall, 3);
    this.playerActionState = 'morto';
    const pose = computeCharacterPose('morto', 0, this.elapsedSim, false);
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.playerX, this.playerY + 0.18 * ease, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.applyPose(this.playerRig, pose, 'morto');
    this.playerRig.bodyGroup.rotation.x = -Math.PI / 2 * ease;
    this.playerRig.bodyGroup.position.y = 0.05 * ease;
    this.playerRig.weaponMesh.visible = false;
    this.damageFlash = Math.max(0.55, this.damageFlash - dt * 0.18);
    if (this.deathPhase === 'falling' && this.deathTimer >= 1.35) {
      this.deathPhase = 'dead';
      const settled = settleDeath(this.profile);
      this.profile = settled.profile;
      this.deathCashLost = settled.cashLost;
      this.hospitalBill = settled.hospitalBill;
      this.hospitalBillPaid = settled.billPaid;
      this.saveProfile();
      this.emitHud();
    }
    if (this.deathPhase === 'dead' && this.deathTimer >= 8.5) this.wakeFromDeath();
  }

  public wakeFromDeath(): void {
    if (this.deathPhase !== 'dead' && this.deathPhase !== 'falling') return;
    if (this.deathPhase === 'falling') {
      const settled = settleDeath(this.profile);
      this.profile = settled.profile;
      this.deathCashLost = settled.cashLost;
      this.hospitalBill = settled.hospitalBill;
      this.hospitalBillPaid = settled.billPaid;
    }
    this.deathPhase = 'none';
    this.deathTimer = 0;
    this.damageFlash = 0;
    this.damageAngle = null;
    this.profile.hp = this.profile.maxHp;
    this.profile.stamina = 100;
    this.profile.wantedStars = 0;
    this.profile.wantedDecayTimer = 0;
    this.playerRig.bodyGroup.rotation.x = 0;
    this.playerRig.bodyGroup.position.y = 0;
    this.playerActionState = 'idle';
    const hospital = WORLD_LOCATIONS.find((l) => l.id === 'hospital');
    if (hospital) this.enterInterior(hospital);
    this.saveProfile();
    this.showToast(`🏥 Alta do hospital · perdeu R$ ${this.deathCashLost} do bolso · conta R$ ${this.hospitalBillPaid}/${this.hospitalBill} · banco seguro`);
    this.emitHud();
  }

  private nearestPoliceOfficer(maxDist = 999): NpcRenderNode | null {
    let best: NpcRenderNode | null = null;
    let bestD = maxDist;
    for (const n of this.npcs) {
      if (n.state.role !== 'policial' || n.state.hp <= 0 || n.jobTag) continue;
      const d = distance2D(n.state.x, n.state.z, this.playerX, this.playerZ);
      if (d < bestD) { bestD = d; best = n; }
    }
    return best;
  }

  private nearestPoliceVehicle(): VehicleRenderNode | null {
    let best: VehicleRenderNode | null = null;
    let bestD = Infinity;
    for (const v of this.vehicles) {
      if (v.state.kind !== 'policia' || v.state.occupiedByPlayer) continue;
      const d = distance2D(v.state.x, v.state.z, this.playerX, this.playerZ);
      if (d < bestD) { bestD = d; best = v; }
    }
    return best;
  }

  private canSurrenderNow(): boolean {
    if (this.arrest || this.deathPhase !== 'none' || this.profile.wantedStars <= 0) return false;
    if (this.currentVehicle || this.interiorLocation) return false;
    const officer = this.nearestPoliceOfficer(22);
    if (!officer) return false;
    const d = distance2D(officer.state.x, officer.state.z, this.playerX, this.playerZ);
    return canSurrenderToPolice({
      wantedStars: this.profile.wantedStars,
      policeDistance: d,
      inVehicle: false,
      aiming: this.isAiming,
      speed: this.lastPlayerSpeed,
    });
  }

  public surrenderToPolice(): boolean {
    if (this.arrest || this.deathPhase !== 'none' || this.profile.wantedStars <= 0) return false;
    if (this.currentVehicle) {
      this.showToast('🚔 Saia do veículo e pare pra se render');
      return false;
    }
    const officer = this.nearestPoliceOfficer(30);
    if (!officer) {
      this.showToast('🚔 Nenhum policial perto pra se render');
      return false;
    }
    this.beginArrest(officer);
    return true;
  }

  private beginArrest(officer: NpcRenderNode): void {
    if (this.arrest || this.deathPhase !== 'none') return;
    let vehicle = this.nearestPoliceVehicle();
    if (!vehicle) return;
    // Viatura de apoio para na rua perto, fora da calçada.
    const vehicleDist = distance2D(vehicle.state.x, vehicle.state.z, this.playerX, this.playerZ);
    if (vehicleDist > 58) {
      const stop = nearestRoadStop(this.playerX, this.playerZ, 15);
      vehicle.state.x = stop.x;
      vehicle.state.z = stop.z;
      vehicle.state.y = groundHeightAt(stop.x, stop.z);
      vehicle.state.yaw = stop.yaw;
      vehicle.state.speed = 0;
      vehicle.group.position.set(stop.x, vehicle.state.y, stop.z);
      vehicle.group.rotation.y = stop.yaw;
      vehicle.group.visible = true;
    }
    if (officer.state.inVehicleId) {
      officer.state.inVehicleId = null;
      officer.state.x = vehicle.state.x + Math.cos(vehicle.state.yaw) * 2.2;
      officer.state.z = vehicle.state.z - Math.sin(vehicle.state.yaw) * 2.2;
      officer.rig.group.visible = true;
    }
    officer.arrestControlled = true;
    officer.state.behavior = 'algemando';
    officer.state.fleeing = false;
    this.isAiming = false;
    this.isCrouching = false;
    this.keys.clear();
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.virtualThrottle = 0;
    this.playerActionState = 'maos_cabeca';
    this.arrest = {
      phase: 'hands',
      timer: 0,
      officer,
      vehicle,
      stars: Math.max(1, this.profile.wantedStars),
      path: [],
      pathIdx: 0,
      label: 'Parado! Polícia! Mãos na cabeça!',
    };
    const line = 'Parado! Polícia! Mãos na cabeça! Não se mexe!';
    this.voiceSubtitle = { speaker: officer.state.name, text: line };
    this.voiceTimer = 4.2;
    audioEngine.speakNpcLine(line, 'policial');
    audioEngine.playAlarm();
    this.emitHud();
  }

  private setArrestPhase(phase: NonNullable<GameEngine['arrest']>['phase'], label: string): void {
    if (!this.arrest) return;
    this.arrest.phase = phase;
    this.arrest.timer = 0;
    this.arrest.label = label;
    this.emitHud();
  }

  private moveNpcScripted(
    node: NpcRenderNode, tx: number, tz: number, speed: number, dt: number,
    action: CharacterActionState = 'andar'
  ): boolean {
    const n = node.state;
    const dx = tx - n.x;
    const dz = tz - n.z;
    const d = Math.hypot(dx, dz);
    if (d > 0.12) {
      n.yaw = Math.atan2(dx, dz);
      const step = Math.min(d, speed * dt);
      n.x += (dx / d) * step;
      n.z += (dz / d) * step;
      n.walkPhase += speed * dt * 2.15;
    }
    n.actionState = d > 0.35 ? action : 'idle';
    const y = this.interiorLocation && distance2D(n.x, n.z, -82, -24) < 16
      ? 0.14 : groundHeightAt(n.x, n.z);
    n.y = y;
    const pose = computeCharacterPose(n.actionState, n.walkPhase, this.elapsedSim, d > 0.35);
    node.rig.group.visible = true;
    node.rig.group.position.set(n.x, y, n.z);
    node.rig.group.rotation.y = n.yaw;
    node.rig.group.rotation.x = 0;
    node.rig.group.rotation.z = 0;
    node.rig.bodyGroup.position.y = pose.bodyOffsetY;
    node.rig.bodyGroup.rotation.x = pose.bodyPitch;
    node.rig.bodyGroup.rotation.z = pose.bodyRoll ?? 0;
    node.rig.leftLeg.rotation.x = pose.leftLegX;
    node.rig.rightLeg.rotation.x = pose.rightLegX;
    node.rig.leftArm.rotation.set(pose.leftArmX, 0, pose.leftArmZ ?? 0);
    node.rig.rightArm.rotation.set(pose.rightArmX, 0, pose.rightArmZ ?? 0);
    if (node.rig.leftForeArm !== node.rig.leftArm) {
      node.rig.leftForeArm.rotation.set(pose.leftForeArmX ?? 0, 0, pose.leftForeArmZ ?? 0);
    }
    if (node.rig.rightForeArm !== node.rig.rightArm) {
      node.rig.rightForeArm.rotation.set(pose.rightForeArmX ?? 0, 0, pose.rightForeArmZ ?? 0);
    }
    node.rig.weaponMesh.visible = n.role === 'policial' && action !== 'abordar';
    if (node.rig.weaponMesh.visible) poseWeaponGrip(node.rig, 'mirar', n.walkPhase);
    return d <= 0.35;
  }

  private posePlayerScripted(action: CharacterActionState, moving = false): void {
    this.playerActionState = action;
    const pose = computeCharacterPose(
      action, this.walkDistance * 2.1, this.elapsedSim, moving);
    this.playerRig.group.visible = true;
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.applyPose(this.playerRig, pose, action);
    this.playerRig.weaponMesh.visible = false;
    this.playerRig.muzzleFlash.visible = false;
  }

  private movePlayerScripted(
    tx: number, tz: number, speed: number, dt: number,
    action: CharacterActionState = 'algemado'
  ): boolean {
    const dx = tx - this.playerX;
    const dz = tz - this.playerZ;
    const d = Math.hypot(dx, dz);
    if (d > 0.1) {
      this.playerYaw = Math.atan2(dx, dz);
      const step = Math.min(d, speed * dt);
      this.playerX += (dx / d) * step;
      this.playerZ += (dz / d) * step;
      this.walkDistance += step;
    }
    this.playerY = this.interiorLocation ? 0.14 : groundHeightAt(this.playerX, this.playerZ);
    this.posePlayerScripted(action, d > 0.35);
    return d <= 0.35;
  }

  private vehicleSeat(vehicle: VehicleRenderNode, rear: boolean, side: -1 | 1): { x: number; z: number; y: number } {
    const v = vehicle.state;
    const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw);
    const rx = Math.cos(v.yaw), rz = -Math.sin(v.yaw);
    const along = rear ? -0.78 : 0.42;
    return {
      x: v.x + fx * along + rx * side * 0.38,
      z: v.z + fz * along + rz * side * 0.38,
      y: v.y + 0.38,
    };
  }

  private arrestDrivePath(vehicle: VehicleRenderNode): { x: number; z: number }[] {
    const v = vehicle.state;
    const stop = nearestRoadStop(v.x, v.z, 2);
    const path = [
      { x: stop.x, z: stop.z },
      { x: -60, z: Math.max(-60, Math.min(60, stop.z)) },
      { x: -60, z: -24 },
      { x: -68.7, z: -24 },
    ];
    return path.filter((p, i) => i === 0 || distance2D(p.x, p.z, path[i - 1].x, path[i - 1].z) > 2);
  }

  private finishArrestIntoCell(): void {
    if (!this.arrest) return;
    const stars = this.arrest.stars;
    const sentence = prisonSentence(stars, this.profile.arrests ?? 0);
    const confiscated = confiscateIllegalWeapons(this.profile);
    this.profile = {
      ...confiscated.profile,
      arrests: (this.profile.arrests ?? 0) + 1,
      prisonRemaining: sentence.seconds,
      prisonBail: sentence.bail,
      prisonStars: stars,
      wantedStars: 0,
      wantedDecayTimer: 0,
      hp: Math.max(35, this.profile.hp),
    };
    this.magAmmo = 0;
    setRigWeapon(this.playerRig, 'punho');
    this.prisonMessage = confiscated.confiscated.length
      ? `Armas apreendidas: ${confiscated.confiscated.join(', ')} · colete apreendido · sobrou só o punho.`
      : 'Sem arma ilegal pra apreender · colete apreendido · sobrou só o punho.';
    this.saveProfile();
    this.setArrestPhase('cell', 'Preso! Cela 01 — paga a fiança ou espera o tempo');
    this.showToast(`🔒 Preso por ${sentence.seconds}s · fiança R$ ${sentence.bail}`);
    this.emitHud();
  }

  private placePlayerInCell(announce = true): void {
    const delegacia = WORLD_LOCATIONS.find((l) => l.id === 'delegacia');
    if (delegacia) this.interiorLocation = delegacia;
    this.currentVehicle = null;
    this.playerX = -77.8;
    this.playerZ = -29.4;
    this.playerY = 0.14;
    this.playerVy = 0;
    this.playerGrounded = true;
    this.playerYaw = Math.atan2(-81.2 - this.playerX, -27.8 - this.playerZ);
    this.camYaw = this.playerYaw + 0.35;
    this.camPitch = 0.24;
    this.camPosCurrent.set(
      this.playerX + Math.sin(this.camYaw) * 2.9,
      this.playerY + 2.3,
      this.playerZ + Math.cos(this.camYaw) * 2.9
    );
    this.camLookCurrent.set(this.playerX, this.playerY + 1.35, this.playerZ);
    this.ensureHandcuffs().visible = true;
    this.posePlayerScripted('algemado', false);
    this.prisonGateOpen = 0;
    if (this.prisonGate) this.prisonGate.rotation.y = 0;
    if (announce) this.showToast('🔒 Você acordou na cela da delegacia');
    this.updateWorldStreaming(true);
    this.emitHud();
  }

  public payPrisonBail(): boolean {
    if ((this.profile.prisonRemaining ?? 0) <= 0) return false;
    const bail = this.profile.prisonBail ?? 0;
    const paid = payBail(this.profile, bail);
    if (!paid) {
      this.showToast(`💸 Sem saldo pra fiança de R$ ${bail} (bolso + banco)`);
      this.emitHud();
      return false;
    }
    this.profile = paid;
    this.saveProfile();
    this.beginPrisonRelease(`Fiança paga: R$ ${bail}`);
    return true;
  }

  private beginPrisonRelease(reason: string): void {
    if (this.arrest?.phase === 'release_gate' || this.arrest?.phase === 'release_walk') return;
    let officer = this.arrest?.officer ?? this.nearestPoliceOfficer(80);
    let vehicle = this.arrest?.vehicle ?? this.nearestPoliceVehicle();
    if (!officer || !vehicle) {
      this.profile.prisonRemaining = 0;
      this.profile.prisonBail = 0;
      this.profile.wantedStars = 0;
      this.ensureHandcuffs().visible = false;
      this.exitInterior();
      return;
    }
    officer.arrestControlled = true;
    officer.state.x = -80.0;
    officer.state.z = -26.7;
    officer.state.inVehicleId = null;
    officer.rig.group.visible = true;
    this.arrest = {
      phase: 'release_gate',
      timer: 0,
      officer,
      vehicle,
      stars: this.profile.prisonStars ?? 0,
      path: [
        { x: -79.0, z: -27.8 },
        { x: -80.2, z: -27.8 },
        { x: -80.2, z: -24 },
        { x: -69.5, z: -24 },
        { x: -66.5, z: -24 },
      ],
      pathIdx: 0,
      label: `${reason} · grade abrindo...`,
    };
    this.profile.prisonRemaining = 0;
    this.profile.prisonBail = 0;
    this.profile.prisonStars = 0;
    this.profile.wantedStars = 0;
    this.saveProfile();
    audioEngine.playCash();
    this.emitHud();
  }

  private updatePrison(dt: number): void {
    if ((this.profile.prisonRemaining ?? 0) <= 0) return;
    if (!this.arrest || this.arrest.phase === 'cell') {
      this.profile.prisonRemaining = Math.max(0, (this.profile.prisonRemaining ?? 0) - dt);
      this.prisonSaveAccum += dt;
      if (this.prisonSaveAccum >= 2) {
        this.prisonSaveAccum = 0;
        this.saveProfile();
      }
      // Grade fechada: preso anda só dentro da cela.
      this.playerX = Math.max(-80.72, Math.min(-74.68, this.playerX));
      this.playerZ = Math.max(-31.22, Math.min(-27.58, this.playerZ));
      this.playerY = 0.14;
      this.ensureHandcuffs().visible = true;
      if ((this.profile.prisonRemaining ?? 0) <= 0) {
        this.beginPrisonRelease('Tempo cumprido');
      }
    }
  }

  private updateArrest(dt: number): void {
    const a = this.arrest;
    if (!a) return;
    a.timer += dt;
    const officer = a.officer;
    const vehicle = a.vehicle;
    vehicle.state.sirenActive = a.phase !== 'cell';
    if (this.prisonGate) {
      const target = a.phase === 'release_gate' || a.phase === 'release_walk' ||
        (a.phase === 'enter_station' && a.pathIdx >= 3) ? 1 : 0;
      this.prisonGateOpen += Math.sign(target - this.prisonGateOpen) * dt * 1.8;
      this.prisonGateOpen = Math.max(0, Math.min(1, this.prisonGateOpen));
      this.prisonGate.rotation.y = -this.prisonGateOpen * 1.85;
    }

    if (a.phase === 'hands') {
      this.posePlayerScripted('maos_cabeca', false);
      const behindX = this.playerX - Math.sin(this.playerYaw) * 4.2;
      const behindZ = this.playerZ - Math.cos(this.playerYaw) * 4.2;
      this.moveNpcScripted(officer, behindX, behindZ, 4.6, dt, 'mirar');
      if (a.timer >= 1.15) this.setArrestPhase('approach', 'Policial abordando por trás...');
      return;
    }
    if (a.phase === 'approach') {
      this.posePlayerScripted('maos_cabeca', false);
      const behindX = this.playerX - Math.sin(this.playerYaw) * 0.95;
      const behindZ = this.playerZ - Math.cos(this.playerYaw) * 0.95;
      const done = this.moveNpcScripted(officer, behindX, behindZ, 3.2, dt, 'abordar');
      if (done || a.timer > 3.2) {
        officer.state.x = behindX;
        officer.state.z = behindZ;
        officer.state.yaw = this.playerYaw;
        this.setArrestPhase('cuff', 'Algema fechando nas costas...');
        audioEngine.playSample('porta', 0.55);
      }
      return;
    }
    if (a.phase === 'cuff') {
      const t = Math.min(1, a.timer / 1.25);
      this.posePlayerScripted(t < 0.45 ? 'maos_cabeca' : 'algemado', false);
      this.ensureHandcuffs().visible = t >= 0.45;
      const behindX = this.playerX - Math.sin(this.playerYaw) * 0.82;
      const behindZ = this.playerZ - Math.cos(this.playerYaw) * 0.82;
      officer.state.x = behindX;
      officer.state.z = behindZ;
      officer.state.yaw = this.playerYaw;
      this.moveNpcScripted(officer, behindX, behindZ, 0, dt, 'abordar');
      if (a.timer >= 1.35) {
        a.path = [];
        a.pathIdx = 0;
        this.setArrestPhase('escort_car', 'Escoltando até a viatura...');
      }
      return;
    }
    if (a.phase === 'escort_car') {
      const door = this.vehicleSeat(vehicle, true, -1);
      const sideX = door.x + Math.cos(vehicle.state.yaw) * -1.25;
      const sideZ = door.z - Math.sin(vehicle.state.yaw) * -1.25;
      const done = this.movePlayerScripted(sideX, sideZ, 2.55, dt, 'algemado');
      const backX = this.playerX - Math.sin(this.playerYaw) * 0.85;
      const backZ = this.playerZ - Math.cos(this.playerYaw) * 0.85;
      this.moveNpcScripted(officer, backX, backZ, 2.9, dt, 'abordar');
      if (done || a.timer > 14) this.setArrestPhase('enter_car', 'Entrando no banco de trás...');
      return;
    }
    if (a.phase === 'enter_car') {
      const seat = this.vehicleSeat(vehicle, true, -1);
      const done = this.movePlayerScripted(seat.x, seat.z, 1.55, dt, 'algemado');
      this.playerY = seat.y;
      this.playerYaw = vehicle.state.yaw;
      this.posePlayerScripted('sentado_preso', false);
      const front = this.vehicleSeat(vehicle, false, 1);
      const officerDone = this.moveNpcScripted(
        officer, front.x, front.z, 2.8, dt, 'andar');
      if ((done && officerDone) || a.timer > 4.5) {
        officer.state.x = front.x;
        officer.state.z = front.z;
        officer.state.yaw = vehicle.state.yaw;
        officer.state.actionState = 'sentado';
        a.path = this.arrestDrivePath(vehicle);
        a.pathIdx = 0;
        this.setArrestPhase('drive', 'Viatura levando pra delegacia...');
        audioEngine.playSample('porta', 0.7);
      }
      return;
    }
    if (a.phase === 'drive') {
      const target = a.path[a.pathIdx];
      if (!target) {
        vehicle.state.speed = 0;
        a.path = [
          { x: -69.5, z: -24 },
          { x: -76, z: -24 },
          { x: -80.2, z: -24 },
          { x: -80.2, z: -27.8 },
          { x: -79.0, z: -27.8 },
          { x: -77.8, z: -29.4 },
        ];
        a.pathIdx = 0;
        const delegacia = WORLD_LOCATIONS.find((l) => l.id === 'delegacia');
        if (delegacia) this.interiorLocation = delegacia;
        this.setArrestPhase('enter_station', 'Chegou na delegacia · escolta pra cela...');
        return;
      }
      const dx = target.x - vehicle.state.x;
      const dz = target.z - vehicle.state.z;
      const d = Math.hypot(dx, dz);
      const totalLeft = a.path.slice(a.pathIdx).reduce((sum, p, i, arr) => {
        const prev = i === 0 ? vehicle.state : arr[i - 1];
        return sum + distance2D(prev.x, prev.z, p.x, p.z);
      }, 0);
      const speed = Math.max(8, Math.min(30, totalLeft / 11));
      if (d < 1.4) {
        a.pathIdx += 1;
      } else {
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - vehicle.state.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        vehicle.state.yaw += diff * Math.min(1, dt * 3.2);
        vehicle.state.speed = speed;
        vehicle.state.x += Math.sin(vehicle.state.yaw) * speed * dt;
        vehicle.state.z += Math.cos(vehicle.state.yaw) * speed * dt;
      }
      vehicle.state.y = groundHeightAt(vehicle.state.x, vehicle.state.z);
      vehicle.group.position.set(vehicle.state.x, vehicle.state.y, vehicle.state.z);
      vehicle.group.rotation.set(0, vehicle.state.yaw, 0);
      vehicle.group.visible = true;
      const seat = this.vehicleSeat(vehicle, true, -1);
      this.playerX = seat.x;
      this.playerZ = seat.z;
      this.playerY = seat.y;
      this.playerYaw = vehicle.state.yaw;
      this.posePlayerScripted('sentado_preso', false);
      const front = this.vehicleSeat(vehicle, false, 1);
      officer.state.x = front.x;
      officer.state.z = front.z;
      officer.state.yaw = vehicle.state.yaw;
      officer.state.actionState = 'sentado';
      officer.rig.group.visible = true;
      officer.rig.group.position.set(front.x, vehicle.state.y + 0.38, front.z);
      officer.rig.group.rotation.y = vehicle.state.yaw;
      const pose = computeCharacterPose('sentado', 0, this.elapsedSim, false);
      officer.rig.bodyGroup.position.y = pose.bodyOffsetY;
      officer.rig.bodyGroup.rotation.x = pose.bodyPitch;
      officer.rig.leftLeg.rotation.x = pose.leftLegX;
      officer.rig.rightLeg.rotation.x = pose.rightLegX;
      officer.rig.leftArm.rotation.set(-0.75, 0, 0.18);
      officer.rig.rightArm.rotation.set(-0.75, 0, -0.18);
      officer.rig.weaponMesh.visible = false;
      this.updateWorldStreaming(false);
      return;
    }
    if (a.phase === 'enter_station') {
      const target = a.path[a.pathIdx];
      if (!target) {
        this.placePlayerInCell(false);
        officer.state.x = -80.0;
        officer.state.z = -26.7;
        officer.state.yaw = Math.atan2(this.playerX - officer.state.x, this.playerZ - officer.state.z);
        this.moveNpcScripted(officer, officer.state.x, officer.state.z, 0, dt, 'abordar');
        this.finishArrestIntoCell();
        return;
      }
      const done = this.movePlayerScripted(target.x, target.z, 2.35, dt, 'algemado');
      const backX = this.playerX - Math.sin(this.playerYaw) * 0.85;
      const backZ = this.playerZ - Math.cos(this.playerYaw) * 0.85;
      if (a.pathIdx < 4) this.moveNpcScripted(officer, backX, backZ, 2.7, dt, 'abordar');
      else this.moveNpcScripted(officer, -80.0, -26.7, 2.4, dt, 'abordar');
      if (done) a.pathIdx += 1;
      return;
    }
    if (a.phase === 'cell') {
      this.ensureHandcuffs().visible = true;
      this.moveNpcScripted(officer, -80.0, -26.7, 1.8, dt, 'abordar');
      return;
    }
    if (a.phase === 'release_gate') {
      this.posePlayerScripted('algemado', false);
      this.moveNpcScripted(officer, -80.0, -26.7, 1.8, dt, 'abordar');
      if (a.timer >= 1.15) {
        this.ensureHandcuffs().visible = false;
        this.setArrestPhase('release_walk', 'Solto! Saindo pela porta da delegacia...');
      }
      return;
    }
    if (a.phase === 'release_walk') {
      const target = a.path[a.pathIdx];
      if (!target) {
        officer.arrestControlled = false;
        officer.state.behavior = 'patrulhando';
        officer.state.actionState = 'idle';
        this.arrest = null;
        this.interiorLocation = null;
        this.playerY = groundHeightAt(this.playerX, this.playerZ);
        this.playerActionState = 'idle';
        this.profile.wantedStars = 0;
        this.camYaw = this.playerYaw - Math.PI * 0.72;
        this.camPitch = 0.28;
        this.camPosCurrent.set(
          this.playerX + Math.sin(this.camYaw) * 6.4,
          this.playerY + 3.8,
          this.playerZ + Math.cos(this.camYaw) * 6.4
        );
        this.camLookCurrent.set(this.playerX, this.playerY + 1.7, this.playerZ);
        this.saveProfile();
        this.showToast('✅ Solto da delegacia, sem estrela');
        this.emitHud();
        return;
      }
      const done = this.movePlayerScripted(target.x, target.z, 3.1, dt, 'andar');
      const backX = this.playerX - Math.sin(this.playerYaw) * 1.15;
      const backZ = this.playerZ - Math.cos(this.playerYaw) * 1.15;
      if (a.pathIdx < a.path.length - 1) {
        this.moveNpcScripted(officer, backX, backZ, 3.2, dt, 'andar');
      }
      if (done) a.pathIdx += 1;
    }
  }

  private damageNpc(
    node: NpcRenderNode, amount: number, sourceX: number, sourceZ: number,
    opts: { byPlayer?: boolean; runOver?: boolean } = {}
  ): boolean {
    if (node.state.hp <= 0) return false;
    node.hitFlash = 0.22;
    this.bloodBurst(node.state.x, groundHeightAt(node.state.x, node.state.z) + 1.15, node.state.z,
      Math.min(1, amount / 45));
    if (node.gangGroup) {
      this.damageGangMember(node, amount);
      if (opts.byPlayer && node.state.hp <= 0) this.addCrime(2, '🚔 Matou! Polícia atrás de você');
      else if (opts.byPlayer) this.addCrime(1, '🚔 Atirou em pessoa!');
      return node.state.hp <= 0;
    }
    node.state.hp = Math.max(0, node.state.hp - amount);
    const dx = node.state.x - sourceX;
    const dz = node.state.z - sourceZ;
    const d = Math.max(0.1, Math.hypot(dx, dz));
    node.pushX = (node.pushX ?? 0) + (dx / d) * (opts.runOver ? 6 : 2.4);
    node.pushZ = (node.pushZ ?? 0) + (dz / d) * (opts.runOver ? 6 : 2.4);
    if (node.state.hp <= 0) {
      node.deadTimer = 0;
      node.state.behavior = 'morto';
      node.state.actionState = 'morto';
      node.state.fleeing = false;
      node.rig.weaponMesh.visible = false;
      node.rig.muzzleFlash.visible = false;
      if (opts.byPlayer) {
        this.addCrime(node.state.role === 'policial' ? 4 : 3,
          node.state.role === 'policial' ? '🚔 Matou policial! Procurado máximo' : '🚔 Matou uma pessoa!');
      }
      this.showToast(`💀 ${node.state.name} caiu`);
    } else {
      node.state.fleeing = node.state.role !== 'policial';
      if (opts.byPlayer) {
        this.addCrime(node.state.role === 'policial' ? 3 : 1,
          node.state.role === 'policial' ? '🚔 Atirou na polícia!' : '🚔 Atirou em pessoa!');
      }
    }
    this.emitHud();
    return node.state.hp <= 0;
  }

  private updateNpcDamageState(node: NpcRenderNode, dt: number): boolean {
    if (node.hitFlash && node.hitFlash > 0) {
      node.hitFlash -= dt;
      node.rig.group.scale.setScalar((node.scale ?? 1) * 1.035);
    } else {
      node.rig.group.scale.setScalar(node.scale ?? 1);
    }
    if (node.gangGroup || node.state.hp > 0) return false;
    node.deadTimer = (node.deadTimer ?? 0) + dt;
    node.state.behavior = 'morto';
    node.state.actionState = 'morto';
    node.rig.group.visible = true;
    node.rig.group.position.set(
      node.state.x, groundHeightAt(node.state.x, node.state.z) + 0.18, node.state.z);
    node.rig.group.rotation.y = node.state.yaw;
    const pose = computeCharacterPose('morto', 0, this.elapsedSim, false);
    this.applyPose(node.rig, pose, 'morto');
    node.rig.bodyGroup.rotation.x = -Math.PI / 2;
    node.rig.weaponMesh.visible = false;
    if ((node.deadTimer ?? 0) > 35) {
      node.state.hp = node.homeHp ?? 80;
      node.state.x = node.homeX ?? node.state.x;
      node.state.z = node.homeZ ?? node.state.z;
      node.state.fleeing = false;
      node.state.behavior = 'passeando';
      node.state.actionState = 'idle';
      node.deadTimer = 0;
      node.rig.bodyGroup.rotation.x = 0;
    }
    return true;
  }

  private policeShoot(officer: NpcRenderNode, dist: number): void {
    const n = officer.state;
    n.yaw = Math.atan2(this.playerX - n.x, this.playerZ - n.z);
    n.actionState = 'atirar';
    officer.rig.weaponMesh.visible = true;
    poseWeaponGrip(officer.rig, 'atirar', n.walkPhase);
    officer.rig.muzzleFlash.visible = true;
    officer.gangFlash = 0.07;
    const fromX = n.x + Math.sin(n.yaw) * 0.55;
    const fromZ = n.z + Math.cos(n.yaw) * 0.55;
    const fromY = groundHeightAt(n.x, n.z) + 1.38;
    const blocked = bulletBlocked(fromX, fromZ, this.playerX, this.playerZ, fromY);
    const spread = blocked ? 0 : (Math.random() - 0.5) * 1.7;
    const toX = blocked ? (fromX + this.playerX) / 2 : this.playerX + spread;
    const toZ = blocked ? (fromZ + this.playerZ) / 2 : this.playerZ + spread * 0.6;
    const toY = this.playerY + 1.2;
    const len = Math.max(0.5, Math.hypot(toX - fromX, toY - fromY, toZ - fromZ));
    const tracer = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.05, len),
      new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.95 })
    );
    tracer.position.set((fromX + toX) / 2, (fromY + toY) / 2, (fromZ + toZ) / 2);
    tracer.lookAt(toX, toY, toZ);
    this.scene.add(tracer);
    this.tracers.push({ mesh: tracer, life: 0.1 });
    audioEngine.playShot();
    if (blocked) return;
    const movingFast = this.lastPlayerSpeed > 7 ||
      (this.currentVehicle && Math.abs(this.currentVehicle.state.speed) > 9);
    const hitChance = THREE.MathUtils.clamp(
      0.5 - dist * 0.012 - (movingFast ? 0.17 : 0) - (this.isCrouching ? 0.12 : 0),
      0.07, 0.5);
    if (Math.random() < hitChance) {
      if (this.currentVehicle) {
        this.currentVehicle.state.health = Math.max(0, (this.currentVehicle.state.health ?? 100) - 5);
        this.applyVehicleDamageVisual(this.currentVehicle);
        this.hurtPlayer(3, 'Você foi baleado pela polícia', n.x, n.z);
      } else {
        this.hurtPlayer(6, 'Você foi baleado pela polícia', n.x, n.z);
      }
    }
  }

  private explodeVehicle(node: VehicleRenderNode): void {
    if (node.exploded) return;
    node.exploded = true;
    node.state.health = 0;
    node.state.speed = 0;
    this.applyVehicleDamageVisual(node);
    this.crashFxBurst(node.state.x, node.state.y + 1.1, node.state.z, 1);
    this.bloodBurst(node.state.x, node.state.y + 1.2, node.state.z, 0.35);
    audioEngine.playCrash(1);
    this.trauma = 1;
    const d = distance2D(this.playerX, this.playerZ, node.state.x, node.state.z);
    if (this.currentVehicle === node || d < 7) {
      const dmg = this.currentVehicle === node ? 85 : Math.max(18, 70 - d * 8);
      this.hurtPlayer(dmg, 'Você morreu na explosão do veículo', node.state.x, node.state.z,
        { ignoreArmor: true });
    }
    for (const n of this.npcs) {
      if (distance2D(n.state.x, n.state.z, node.state.x, node.state.z) < 6) {
        this.damageNpc(n, 55, node.state.x, node.state.z);
      }
    }
    this.showToast('💥 O veículo explodiu!');
    this.emitHud();
  }


  /** Ação contextual de casa/oficina/posto mostrada no HUD. */
  private houseActionInfo(): { label: string; kind: string } | null {
    if (this.interiorLocation?.category === 'moradia' &&
        (this.profile.ownedHouses ?? []).includes(this.interiorLocation.id)) {
      return { label: '🛏️ Dormir e Salvar', kind: 'dormir' };
    }
    if (this.currentVehicle) {
      const nearService = WORLD_LOCATIONS.find((l) =>
        (l.id.includes('oficina') || l.id.includes('posto')) &&
        distance2D(this.playerX, this.playerZ, l.interactX, l.interactZ) < 16);
      if (nearService?.id.includes('oficina')) return { label: '🔧 Consertar/Pintar R$150', kind: 'oficina' };
      if (nearService) return { label: '⛽ Abastecer R$60', kind: 'posto' };
      const ownHouse = WORLD_LOCATIONS.find((l) =>
        l.category === 'moradia' && (this.profile.ownedHouses ?? []).includes(l.id) &&
        distance2D(this.playerX, this.playerZ, l.x, l.z) < 22);
      if (ownHouse) return { label: '🏠 Guardar na Garagem', kind: 'garagem' };
      return null;
    }
    const house = WORLD_LOCATIONS.find((l) =>
      l.category === 'moradia' &&
      distance2D(this.playerX, this.playerZ, l.interactX, l.interactZ) < 13);
    if (!house) return null;
    if ((this.profile.ownedHouses ?? []).includes(house.id)) {
      return this.profile.garageVehicle
        ? { label: '🚗 Pegar Carro da Garagem', kind: 'pegar_garagem' }
        : { label: '🏠 Sua Casa — entre pela porta', kind: 'info' };
    }
    return { label: `🏠 Comprar Casa R$ ${housePrice(house).toLocaleString('pt-BR')}`, kind: 'comprar' };
  }

  public buyHouseById(id: string): boolean {
    const loc = WORLD_LOCATIONS.find((l) => l.id === id && l.category === 'moradia');
    if (!loc) return false;
    this.profile.ownedHouses = this.profile.ownedHouses ?? [];
    if (this.profile.ownedHouses.includes(id)) {
      this.showToast('Essa casa já é sua!');
      return false;
    }
    const price = housePrice(loc);
    if (this.profile.cash < price) {
      this.showToast(`💸 Sem dinheiro: casa custa R$ ${price.toLocaleString('pt-BR')} e você tem R$ ${Math.round(this.profile.cash)}`);
      this.emitHud();
      return false;
    }
    this.profile.cash -= price;
    this.profile.totalSpent = (this.profile.totalSpent ?? 0) + price;
    this.profile.ownedHouses.push(id);
    this.profile.spawnHouseId = id;
    this.saveProfile();
    this.refreshHouseSign(loc);
    audioEngine.playCash();
    this.showToast(`🏠 Casa comprada! Agora é a Casa de ${'IIBERTOX'}`);
    this.emitHud();
    return true;
  }

  public doHouseAction(): void {
    if (this.isControlLocked() || (this.profile.prisonRemaining ?? 0) > 0) return;
    const info = this.houseActionInfo();
    if (!info) return;
    if (info.kind === 'comprar') {
      const house = WORLD_LOCATIONS.find((l) =>
        l.category === 'moradia' &&
        distance2D(this.playerX, this.playerZ, l.interactX, l.interactZ) < 13);
      if (house) this.buyHouseById(house.id);
    } else if (info.kind === 'dormir' && this.interiorLocation) {
      this.profile.hp = this.profile.maxHp;
      this.profile.stamina = 100;
      this.profile.spawnHouseId = this.interiorLocation.id;
      this.clockMin = 7 * 60;
      this.saveProfile();
      this.showToast('🛏️ Dormiu, salvou e acordou zerado às 07:00!');
      this.emitHud();
    } else if (info.kind === 'garagem' && this.currentVehicle) {
      const v = this.currentVehicle.state;
      this.profile.garageVehicle = { kind: v.kind, color: v.color, name: v.name };
      this.saveProfile();
      this.showToast(`🚗 ${v.name} guardado na garagem da sua casa`);
      this.emitHud();
    } else if (info.kind === 'pegar_garagem' && this.profile.garageVehicle) {
      const gv = this.profile.garageVehicle;
      const built = createVehicleMesh(gv.kind as VehicleKind, gv.color);
      // Sai da garagem pra RUA perto do jogador (não em cima da calçada)
      const stop = nearestRoadStop(this.playerX, this.playerZ, 9);
      const x = stop.x;
      const z = stop.z;
      built.group.position.set(x, groundHeightAt(x, z), z);
      this.scene.add(built.group);
      this.vehicles.push({
        state: {
          id: `garagem_${Date.now()}`, kind: gv.kind as VehicleKind, name: gv.name,
          x, y: groundHeightAt(x, z), z, yaw: stop.yaw, pitch: 0, roll: 0,
          speed: 0, vy: 0, color: gv.color, occupiedByPlayer: false,
          sirenActive: false, rotorAngle: 0, wheelAngle: 0, health: 100, fuel: 100,
        },
        ...built,
        doorOpenTimer: 0,
      });
      this.profile.garageVehicle = null;
      this.saveProfile();
      this.showToast(`🚗 ${gv.name} saiu da garagem!`);
      this.emitHud();
    } else if (info.kind === 'oficina' && this.currentVehicle) {
      if (this.profile.cash < 150) { this.showToast('💸 Oficina custa R$150'); return; }
      this.profile.cash -= 150;
      this.currentVehicle.state.health = 100;
      const colors = ['#dc2626', '#2563eb', '#16a34a', '#facc15', '#a855f7', '#f97316', '#0ea5e9'];
      this.currentVehicle.state.color = colors[Math.floor(Math.random() * colors.length)];
      const rebuilt = createVehicleMesh(this.currentVehicle.state.kind, this.currentVehicle.state.color);
      const old = this.currentVehicle.group;
      rebuilt.group.position.copy(old.position);
      rebuilt.group.rotation.copy(old.rotation);
      this.scene.remove(old);
      this.scene.add(rebuilt.group);
      Object.assign(this.currentVehicle, rebuilt);
      // Conserto de verdade: amassado, fumaça e pneu furado somem
      this.currentVehicle.damageGroup = undefined;
      this.currentVehicle.damageSmoke = undefined;
      this.currentVehicle.damageLevel = 0;
      this.currentVehicle.flatTire = false;
      this.currentVehicle.spinVel = 0;
      this.profile.wantedStars = 0;
      this.saveProfile();
      audioEngine.playCash();
      this.showToast('🔧 Carro consertado, pintado e sem estrela!');
      this.emitHud();
    } else if (info.kind === 'posto' && this.currentVehicle) {
      if (this.profile.cash < 60) { this.showToast('💸 Abastecer custa R$60'); return; }
      this.profile.cash -= 60;
      this.currentVehicle.state.fuel = 100;
      this.saveProfile();
      audioEngine.playCash();
      this.showToast('⛽ Tanque cheio!');
      this.emitHud();
    }
  }

  public cycleWeapon(): void {
    if (this.isControlLocked() || (this.profile.prisonRemaining ?? 0) > 0) return;
    const owned = WEAPONS.filter((w) => (this.profile.weapons ?? ['pistola']).includes(w.id));
    if (owned.length < 2) {
      this.showToast(this.profile.currentWeapon === 'punho' ? '👊 Sem arma — compre na Casa das Armas' : '🔫 Só uma arma — compre outras na Casa das Armas');
      return;
    }
    const idx = owned.findIndex((w) => w.id === this.profile.currentWeapon);
    const next = owned[(idx + 1) % owned.length];
    this.profile.currentWeapon = next.id;
    setRigWeapon(this.playerRig, next.id);
    this.magAmmo = Math.min(next.magSize, Math.max(this.magAmmo, 0));
    if (this.magAmmo === 0) this.reloadWeapon();
    this.saveProfile();
    this.showToast(`🔫 ${next.name}`);
    this.emitHud();
  }

  public reloadWeapon(): void {
    const def = weaponDef(this.profile.currentWeapon ?? 'pistola');
    if (def.magSize === 0) return; // faca nao recarrega
    if (this.reloadTimer > 0 || this.magAmmo >= def.magSize) return;
    if (this.profile.ammo <= 0) {
      this.showToast('Sem munição! Compre na Loja de Armas');
      return;
    }
    this.reloadTimer = 1.1;
    audioEngine.playSample('recarregar', 0.8);
    this.showToast('Recarregando...');
  }

  /** Dia/noite + clima + pôr do sol quente + névoa embaixo d'água. */
  private updateSkyWeather(dt: number): void {
    if (this.screen === 'title') {
      // Menu sempre no pôr do sol bonito (16:40, sol), nunca noite preta.
      this.clockMin = 16 * 60 + 40;
      this.weather = 'sol';
    } else {
      this.clockMin = (this.clockMin + dt * 2.2) % (24 * 60); // ~11 min por dia
    }
    this.weatherTimer -= dt;
    if (this.weatherTimer <= 0) {
      this.weatherTimer = 140 + Math.random() * 160;
      const roll = Math.random();
      this.weather = roll < 0.62 ? 'sol' : roll < 0.84 ? 'chuva' : 'neblina';
      if (this.screen === 'playing') {
        this.showToast(this.weather === 'sol' ? '☀️ Solzão no Brasil!' : this.weather === 'chuva' ? '🌧️ Começou a chover' : '🌫️ Neblina na cidade');
      }
    }
    const hour = this.clockMin / 60;
    const sunAngle = ((hour - 6) / 12) * Math.PI; // 6h nasce, 18h põe
    const elevation = Math.sin(sunAngle);
    const dayFactor = THREE.MathUtils.clamp(elevation * 1.6 + 0.38, 0.05, 1);
    const sunset = THREE.MathUtils.clamp(1 - Math.abs(elevation) * 2.6, 0, 1) * (hour > 12 ? 1 : 0.6);
    const night = THREE.MathUtils.clamp(1 - dayFactor * 1.7, 0, 1);
    const sunDir = new THREE.Vector3(
      Math.cos(sunAngle) * 0.8,
      Math.max(elevation, -0.08),
      0.45
    ).normalize();
    // ---- Céu vivo estilo GTA V: paleta por horário, degradê sempre ----
    // Dia: azul vivo + horizonte claro. Pôr do sol: laranja perto do
    // sol, rosa-lavanda do outro lado, topo azul. Noite: azul-marinho
    // com estrelas. Chuva/neblina: cinza-azulado, ainda com degradê.
    if (this.skyDome && this.skyDomeMat) {
      this.skyDome.position.set(this.playerX, 0, this.playerZ);
      const u = this.skyDomeMat.uniforms;
      const lerp3 = (day: string, set: string, ngt: string) => {
        const c = new THREE.Color(day).lerp(new THREE.Color(set), sunset);
        return c.lerp(new THREE.Color(ngt), night);
      };
      if (this.weather === 'chuva') {
        (u.uTop.value as THREE.Color).set('#5d7d99');
        (u.uHorizonWarm.value as THREE.Color).set('#a9bfca');
        (u.uHorizonCool.value as THREE.Color).set('#9db4c2');
        (u.uBottom.value as THREE.Color).set('#5d7d8a');
      } else if (this.weather === 'neblina') {
        (u.uTop.value as THREE.Color).set('#8fb4c4');
        (u.uHorizonWarm.value as THREE.Color).set('#d8e2da');
        (u.uHorizonCool.value as THREE.Color).set('#c8d8d2');
        (u.uBottom.value as THREE.Color).set('#7d9aa4');
      } else {
        (u.uTop.value as THREE.Color).copy(lerp3('#1663c4', '#2c4f8f', '#0a1c38'));
        (u.uHorizonWarm.value as THREE.Color).copy(lerp3('#a8dcf2', '#ff9448', '#24365a'));
        (u.uHorizonCool.value as THREE.Color).copy(lerp3('#b8e2f4', '#eda3ae', '#1c2c4c'));
        (u.uBottom.value as THREE.Color).copy(lerp3('#6fb6c9', '#b87a58', '#12263e'));
      }
      (u.uSunDir.value as THREE.Vector3).copy(sunDir);
      (u.uSunColor.value as THREE.Color).set(sunset > 0.45 ? '#ff9a3d' : '#fff3d0');
      u.uNight.value = this.weather === 'sol' ? night : night * 0.4;
    }
    this.renderer.toneMappingExposure = 0.5 + 0.55 * dayFactor;
    if (this.sunLight) {
      this.sunLight.intensity = 2.7 * Math.max(0, dayFactor - night * 0.1) * (this.weather === 'chuva' ? 0.55 : 1);
      this.sunLight.color.set(sunset > 0.45 ? '#ffb066' : '#fff1d6');
    }
    if (this.hemiLight) {
      this.hemiLight.intensity = 0.1 + 0.78 * dayFactor;
      this.hemiLight.color.set(sunset > 0.45 ? '#f2c49a' : dayFactor < 0.35 ? '#5a6f8d' : '#bfe3ff');
      this.hemiLight.groundColor.set(sunset > 0.45 ? '#8a6242' : '#7d8a5e');
    }
    // Água acompanha o céu/sol (reflexo e caminho de luz dourado)
    for (const m of this.waterMats) {
      m.userData.sunDir.value.copy(sunDir);
      m.userData.skyColor.value.set(
        this.weather === 'chuva' ? '#7d9db2'
          : sunset > 0.45 ? '#f2a56b'
          : night > 0.5 ? '#1d3352' : '#7ec8ee'
      );
      m.userData.sunColor.value.set(sunset > 0.45 ? '#ff9448' : '#fff2d8');
    }
    // Noite: janelas e postes acendem
    setFacadeNight(night);
    if (this.streetLampMat) {
      this.streetLampMat.emissiveIntensity = 0.25 + night * 2.4;
    }
    if (this.cloudGroup && this.cloudMat) {
      this.cloudGroup.position.set(this.playerX, 0, this.playerZ);
      this.cloudGroup.rotation.y = this.elapsedSim * 0.0022; // deriva lenta
      this.cloudGroup.visible = this.qualityTier > 0 || this.weather !== 'chuva';
      this.cloudMat.uniforms.uOpacity.value = this.weather === 'chuva' ? 0.95 : 0.62 + dayFactor * 0.33;
      (this.cloudMat.uniforms.uColor.value as THREE.Color).set(
        this.weather === 'chuva' ? '#8d9aa4'
          : sunset > 0.45 ? '#ffb98a'
          : night > 0.5 ? '#3d4c63' : '#ffffff'
      );
    }
    if (this.hazeRing && this.hazeMat) {
      this.hazeRing.position.x = this.playerX;
      this.hazeRing.position.z = this.playerZ;
      const base = this.qualityTier === 0 ? 0.34 : this.qualityTier === 1 ? 0.28 : 0.22;
      this.hazeMat.opacity = this.underwater || this.weather !== 'sol'
        ? 0
        : base * (0.35 + sunset * 0.75) * (1 - night * 0.7);
      this.hazeMat.color.set(sunset > 0.45 ? '#f0a468' : '#dceef6');
    }
    if (this.sunGlow) {
      this.sunGlow.position.set(
        this.playerX + sunDir.x * 600, Math.max(4, sunDir.y * 600), this.playerZ + sunDir.z * 600
      );
      const glowMat = this.sunGlow.material as THREE.SpriteMaterial;
      glowMat.opacity = this.weather === 'sol'
        ? THREE.MathUtils.clamp(dayFactor, 0, 1) * (0.5 + sunset * 0.5)
        : 0.1;
      glowMat.color.set(sunset > 0.45 ? '#ff8a3d' : '#ffedb8');
      this.sunGlow.scale.setScalar(170 + sunset * 150);
    }
    const fog = this.scene.fog as THREE.FogExp2;
    if (this.underwater) {
      fog.color.set('#14666e');
      fog.density = 0.055;
      (this.scene.background as THREE.Color).set('#14666e');
    } else if (this.weather === 'neblina') {
      fog.color.set('#c8d8d2');
      fog.density = 0.012;
      (this.scene.background as THREE.Color).set('#b8d0d8');
    } else if (this.weather === 'chuva') {
      fog.color.set('#9db4c2');
      fog.density = 0.006;
      (this.scene.background as THREE.Color).set('#87a8bc');
    } else {
      // Névoa azulada leve de dia, dourada no pôr do sol (nunca laranja chapada)
      fog.color.set(sunset > 0.45 ? '#e8b08a' : dayFactor < 0.35 ? '#1c2c44' : '#cfe6f2');
      fog.density = (this.qualityTier === 0 ? 0.0022 : this.qualityTier === 1 ? 0.0016 : 0.0013)
        * (1 - sunset * 0.25);
      (this.scene.background as THREE.Color).set(sunset > 0.45 ? '#e8a87e' : dayFactor < 0.35 ? '#16263e' : '#8fd0ee');
    }
    if (this.rain) {
      this.rain.visible = this.weather === 'chuva' && !this.interiorLocation;
      if (this.rain.visible) {
        this.rain.position.set(this.playerX, this.playerY + 4, this.playerZ);
        const pos = this.rain.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          let y = pos.getY(i) - dt * 26;
          if (y < 0) y = 35;
          pos.setY(i, y);
        }
        pos.needsUpdate = true;
      }
    }
    // Água animada + espuma das ondas
    for (const m of this.waterMats) m.userData.time.value = this.elapsedSim;
    for (const f of this.foamMeshes) {
      const wave = Math.sin(this.elapsedSim * 0.9 + f.phase);
      if (f.baseX > 0) {
        f.mesh.position.x = f.baseX + wave * 2.6;
        (f.mesh.material as THREE.MeshBasicMaterial).opacity = 0.28 + (wave * 0.5 + 0.5) * 0.4;
      } else {
        (f.mesh.material as THREE.MeshBasicMaterial).opacity = 0.25 + (wave * 0.5 + 0.5) * 0.3;
      }
    }
    if (this.splash) {
      this.splash.life -= dt;
      const pos = this.splash.points.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        this.splash.vel[i * 3 + 1] -= 9.8 * dt;
        pos.setXYZ(i,
          pos.getX(i) + this.splash.vel[i * 3] * dt,
          pos.getY(i) + this.splash.vel[i * 3 + 1] * dt,
          pos.getZ(i) + this.splash.vel[i * 3 + 2] * dt);
      }
      pos.needsUpdate = true;
      if (this.splash.life <= 0) {
        this.scene.remove(this.splash.points);
        this.splash.points.geometry.dispose();
        this.splash = null;
      }
    }
  }

  private createWaypointBeacon(hex: string): THREE.Group {
    const g = new THREE.Group();
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.45, 0.45, 36, 12, 1, true),
      new THREE.MeshBasicMaterial({
        color: hex,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    beam.position.y = 18;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.8, 2.3, 24),
      new THREE.MeshBasicMaterial({ color: hex, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.1;
    g.add(beam, ring);
    return g;
  }

  private spawnPlayer(): void {
    this.playerY = groundHeightAt(this.playerX, this.playerZ);
    this.playerRig = createCharacterMesh(this.profile.customization, undefined, { playerStyle: true, weaponKind: this.profile.currentWeapon ?? 'pistola' });
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.scene.add(this.playerRig.group);
  }

  public rebuildPlayerAppearance(customization: CharacterCustomization): void {
    this.profile.customization = { ...customization };
    this.saveProfile();
    this.rebuildPlayerRig();
    this.emitHud();
  }

  /** Reconstrói o personagem mantendo o uniforme do trabalho ativo (se houver),
   *  sem apagar a customização salva do jogador. */
  private rebuildPlayerRig(): void {
    const wasVisible = this.playerRig.group.visible;
    disposeRigAnimator(this.playerRig.animator);
    this.scene.remove(this.playerRig.group);
    this.playerRig = createCharacterMesh(
      this.profile.customization,
      this.activeJob?.def.uniform,
      { playerStyle: !this.activeJob, weaponKind: this.profile.currentWeapon ?? 'pistola' }
    );
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.playerRig.group.visible = wasVisible;
    this.scene.add(this.playerRig.group);
  }

  private spawnVehicles(): void {
    // Só vaga marcada/pátio próprio (PARKED_VEHICLES auditado em teste).
    // Uno/Kombi/lixo/pickups soltos viraram trânsito PASSANDO.
    const specs = PARKED_VEHICLES.map((v) => ({ ...v, kind: v.kind as VehicleKind }));

    for (const s of specs) {
      const built = createVehicleMesh(s.kind, s.color);
      // Porta do motorista que ABRE (viatura/ambulância): policial e
      // socorrista descem visivelmente, não teleportam.
      let doorPivot: THREE.Group | undefined;
      if (s.kind === 'policia' || s.kind === 'ambulancia') {
        doorPivot = new THREE.Group();
        doorPivot.position.set(-0.92, 0.95, 0.75);
        const panel = new THREE.Mesh(
          new THREE.BoxGeometry(0.07, 0.95, 1.05),
          new THREE.MeshStandardMaterial({
            color: s.kind === 'policia' ? '#1e293b' : '#f8fafc', roughness: 0.5,
          }));
        panel.position.set(0, 0, -0.52);
        doorPivot.add(panel);
        built.group.add(doorPivot);
      }
      built.group.position.set(s.x, groundHeightAt(s.x, s.z), s.z);
      built.group.rotation.y = s.yaw;
      this.scene.add(built.group);

      this.vehicles.push({
        state: {
          id: s.id,
          kind: s.kind,
          name: s.name,
          x: s.x,
          y: groundHeightAt(s.x, s.z),
          z: s.z,
          yaw: s.yaw,
          pitch: 0,
          roll: 0,
          speed: 0,
          vy: 0,
          color: s.color,
          occupiedByPlayer: false,
          sirenActive: false,
          rotorAngle: 0,
          wheelAngle: 0,
          health: 100,
          fuel: 100,
        },
        ...built,
        doorPivot,
        doorOpenTimer: 0,
      });
    }
    this.loadAirModels();
    this.loadRealVehicles();
    this.loadRealVegetation();
  }

  /** Troca avião/helicóptero procedural pelos GLB reais do jeremy (CC BY). */
  private loadAirModels(): void {
    const loader = new GLTFLoader();
    const swap = (kind: string, b64: string, scale: number, centerX: number) => {
      const bin = atob(b64);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      loader.parse(bytes.buffer as ArrayBuffer, '', (gltf) => {
        const node = this.vehicles.find((v) => v.state.kind === kind);
        if (!node) return;
        const model = gltf.scene;
        model.scale.setScalar(scale);
        model.rotation.y = -Math.PI / 2; // frente do modelo (+X) vira +Z do jogo
        model.position.set(0, 0, -centerX * scale);
        model.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (mesh.isMesh) mesh.castShadow = !this.isSoftwareGl;
        });
        const holder = new THREE.Group();
        holder.add(model);
        if (kind === 'helicoptero') {
          // Rotor girando por cima do modelo (malha única não separa)
          const rotor = new THREE.Group();
          rotor.position.set(0, 3.55, 0.4);
          const bladeMat = new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.5 });
          const b1 = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.05, 0.3), bladeMat);
          const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 7.6), bladeMat);
          rotor.add(b1, b2);
          holder.add(rotor);
          node.mainRotor = rotor;
        }
        node.group.clear();
        node.group.add(holder);
        node.group.add(createContactShadowDisc(2.6));
      }, () => { /* mantém procedural se falhar */ });
    };
    swap('aviao', AVIAO_JEREMY_GLB_B64, 0.32, -3.4);
    swap('helicoptero', HELI_JEREMY_GLB_B64, 0.34, -0.3);
  }

  /**
   * Carros 3D REAIS: Kenney Car Kit (CC0) + lancha Watercraft Kit.
   * Troca o procedural pelo modelo baixado, rodas do próprio modelo
   * (giram/viram), viatura PM e SAMU com placa brasileira + giroflex.
   * Moto fica procedural (o pack não tem moto) — relatado honesto.
   */
  private loadRealVehicles(): void {
    // v2.1: veiculos procedurais redesenhados (vidro transparente,
    // interior/motorista, placa BR, escala humana) — sem troca chibi.
    return;
    const MODEL_FOR_KIND: Record<string, string> = {
      carro_gol: 'sedan',
      carro_uno: 'hatchback-sports',
      carro_esportivo: 'hatchback-sports',
      carro_suv: 'suv',
      picape: 'truck',
      policia: 'police',
      ambulancia: 'ambulance',
      bombeiro: 'firetruck',
      taxi: 'taxi',
      van_onibus: 'van',
      caminhao_lixo: 'garbage-truck',
      lancha: 'boat-speed-a',
    };
    for (const node of this.vehicles) {
      const modelName = MODEL_FOR_KIND[node.state.kind];
      if (!modelName) continue;
      void cloneRealModel(modelName).then((model) => {
        if (!model) return;
        const kind = node.state.kind;
        const isBoat = kind === 'lancha';
        // Escala pro tamanho do jogo (Kenney é chibi: estica no comprimento)
        const sx = isBoat ? 1.15 : 1.28;
        const sy = isBoat ? 1.1 : 1.38;
        const sz = isBoat ? 1.35 : 1.72;
        const wheels: THREE.Object3D[] = [];
        // Escala o modelo inteiro (preserva escala original dos nós do GLB);
        // roda compensa no eixo Z pra não virar elipse.
        model.scale.set(sx, sy, sz);
        model.traverse((o) => {
          const mesh = o as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = !this.isSoftwareGl;
          mesh.frustumCulled = false; // geometria quantizada: bound erra
          if (o.name.startsWith('wheel')) {
            o.scale.z *= sy / sz;
            o.rotation.order = 'YXZ';
            wheels.push(o);
          } else if (!['policia', 'ambulancia', 'taxi', 'bombeiro'].includes(kind)
            && mesh.material instanceof THREE.MeshStandardMaterial) {
            // Cor do veículo: tint suave sobre a textura do modelo
            const m = mesh.material.clone();
            m.color.set(node.state.color).lerp(new THREE.Color('#ffffff'), 0.55);
            mesh.material = m;
          }
        });
        const holder = new THREE.Group();
        holder.add(model);
        // Placa brasileira + giroflex por cima do modelo real
        if (kind === 'policia' || kind === 'ambulancia' || kind === 'bombeiro') {
          const isPm = kind === 'policia';
          const isSamu = kind === 'ambulancia';
          const label = isPm ? 'POLÍCIA MILITAR' : isSamu ? 'SAMU 192' : 'BOMBEIROS 193';
          const bg = isPm ? '#1e3a8a' : isSamu ? '#dc2626' : '#991b1b';
          for (const side of [-1, 1]) {
            const sign = new THREE.Mesh(
              new THREE.PlaneGeometry(2.5, 0.52),
              new THREE.MeshStandardMaterial({
                map: createSignTexture(label, bg, '#ffffff', 4),
                roughness: 0.5,
              })
            );
            sign.position.set(side * 1.02, 0.95, 0);
            sign.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
            holder.add(sign);
          }
          const barY = isSamu ? 2.25 : 1.95;
          const bar = new THREE.Mesh(
            new THREE.BoxGeometry(1.15, 0.14, 0.34),
            new THREE.MeshStandardMaterial({ color: '#1f2937', roughness: 0.4 })
          );
          bar.position.set(0, barY, 0.1);
          holder.add(bar);
          const mkLight = (x: number, color: string) => {
            const light = new THREE.Mesh(
              new THREE.BoxGeometry(0.42, 0.2, 0.3),
              new THREE.MeshStandardMaterial({
                color, emissive: color, emissiveIntensity: 0.3, roughness: 0.3,
              })
            );
            light.position.set(x, barY + 0.16, 0.1);
            holder.add(light);
            return light;
          };
          node.sirenLeft = mkLight(-0.3, '#ef4444');
          node.sirenRight = mkLight(0.3, isPm ? '#3b82f6' : '#f59e0b');
        }
        node.group.clear();
        node.group.add(holder);
        node.group.add(createContactShadowDisc(isBoat ? 2.4 : 2.2));
        node.wheels = wheels;
      });
    }
  }

  private spawnNpcs(): void {
    const npcConfigs: {
      name: string;
      role: NPCEntityState['role'];
      x: number;
      z: number;
      shirt: string;
      inVehicleId?: string;
      gangGroup?: string;
      favelaHome?: string;
      weaponKind?: string;
      patrol?: [number, number][];
      mode?: string;
      yaw?: number;
      lines?: string[];
      visitorKind?: 'liberado' | 'volta' | 'forca';
      routine?: [number, number, number, string?, string?][];
    }[] = [
      { name: 'Zé do Mercadinho', role: 'comerciante', x: -12, z: 15, shirt: '#ea580c' },
      { name: 'Seu Jorge (Vale Gás)', role: 'comerciante', x: 12, z: 15, shirt: '#0284c7' },
      { name: 'Soldado Silva (PM)', role: 'policial', x: -68.7, z: -28.5, shirt: '#1e293b', inVehicleId: 'veh_pm_1', weaponKind: 'pistola' },
      { name: 'Socorrista Ana (SAMU)', role: 'paramedico', x: -68.3, z: 19.5, shirt: '#f8fafc', inVehicleId: 'veh_samu_1' },
      { name: 'Marquinhos', role: 'cidadao', x: -7, z: 6, shirt: '#16a34a' },
      { name: 'Jéssica', role: 'cidadao', x: 7, z: -6, shirt: '#db2777' },
      { name: 'Thiago Skate', role: 'cidadao', x: 14, z: -12, shirt: '#eab308' },
      { name: 'Dona Maria', role: 'cidadao', x: -38, z: 10, shirt: '#7c3aed' },
      { name: 'Cabo Pereira (PM)', role: 'policial', x: -68.7, z: -19.5, shirt: '#1e293b', inVehicleId: 'veh_pm_2', weaponKind: 'pistola' },
      { name: 'Sargento Rocha (PM)', role: 'policial', x: 9, z: -22, shirt: '#1e293b' },
      { name: 'Lucas Entrega', role: 'cidadao', x: 40, z: 9, shirt: '#0891b2' },
      { name: 'Bombeiro Carlos', role: 'bombeiro', x: 68, z: 19, shirt: '#b91c1c' },
      { name: 'Bombeira Rafa', role: 'bombeiro', x: 68, z: 29, shirt: '#b91c1c' },
      { name: 'Dra. Camila (Médica)', role: 'medico', x: -68, z: 19, shirt: '#f8fafc' },
      { name: 'Enfermeira Paula', role: 'enfermeiro', x: -68, z: 29, shirt: '#a5f3fc' },
      { name: 'Seu Tonho (Mecânico)', role: 'trabalhador', x: -45, z: 33, shirt: '#334155' },
      { name: 'Frentista Bruno', role: 'trabalhador', x: 39, z: 33, shirt: '#16a34a' },
      { name: 'Carteira Júlia', role: 'trabalhador', x: -21, z: -36, shirt: '#facc15' },
      { name: 'Professora Marta', role: 'trabalhador', x: 21, z: -37, shirt: '#7c3aed' },
    ];

    const skinTones = ['#d9a077', '#b87a52', '#8d5534', '#f1c29b'];
    // Cidade viva: pedestres, duplas conversando, sentado, celular,
    // criança/idoso, praia e motoristas — só aparecem perto (leve G9)
    const extraNames = ['Rafael','Beatriz','Caio','Larissa','Felipe','Camila','Bruno','Aline','Diego','Patrícia','Vovô Sebastião','Vovó Lourdes','Pedrinho','Maria Clara','João Vitor','Ana Júlia','Seu Raimundo','Dona Fátima','Kauã','Yasmin','Gilmar','Sônia','Edson','Tatiane','Rogério','Vanessa','Marcos','Juliana','Anderson','Fernanda'];
    const extraShirts = ['#22c55e','#f59e0b','#0ea5e9','#ef4444','#a855f7','#f97316','#ec4899','#14b8a6','#f8fafc','#3b82f6'];
    const spots: [number, number, string][] = [];
    // CORREÇÃO print 104 (mulher de verde afundada na avenida): o anel
    // antigo punha NPC 'sentado' SEM banco (ex.: 0,16 no meio da pista)
    // e a pose sentada enterrava a pessoa até a cintura. Agora: sentado
    // SÓ em banco de verdade (abaixo) e ponto do anel que cai na pista
    // vai pra calçada (|x| ou |z| = 8,5), em pé.
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      let sx = Math.sin(a) * (18 + (i % 4) * 13);
      let sz = Math.cos(a) * (16 + (i % 3) * 15);
      if (Math.abs(sx) < 7.5) sx = sx < 0 ? -8.5 : 8.5;
      if (Math.abs(sz) < 7.5) sz = sz < 0 ? -8.5 : 8.5;
      spots.push([sx, sz, i % 5 === 0 ? 'conversando' : i % 5 === 1 ? 'celular' : i % 5 === 2 ? 'conversando' : 'passeando']);
    }
    spots.push([13.55, 8.5, 'sentado'], [14.45, 8.5, 'sentado'], [-13, -8.5, 'conversando'], [-11.8, -8.5, 'conversando'],
      [8.5, -30, 'celular'], [-8.5, 30, 'celular'], [30, 12, 'passeando'], [-30, -12, 'passeando'],
      [1962, 1675, 'praia'], [1968, 1705, 'praia'], [1958, 1745, 'praia'], [1975, 1780, 'praia'],
      [1966, 1692, 'praia'], [1956, 1718, 'praia'], [1972, 1732, 'praia'], [1960, 1762, 'praia'],
      [1946, 1688, 'passeando'], [1945, 1748, 'passeando'], [1964, 1652, 'praia'], [1978, 1806, 'praia'],
      [1828, 1712, 'passeando'], [1812, 1735, 'conversando'], [1813.2, 1735, 'conversando'],
      [-1828, -1712, 'passeando'], [-1812, -1735, 'celular'],
      [-1728, 1612, 'passeando'], [-1712, 1635, 'conversando'], [-1713.2, 1635, 'conversando']);
    spots.forEach(([x, z, mode], i) => {
      npcConfigs.push({
        name: extraNames[i % extraNames.length],
        role: 'cidadao',
        x, z,
        shirt: extraShirts[i % extraShirts.length],
        mode,
      });
    });

    // Moradores do Morro da Esperança (nem todo mundo é gangue)
    npcConfigs.push(
      { name: 'Dona Cleusa do Morro', role: 'cidadao', x: 156, z: -20, shirt: '#f472b6', mode: 'conversando' },
      { name: 'Seu Valdir', role: 'cidadao', x: 157.3, z: -20, shirt: '#facc15', mode: 'conversando' },
      { name: 'Tia Marta da Vendinha', role: 'comerciante', x: 219, z: -18.5, shirt: '#fb923c' },
      { name: 'Kayke do Beco', role: 'cidadao', x: 168, z: -62, shirt: '#22c55e', mode: 'passeando' },
      { name: 'Larissa do Morro', role: 'cidadao', x: 214, z: -78, shirt: '#38bdf8', mode: 'passeando' },
      { name: 'Seu Osmar', role: 'cidadao', x: 190, z: -84, shirt: '#e7e5e4', mode: 'passeando' },
      { name: 'Bia da Quadra', role: 'cidadao', x: 163, z: -29, shirt: '#a855f7', mode: 'celular' },
      { name: 'Dona Rosa', role: 'cidadao', x: 176, z: -94, shirt: '#fda4af', mode: 'passeando' },
    );

    npcConfigs.push(
      { name: 'Dona Fatima do Calcadao', role: 'cidadao', x: 140, z: -10, shirt: '#ec4899', mode: 'passeando' },
      { name: 'Seu Jorge Mototaxi', role: 'cidadao', x: 178, z: -10, shirt: '#f59e0b', mode: 'conversando' },
      { name: 'Camila da Barraca', role: 'comerciante', x: 136, z: -12, shirt: '#ef4444' },
      { name: 'Ruan do Açaí', role: 'comerciante', x: 160, z: -12, shirt: '#0369a1' },
      { name: 'Vovo Nair', role: 'cidadao', x: 210, z: -9.2, shirt: '#a855f7', mode: 'sentado' },
      { name: 'Pedrao da Quadra', role: 'cidadao', x: 155, z: -24, shirt: '#22c55e', mode: 'passeando' },
      { name: 'Luanzinho', role: 'cidadao', x: 164, z: -27, shirt: '#facc15', mode: 'passeando' },
      { name: 'Tia Sueli', role: 'cidadao', x: 120, z: -62, shirt: '#fb7185', mode: 'passeando' },
      { name: 'Marcos do Beco', role: 'cidadao', x: 250, z: -78, shirt: '#38bdf8', mode: 'passeando' },
      { name: 'Dona Vera', role: 'cidadao', x: 240, z: -94, shirt: '#fda4af', mode: 'conversando' },
      { name: 'Seu Chico da Laje', role: 'cidadao', x: 150, z: -110, shirt: '#e7e5e4', mode: 'passeando' },
      { name: 'Gabi do Baile', role: 'cidadao', x: 258, z: -32, shirt: '#d946ef', mode: 'conversando' },
      { name: 'Visitante Renata', role: 'cidadao', x: 190, z: 4, shirt: '#f8fafc', mode: 'visitante', visitorKind: 'liberado' },
      { name: 'Desconhecido Igor', role: 'cidadao', x: 196, z: 8, shirt: '#64748b', mode: 'visitante', visitorKind: 'volta' },
      { name: 'Desconhecido Fabio', role: 'cidadao', x: 184, z: 12, shirt: '#111827', mode: 'visitante', visitorKind: 'forca' },
      { name: 'Prefeito Valter Andrade', role: 'comerciante', x: -84, z: 68, shirt: '#1e293b', lines: ['Bom dia! Sou o prefeito Valter. Vila Brasil ta crescendo, ne?', 'Mandei asfaltar a rua do mercado e cuidar da praca.', 'Passa no balcao se precisar de documento ou atendimento.'] },
      { name: 'Secretaria Paula', role: 'comerciante', x: -80, z: 72, shirt: '#166534', lines: ['Bom dia! Atendimento da prefeitura, em que posso ajudar?', 'Documento e multa e aqui no balcao.'] },
      { name: 'Guarda Municipal Rios', role: 'policial', x: -70, z: 68, shirt: '#1e3a8a', lines: ['Guarda municipal. A prefeitura ta aberta, pode entrar.'] },
      // Espera sentada NOS BANCOS da praça da prefeitura (não no ar)
      { name: 'Dona Lucia (espera)', role: 'cidadao', x: -62, z: 66, shirt: '#f472b6', mode: 'sentado', yaw: Math.PI / 2 },
      { name: 'Seu Benedito (espera)', role: 'cidadao', x: -62, z: 78, shirt: '#facc15', mode: 'sentado', yaw: Math.PI / 2 },
    );

    // GANGUE ARMADA — Morro (vermelho, 9) guardando entrada/quadra/becos/topo
    const gangRed = '#dc2626';
    npcConfigs.push(
      { name: 'Rafa do Morro', role: 'cidadao', x: 186.8, z: -16, shirt: gangRed, gangGroup: 'morro', weaponKind: 'pistola' },
      { name: 'Biel', role: 'cidadao', x: 193.4, z: -18, shirt: gangRed, gangGroup: 'morro', weaponKind: 'revolver', patrol: [[193.4, -18], [196, -40], [190, -42]] },
      { name: 'Kauan', role: 'cidadao', x: 170, z: -25, shirt: gangRed, gangGroup: 'morro', weaponKind: 'smg', patrol: [[170, -25], [150, -20], [159, -32]] },
      { name: 'Vitinho', role: 'cidadao', x: 210, z: -40, shirt: gangRed, gangGroup: 'morro', weaponKind: 'pistola' },
      { name: 'Dudu do Beco', role: 'cidadao', x: 190, z: -62, shirt: gangRed, gangGroup: 'morro', weaponKind: 'rifle', patrol: [[190, -62], [164, -62], [216, -62]] },
      { name: 'Léo', role: 'cidadao', x: 190, z: -78, shirt: gangRed, gangGroup: 'morro', weaponKind: 'espingarda', patrol: [[190, -78], [190, -62], [190, -94]] },
      { name: 'Pedrinho do Beco', role: 'cidadao', x: 162, z: -94, shirt: gangRed, gangGroup: 'morro', weaponKind: 'pistola' },
      { name: 'Thiaguinho', role: 'cidadao', x: 218, z: -94, shirt: gangRed, gangGroup: 'morro', weaponKind: 'rifle' },
      { name: 'Juninho do Topo', role: 'cidadao', x: 190, z: -113, shirt: gangRed, gangGroup: 'morro', weaponKind: 'sniper' },
    );
    // Segundo ponto menor: gangue azul perto da Feira Livre
    const gangBlue = '#2563eb';
    npcConfigs.push(
      { name: 'César da Feira', role: 'cidadao', x: -56, z: -58, shirt: gangBlue, gangGroup: 'feira', weaponKind: 'pistola', patrol: [[-56, -58], [-68, -58], [-62, -50]] },
      { name: 'Robinho', role: 'cidadao', x: -69, z: -62, shirt: gangBlue, gangGroup: 'feira', weaponKind: 'pistola' },
      { name: 'Alan', role: 'cidadao', x: -52, z: -66, shirt: gangBlue, gangGroup: 'feira', weaponKind: 'rifle' },
    );

    // Moradores andando em TODAS as favelas + gangue/checkpoint nas
    // marcadas (Alemãozinho, Pedreira, Antena, Alto da Serra)
    {
      const residentNames = ['Dona Rita', 'Seu Paulo', 'Jéssica do Beco', 'Márcio',
        'Tia Lúcia', 'Renan', 'Dona Sônia', 'Fabrício', 'Camila do Morro', 'Seu Dito'];
      MINI_FAVELAS.forEach((f, fi) => {
        for (let k = 0; k < 3; k++) {
          npcConfigs.push({
            name: `${residentNames[(fi * 3 + k) % residentNames.length]} (${f.name})`,
            role: 'cidadao',
            x: f.x + (k - 1) * 14,
            z: f.z + 18 - k * 9,
            shirt: extraShirts[(fi + k) % extraShirts.length],
            mode: 'favela_andando',
            favelaHome: f.id,
            patrol: [
              [f.x - 18, f.z + 18], [f.x + 18, f.z + 18],
              [f.x, f.z + 10], [f.x, f.z - 8], [f.x - 14, f.z - 8],
              [f.x, f.z - 8], [f.x, f.z + 10],
            ],
          });
        }
        if (f.gang) {
          npcConfigs.push(
            { name: `Olheiro (${f.name})`, role: 'cidadao', x: f.x + 4, z: f.z + 20,
              shirt: '#dc2626', gangGroup: f.id, favelaHome: f.id, weaponKind: 'pistola',
              patrol: [[f.x + 4, f.z + 20], [f.x - 8, f.z + 18], [f.x, f.z + 12]] },
            { name: `Segurança (${f.name})`, role: 'cidadao', x: f.x - 10, z: f.z + 9,
              shirt: '#dc2626', gangGroup: f.id, favelaHome: f.id, weaponKind: 'smg',
              patrol: [[f.x - 10, f.z + 9], [f.x + 12, f.z + 9]] },
            { name: `Fogueteiro (${f.name})`, role: 'cidadao', x: f.x, z: f.z - 10,
              shirt: '#dc2626', gangGroup: f.id, favelaHome: f.id, weaponKind: 'rifle',
              patrol: [[f.x, f.z - 10], [f.x, f.z + 6]] },
          );
        }
      });
      // Moradores andando no Morro da Esperança (becos/escadaria)
      npcConfigs.push(
        { name: 'Moradora Andando (Morro)', role: 'cidadao', x: 190, z: -20, shirt: '#f472b6',
          mode: 'favela_andando', favelaHome: 'morro_esperanca',
          patrol: [[190, -20], [190, -62], [164, -62], [190, -62], [190, -78], [216, -78], [190, -78], [190, -20]] },
        { name: 'Morador Andando (Morro)', role: 'cidadao', x: 160, z: -25, shirt: '#38bdf8',
          mode: 'favela_andando', favelaHome: 'morro_esperanca',
          patrol: [[160, -25], [190, -14], [220, -25], [190, -40]] },
      );
    }


    // IA VIVA (v3.0): rotina de verdade — entra/sai pela PORTA da
    // escola/loja/casa, anda na calçada e espera no ponto de ônibus.
    // A porta automática abre pro pedestre igual abre pro Cauã.
    npcConfigs.push(
      { name: 'Wesley do SEJA', role: 'cidadao', x: 12, z: -37.5, shirt: '#0ea5e9', mode: 'rotina',
        lines: ['Também estudo no SEJA, Cauã. Bora pra aula?', 'Trabalho o dia todo e estudo à noite.'],
        // Corredor entre shopping e escola (z=-38), porta em (24,-40)
        routine: [
          [24, -37.8, 0, 'escola'], [24, -43.5, 7, 'escola'],
          [24, -37.8, 0, 'escola'], [12, -37.5, 0],
          [11.5, -34, 9, undefined, 'celular'], [12, -37.5, 3],
        ] },
      { name: 'Dona Socorro da Feira', role: 'cidadao', x: -8.5, z: 15, shirt: '#db2777', mode: 'rotina',
        lines: ['Vou pegar o pão e já volto pra feira.'],
        routine: [
          [-13, 20, 0], [-15.2, 22, 0, 'mercadinho'], [-19.3, 22, 6, 'mercadinho'],
          [-15.2, 22, 0, 'mercadinho'], [-8.5, 30, 8, undefined, 'celular'],
          [-8.5, 15, 3],
        ] },
      { name: 'Seu João Pedreiro', role: 'trabalhador', x: 42, z: -76, shirt: '#f97316', mode: 'rotina',
        lines: ['Saindo pra obra, o ônibus já vem.'],
        routine: [
          [42, -70.5, 0, 'casa_joao_pedreiro'], [42, -66.7, 0],
          [8.5, -66.7, 0], [8.5, -34, 10, undefined, 'celular'],
          [8.5, -66.7, 0], [42, -66.7, 0],
          [42, -70.5, 0, 'casa_joao_pedreiro'], [42, -76, 8, 'casa_joao_pedreiro'],
        ] },
      { name: 'Passageira Cleonice', role: 'cidadao', x: 24, z: 88, shirt: '#14b8a6', mode: 'rotina',
        lines: ['Ônibus pro sertão sai já já.'],
        routine: [
          [24, 95.2, 0, 'rodoviaria'], [24, 100.5, 6, 'rodoviaria'],
          [24, 95.2, 0, 'rodoviaria'], [18, 91.4, 9, undefined, 'sentado'],
          [24, 88, 3],
        ] },
    );
    // Polícia ampliada (v3.0): nomes brasileiros, postos no mapa
    {
      const postos: [number, number][] = [
        [24, 86], [-54, -55], [8.5, 8.5], [1902, 1692], [-1796, -1696],
      ];
      POLICIAIS_NOVOS.forEach((nome, i) => {
        npcConfigs.push({
          name: nome, role: 'policial',
          x: postos[i][0], z: postos[i][1],
          shirt: '#1e293b', weaponKind: 'pistola',
          lines: ['Polícia! Circulando, cidadão.', 'Documentos em dia, por favor.'],
        });
      });
    }

    npcConfigs.forEach((cfg, i) => {
      const state: NPCEntityState = {
        id: `npc_${i}`,
        name: cfg.name,
        role: cfg.role,
        behavior:
          cfg.role === 'policial' || cfg.role === 'paramedico'
            ? 'patrulhando'
            : cfg.role === 'comerciante'
            ? 'comprando'
            : cfg.role === 'cidadao'
            ? 'passeando'
            : 'conversando',
        actionState: 'idle',
        x: cfg.x,
        z: cfg.z,
        // Sentado encara a rua (yaw fixo), nunca de costas pro banco
        yaw: cfg.yaw ?? (cfg.mode === 'sentado' ? 0 : Math.random() * Math.PI * 2),
        vx: 0,
        vz: 0,
        targetX: cfg.x,
        targetZ: cfg.z,
        shirtColor: cfg.shirt,
        pantsColor: cfg.gangGroup ? '#111827' : '#334155',
        skinTone: skinTones[i % skinTones.length],
        hp: cfg.gangGroup ? (isLongWeapon(cfg.weaponKind) ? 115 : 90) : cfg.role === 'policial' ? 140 : 60,
        fleeing: false,
        hostile: false,
        walkPhase: Math.random() * 6,
        inVehicleId: cfg.inVehicleId ?? null,
        exitAnimTimer: 0,
        voiceLines: cfg.lines ?? (cfg.gangGroup
          ? [
              'Tá tranquilo, morador? Não arruma confusão aqui no morro.',
              'Passa reto e fica na tua, beleza?',
              'Aqui quem manda é a gente. Respeita.',
            ]
          : NPC_VOICE_BANK[cfg.role]),
        gang: Boolean(cfg.gangGroup),
        weaponKind: cfg.weaponKind,
      };
      const rig = createNpcMesh(state);
      if (cfg.gangGroup) rig.weaponMesh.visible = true;
      const mode = cfg.mode;
      const isChild = cfg.name === 'Pedrinho' || cfg.name === 'Maria Clara' || cfg.name === 'João Vitor';
      const isElder = cfg.name.startsWith('Vov') || cfg.name.startsWith('Seu Raimundo');
      const scale = isChild ? 0.68 : isElder ? 0.92 : 0.97 + (i % 4) * 0.03;
      rig.group.scale.setScalar(scale);
      rig.group.position.set(state.x, groundHeightAt(state.x, state.z), state.z);
      rig.group.visible = !state.inVehicleId;
      this.scene.add(rig.group);
      this.npcs.push({
        state, rig, wanderTimer: 1 + Math.random() * 3,
        scale, mode, homeX: state.x, homeZ: state.z, pushX: 0, pushZ: 0,
        gangGroup: cfg.gangGroup,
        favelaHome: cfg.favelaHome,
        talkCd: 0,
        gangPostX: cfg.x, gangPostZ: cfg.z,
        gangPatrol: cfg.patrol, gangPatrolIdx: 0,
        gangShootCd: 0.6 + Math.random(), gangBurst: 0,
        gangReposition: 0, gangStrafe: i % 2 ? 1 : -1,
        gangDeadTimer: 0, gangWarnCd: 0,
        visitorPhase: 0, visitorTimer: 0, visitorKind: cfg.visitorKind,
        routine: cfg.routine, routineIdx: 0, routineWait: 0,
      });
    });
  }

  /** Teto de veículos do trânsito ativos, moto+carro (FPS do G9). */
  private trafficCap(): number {
    return this.qualityTier === 0 ? 7 : 12;
  }

  private trafficLightFor(axis: 'x' | 'z'): 'verde' | 'amarelo' | 'vermelho' {
    return trafficLightAt(this.trafficPhase, axis);
  }

  /** Rotas do trânsito perto do jogador (Vila, cidade ou rodovia). */
  private trafficRoutes(): {
    axis: 'x' | 'z'; road: number; half: number;
    intersections: number[]; signals: number[];
    lo: number; hi: number; cruiseMul: number;
  }[] {
    const px = this.playerX;
    const pz = this.playerZ;
    if (Math.abs(px) < 175 && Math.abs(pz) < 175) {
      const routes = [];
      for (const r of ROAD_COORDS) {
        routes.push({
          axis: 'z' as const, road: r, half: 5.5,
          intersections: [...ROAD_COORDS],
          signals: r === 0 ? [-60, 0, 60] : [],
          lo: -92, hi: 102, cruiseMul: 1,
        });
        routes.push({
          axis: 'x' as const, road: r, half: 5.5,
          intersections: [...ROAD_COORDS],
          signals: r === 0 ? [0] : [0],
          lo: -110, hi: 110, cruiseMul: 1,
        });
      }
      return routes;
    }
    for (const r of REGIONS) {
      if (r.kind === 'favela' || r.name === 'Vila Brasil') continue;
      if (distance2D(px, pz, r.x, r.z) < 300) {
        return [
          { axis: 'z', road: r.x, half: 5.5, intersections: [r.z], signals: [], lo: r.z - 98, hi: r.z + 98, cruiseMul: 0.9 },
          { axis: 'x', road: r.z, half: 5.5, intersections: [r.x], signals: [], lo: r.x - 98, hi: r.x + 98, cruiseMul: 0.9 },
        ];
      }
    }
    // Rodovias: fluxo passando nos dois sentidos (todas as rotas,
    // pra conversão num cruzamento continuar numa rota válida)
    return HIGHWAYS.map((h) => {
      if (h.z1 === h.z2) {
        const crosses = HIGHWAYS.filter((o) => o.x1 === o.x2)
          .map((o) => o.x1)
          .filter((x) => x >= Math.min(h.x1, h.x2) && x <= Math.max(h.x1, h.x2));
        return { axis: 'x' as const, road: h.z1, half: 6.5, intersections: crosses, signals: h.z1 === 0 ? [0] : [], lo: Math.min(h.x1, h.x2), hi: Math.max(h.x1, h.x2), cruiseMul: 1.9 };
      }
      const crosses = HIGHWAYS.filter((o) => o.z1 === o.z2)
        .map((o) => o.z1)
        .filter((z) => z >= Math.min(h.z1, h.z2) && z <= Math.max(h.z1, h.z2));
      return { axis: 'z' as const, road: h.x1, half: 6.5, intersections: crosses, signals: h.x1 === 0 ? [0] : [], lo: Math.min(h.z1, h.z2), hi: Math.max(h.z1, h.z2), cruiseMul: 1.9 };
    });
  }

  /** (Re)coloca um carro do trânsito longe, já andando na pista. */
  private respawnTrafficCar(
    car: (typeof this.trafficCars)[number],
    fixed?: { axis: 'x' | 'z'; road: number; dir: 1 | -1; pos: number }
  ): void {
    const routes = this.trafficRoutes();
    if (fixed) {
      const route = routes.find((r) => r.axis === fixed.axis && r.road === fixed.road) ?? routes[0];
      car.axis = fixed.axis; car.road = fixed.road; car.dir = fixed.dir;
      car.pos = fixed.pos; car.half = route.half;
    } else {
      // Rota perto do jogador, posição 85–130 m ao longo da via
      // (fora da vista), sentido sorteado: fluxo contínuo passando.
      const near = routes.filter((r) => {
        const across = r.axis === 'z' ? this.playerX : this.playerZ;
        return Math.abs(across - r.road) < 50;
      });
      const pool = near.length ? near : routes;
      const route = pool[Math.floor(Math.random() * pool.length)];
      car.axis = route.axis; car.road = route.road; car.half = route.half;
      car.dir = Math.random() < 0.5 ? 1 : -1;
      const along = route.axis === 'z' ? this.playerZ : this.playerX;
      let side = Math.random() < 0.5 ? 1 : -1;
      let pos = along + side * (62 + Math.random() * 36);
      if (pos < route.lo + 8 || pos > route.hi - 8) {
        side = -side;
        pos = along + side * (62 + Math.random() * 36);
      }
      car.pos = Math.max(route.lo + 8, Math.min(route.hi - 8, pos));
      // Não nasce colado em outro carro da mesma faixa
      for (const other of this.trafficCars) {
        if (other === car || !other.active || other.axis !== car.axis || other.road !== car.road || other.dir !== car.dir) continue;
        if (Math.abs(other.pos - car.pos) < 17) car.pos += car.dir * 19;
      }
      car.pos = Math.max(route.lo + 8, Math.min(route.hi - 8, car.pos));
    }
    car.speed = car.cruise;
    car.turn = null;
    car.pendingTurn = null;
    car.decidedFor = '';
    car.stuck = 0;
    car.waitTurn = 0;
    car.laneShift = 0;
    car.overtake = 0;
    const p = trafficPoint(car.axis, car.road, car.dir, car.pos, car.half);
    car.group.position.set(p.x, groundHeightAt(p.x, p.z), p.z);
    car.group.rotation.y = car.axis === 'z'
      ? (car.dir > 0 ? 0 : Math.PI)
      : (car.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
  }

  /**
   * Trânsito brasileiro PASSANDO na pista (pedido do Gilberto 17/12
   * 19:29): moto com NPC VISÍVEL de capacete (entregador de mochila,
   * biz com garupa, CG, trail, esportiva carenada) e carros do Brasil
   * (hatch, sedã, SUV, picape cabine dupla, kombi, táxi, viatura,
   * ambulância, ônibus, caminhão baú) + esportiva vermelha tipo
   * Ferrari rara. Frota de 14, teto de ativos contando moto+carro
   * (12; Leve 7) com rotação de variedade quando um sai de alcance.
   * Mão certa, centro da faixa, para no vermelho (regras da v2.2).
   */
  private buildTraffic(): void {
    const fleet: {
      kind: VehicleKind; variant: string; color: string; len: number;
      cruise: number; helmet?: string; backpack?: string; garupa?: boolean;
      lampY: number; lampZ: number; driverY: number; driverZ: number;
    }[] = [
      { kind: 'carro_gol', variant: 'hatch', color: '#c8ccd2', len: 4.25, cruise: 8.4, lampY: 0.72, lampZ: 2.15, driverY: 0.6, driverZ: -0.02 },
      { kind: 'moto', variant: 'cg', color: '#b03a30', len: 2.1, cruise: 10.2, helmet: '#23262c', lampY: 1.0, lampZ: 0.85, driverY: 0, driverZ: 0 },
      { kind: 'carro_esportivo', variant: 'esportiva', color: '#c8102e', len: 4.5, cruise: 13.5, lampY: 0.6, lampZ: 2.28, driverY: 0.42, driverZ: -0.1 },
      { kind: 'carro_gol', variant: 'sedan', color: '#e8e4da', len: 4.65, cruise: 8.8, lampY: 0.72, lampZ: 2.35, driverY: 0.6, driverZ: 0.1 },
      { kind: 'moto', variant: 'entregador', color: '#2c5d8a', len: 2.1, cruise: 11, helmet: '#c8102e', backpack: '#c8102e', lampY: 1.0, lampZ: 0.85, driverY: 0, driverZ: 0 },
      { kind: 'picape', variant: 'cabine-dupla', color: '#54677d', len: 5.0, cruise: 8.6, lampY: 0.85, lampZ: 2.52, driverY: 0.72, driverZ: 0.55 },
      { kind: 'moto', variant: 'biz', color: '#3f7d6b', len: 2.0, cruise: 8.6, helmet: '#e8e4da', garupa: true, lampY: 0.95, lampZ: 0.8, driverY: 0, driverZ: 0 },
      { kind: 'carro_suv', variant: 'suv', color: '#3f4a3a', len: 4.25, cruise: 8.2, lampY: 0.85, lampZ: 2.15, driverY: 0.72, driverZ: -0.1 },
      { kind: 'van_onibus', variant: 'kombi', color: '#7fb3c8', len: 4.5, cruise: 7.4, lampY: 0.95, lampZ: 2.28, driverY: 0.85, driverZ: 0.9 },
      { kind: 'taxi', variant: 'taxi', color: '#facc15', len: 4.25, cruise: 9.2, lampY: 0.72, lampZ: 2.15, driverY: 0.6, driverZ: -0.02 },
      { kind: 'caminhao_lixo', variant: 'bau', color: '#eef0ea', len: 6.6, cruise: 6.8, lampY: 0.85, lampZ: 3.32, driverY: 1.05, driverZ: 1.85 },
      { kind: 'moto', variant: 'trail', color: '#d97c2b', len: 2.2, cruise: 10.6, helmet: '#2c5d8a', lampY: 1.05, lampZ: 0.88, driverY: 0, driverZ: 0 },
      { kind: 'van_onibus', variant: 'onibus', color: '#2e7d5b', len: 6.6, cruise: 7.0, lampY: 0.9, lampZ: 3.32, driverY: 0.9, driverZ: 1.9 },
      { kind: 'policia', variant: 'viatura', color: '#1e293b', len: 4.25, cruise: 9.6, lampY: 0.72, lampZ: 2.15, driverY: 0.6, driverZ: -0.02 },
      { kind: 'ambulancia', variant: 'samu', color: '#f8fafc', len: 4.8, cruise: 9.0, lampY: 0.8, lampZ: 2.42, driverY: 0.75, driverZ: 0.6 },
      { kind: 'moto', variant: 'esportiva', color: '#23262c', len: 2.15, cruise: 12.4, helmet: '#c8102e', lampY: 0.95, lampZ: 0.88, driverY: 0, driverZ: 0 },
    ];
    const shirts = ['#5d7d4a', '#a84a3e', '#4a6d8c', '#c9a63b', '#7a5c8c', '#3f7d6b'];
    const skins = ['#d9a077', '#8d5534', '#f1c29b', '#b87a52'];
    const starts: { axis: 'x' | 'z'; road: number; dir: 1 | -1; pos: number }[] = [
      { axis: 'z', road: 0, dir: 1, pos: -58 },
      { axis: 'z', road: 0, dir: -1, pos: 52 },
      { axis: 'x', road: 0, dir: 1, pos: -66 },
      { axis: 'x', road: 0, dir: -1, pos: 62 },
      { axis: 'z', road: 60, dir: -1, pos: -38 },
      { axis: 'x', road: -60, dir: 1, pos: 34 },
      { axis: 'z', road: -60, dir: 1, pos: 46 },
      { axis: 'x', road: 60, dir: -1, pos: -44 },
      { axis: 'z', road: 0, dir: 1, pos: 88 },
      { axis: 'x', road: 60, dir: 1, pos: -82 },
      { axis: 'z', road: -60, dir: -1, pos: -70 },
      { axis: 'x', road: -60, dir: -1, pos: 84 },
      { axis: 'z', road: 60, dir: 1, pos: 74 },
      { axis: 'x', road: 0, dir: 1, pos: 96 },
      { axis: 'z', road: 0, dir: -1, pos: -86 },
      { axis: 'x', road: 60, dir: -1, pos: 88 },
    ];
    for (let i = 0; i < fleet.length; i++) {
      const spec = fleet[i];
      const built = createVehicleMesh(spec.kind, spec.color, spec.variant);
      const group = built.group;
      const isMoto = spec.kind === 'moto';
      // Piloto/motorista HUMANO visível: na moto corpo inteiro com
      // capacete e mãos no guidão; no carro sentado ao volante.
      const driverRig = createCharacterMesh({
        skinTone: skins[i % skins.length], hairStyle: 'curto', hairColor: '#241a12',
        outfit: 'camisa_floral', pants: 'jeans_azul', accessory: 'none', tattoo: 'none',
      }, undefined, {
        variant: i % 2 ? 'character-female-a' : 'character-male-b',
        tint: shirts[i % shirts.length],
        articulatedArms: isMoto,
        helmet: spec.helmet,
        deliveryBackpack: spec.backpack,
      });
      driverRig.weaponMesh.visible = false;
      if (isMoto) {
        poseMotoRider(driverRig, false);
        group.add(driverRig.group);
        if (spec.garupa) {
          const garupaRig = createCharacterMesh({
            skinTone: skins[(i + 2) % skins.length], hairStyle: 'curto', hairColor: '#241a12',
            outfit: 'camisa_floral', pants: 'bermuda_jeans', accessory: 'none', tattoo: 'none',
          }, undefined, {
            variant: 'character-female-b', tint: '#c46a7d',
            articulatedArms: true, helmet: '#c46a7d',
          });
          poseMotoRider(garupaRig, true);
          group.add(garupaRig.group);
        }
      } else {
        driverRig.group.position.set(-0.42, spec.driverY, spec.driverZ);
        const sitPose = computeCharacterPose('sentado', 0, 0, false);
        driverRig.bodyGroup.position.y = sitPose.bodyOffsetY;
        driverRig.leftLeg.rotation.x = sitPose.leftLegX;
        driverRig.rightLeg.rotation.x = sitPose.rightLegX;
        driverRig.leftArm.rotation.x = -1.0;
        driverRig.rightArm.rotation.x = -1.0;
        driverRig.leftArm.rotation.z = 0.25;
        driverRig.rightArm.rotation.z = -0.25;
        group.add(driverRig.group);
      }
      // Faróis: lâmpada + facho fake no asfalto (sem luz dinâmica)
      const lampMat = new THREE.MeshStandardMaterial({
        color: '#e8dcc0', emissive: '#ffd98a', emissiveIntensity: 0.15,
      });
      for (const side of isMoto ? [0] : [-1, 1]) {
        const lamp = new THREE.Mesh(new THREE.SphereGeometry(isMoto ? 0.13 : 0.11, 8, 8), lampMat);
        lamp.position.set(side * 0.55, spec.lampY, spec.lampZ);
        group.add(lamp);
      }
      const beam = new THREE.Mesh(
        new THREE.CircleGeometry(isMoto ? 1.7 : 2.4, 16),
        new THREE.MeshBasicMaterial({
          color: '#ffd98a', transparent: true, opacity: 0,
          depthWrite: false, blending: THREE.AdditiveBlending,
        })
      );
      beam.userData.keep = true;
      for (const w of built.wheels) w.userData.keep = true;
      group.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh && mesh.material === lampMat) mesh.userData.keep = true;
      });
      mergeStaticGroup(group);
      beam.rotation.x = -Math.PI / 2;
      beam.scale.set(0.85, 1.9, 1);
      beam.position.set(0, 0.07, spec.lampZ + 2.6);
      group.add(beam);
      this.scene.add(group);
      const car: (typeof this.trafficCars)[number] = {
        group, wheels: built.wheels,
        axis: starts[i].axis, road: starts[i].road, dir: starts[i].dir,
        pos: starts[i].pos, half: 5.5,
        speed: 0, cruise: spec.cruise,
        honkCd: 0, beam, lampMat,
        turn: null, pendingTurn: null, decidedFor: '',
        stuck: 0, waitTurn: 0, laneShift: 0, overtake: 0,
        kind: spec.kind, variant: spec.variant, len: spec.len,
        // Viatura e ambulância SEMPRE ativas no trânsito (v2.7:
        // "não tem ambulância" — rotação escondia as duas)
        active: i < this.trafficCap() - 2 ||
          spec.kind === 'policia' || spec.kind === 'ambulancia',
        riderHelmet: Boolean(spec.helmet), garupa: Boolean(spec.garupa),
      };
      group.visible = car.active;
      this.trafficCars.push(car);
      this.respawnTrafficCar(car, starts[i]);
    }
    // Pedestres atravessando na faixa do cruzamento central (x de -9 a 9)
    for (let i = 0; i < 4; i++) {
      const pedRig = createCharacterMesh({
        skinTone: skins[i % skins.length], hairStyle: 'curto', hairColor: '#241a12',
        outfit: 'camisa_floral', pants: 'bermuda_cargo', accessory: 'none', tattoo: 'none',
      }, undefined, { variant: i % 2 ? 'character-female-b' : 'character-male-c', tint: shirts[i % shirts.length] });
      const group = pedRig.group;
      const legL = pedRig.leftLeg; const legR = pedRig.rightLeg;
      const armL = pedRig.leftArm; const armR = pedRig.rightArm;
      this.scene.add(group);
      this.trafficPeds.push({
        group, bodyGroup: pedRig.bodyGroup, legL, legR, armL, armR, phase: i * 1.7,
        t: i / 4, speed: 0.028 + (i % 3) * 0.006,
        laneZ: i % 2 ? 9.6 : -9.6, dir: i % 2 ? -1 : 1,
      });
    }
  }

  private updateTraffic(dt: number): void {
    if (this.debugFreezeTraffic) return;
    this.trafficPhase += dt;
    const hour = this.clockMin / 60;
    const night = hour < 6.2 || hour > 18.2;
    // Semáforos acendem no ciclo (todos sincronizados no cruzamento)
    const zLight = this.trafficLightFor('z');
    for (const mats of this.trafficLampMats) {
      mats[0].emissiveIntensity = zLight === 'vermelho' ? 2.2 : 0.12;
      mats[1].emissiveIntensity = zLight === 'amarelo' ? 2.2 : 0.12;
      mats[2].emissiveIntensity = zLight === 'verde' ? 2.2 : 0.12;
    }
    const routes = this.trafficRoutes();
    const cap = this.trafficCap();
    // Teto de ativos (moto+carro) com rotação: quem sai de alcance
    // troca de lugar com um veículo guardado — a variedade brasileira
    // inteira aparece ao longo do tempo sem passar do teto do G9.
    let activeCount = this.trafficCars.filter((c) => c.active).length;
    if (activeCount > cap) {
      const far = [...this.trafficCars].filter((c) => c.active)
        .sort((a, b) => distance2D(b.group.position.x, b.group.position.z, this.playerX, this.playerZ)
          - distance2D(a.group.position.x, a.group.position.z, this.playerX, this.playerZ));
      for (const c of far.slice(0, activeCount - cap)) { c.active = false; c.group.visible = false; }
      activeCount = cap;
    } else if (activeCount < cap) {
      for (const c of this.trafficCars) {
        if (activeCount >= cap) break;
        if (!c.active) { c.active = true; this.respawnTrafficCar(c); activeCount += 1; }
      }
    }
    this.trafficCars.forEach((car) => {
      const cp = car.group.position;
      const distPlayer = distance2D(cp.x, cp.z, this.playerX, this.playerZ);
      car.group.visible = car.active && distPlayer < 200;
      if (!car.active) return;
      car.honkCd = Math.max(0, car.honkCd - dt);
      // Longe do jogador (ou ele teleportou): rotaciona a variedade
      // (esportiva é rara: quando sai, demora pra voltar) ou respawna
      // longe já andando. Nunca some na frente do jogador.
      if (distPlayer > 190) {
        const inactive = this.trafficCars.filter((c) => !c.active);
        const swap = inactive.length && Math.random() < 0.75 &&
          car.kind !== 'policia' && car.kind !== 'ambulancia'
          ? inactive[Math.floor(Math.random() * inactive.length)] : null;
        if (swap) {
          car.active = false;
          car.group.visible = false;
          swap.active = true;
          this.respawnTrafficCar(swap);
        } else {
          this.respawnTrafficCar(car);
        }
        return;
      }
      const route = routes.find((r) => r.axis === car.axis && r.road === car.road)
        ?? { axis: car.axis, road: car.road, half: car.half, intersections: [] as number[], signals: [] as number[], lo: -2400, hi: 2400, cruiseMul: 1 };
      car.half = route.half;
      let target = car.cruise * route.cruiseMul;

      if (car.turn) {
        // Convertendo: curva dentro do asfalto, devagar
        target = car.turn.turnSpeed;
        car.speed += THREE.MathUtils.clamp(target - car.speed, -10 * dt, 4 * dt);
        car.turn.t += (car.speed * dt) / car.turn.arcLen;
        const pt = turnBezierPoint(car.turn.p0, car.turn.pc, car.turn.p1, Math.min(1, car.turn.t));
        car.group.position.set(pt.x, groundHeightAt(pt.x, pt.z), pt.z);
        car.group.rotation.y = pt.yaw;
        if (car.turn.t >= 1) {
          car.axis = car.turn.newAxis;
          car.road = car.turn.newRoad;
          car.dir = car.turn.newDir;
          car.pos = car.turn.endPos;
          car.turn = null;
          car.pendingTurn = null;
          car.decidedFor = '';
          car.waitTurn = 0;
        }
      } else {
        const aheadX = car.axis === 'x' ? car.dir : 0;
        const aheadZ = car.axis === 'z' ? car.dir : 0;
        const cur = trafficPoint(car.axis, car.road, car.dir, car.pos, car.half, car.laneShift);
        const relAhead = (ox: number, oz: number) => ({
          ahead: (ox - cur.x) * aheadX + (oz - cur.z) * aheadZ,
          side: Math.abs((ox - cur.x) * aheadZ - (oz - cur.z) * aheadX),
        });

        // Próximo cruzamento: decide reto/direita/esquerda
        const crosses = route.intersections
          .map((c) => ({ c, d: (c - car.pos) * car.dir }))
          .filter((o) => o.d > -2)
          .sort((a, b) => a.d - b.d);
        const next = crosses[0];
        if (next && next.d < 16 && car.decidedFor !== `${car.axis}${car.road}:${next.c}`) {
          car.decidedFor = `${car.axis}${car.road}:${next.c}`;
          const deadEnd = Math.abs(car.road) === 60 && next.c === car.dir * 60
            && Math.abs(this.playerX) < 175;
          const regionCross = route.intersections.length === 1 && route.cruiseMul < 1;
          const roll = Math.random();
          if (deadEnd) {
            // Rua lateral acaba: vira pra dentro da cidade
            const towardCenter = car.axis === 'z'
              ? (car.road > 0 ? -1 : 1) : (car.road > 0 ? -1 : 1);
            const rightHeading = car.axis === 'z' ? -car.dir : car.dir;
            car.pendingTurn = rightHeading === towardCenter ? 'direita' : 'esquerda';
          } else if (regionCross) {
            car.pendingTurn = roll < 0.68 ? (roll < 0.34 ? 'direita' : 'esquerda') : null;
          } else if (route.cruiseMul > 1) {
            car.pendingTurn = roll < 0.14 ? (roll < 0.07 ? 'direita' : 'esquerda') : null;
          } else {
            car.pendingTurn = roll < 0.32 ? (roll < 0.17 ? 'direita' : 'esquerda') : null;
          }
        }
        // Começa a conversão 7 m antes do centro (entrada da curva)
        if (car.pendingTurn && next && next.d <= 7.2) {
          let blocked = false;
          if (car.pendingTurn === 'esquerda') {
            // Esquerda espera o fluxo contrário passar
            for (const other of this.trafficCars) {
              if (other === car || !other.active || other.axis !== car.axis || other.road !== car.road || other.dir === car.dir) continue;
              const gap = (other.pos - car.pos) * car.dir;
              if (gap > -4 && gap < 30 && other.speed > 1) blocked = true;
            }
          }
          if (blocked && car.waitTurn < 9) {
            car.waitTurn += dt;
            target = Math.min(target, Math.max(0, (next.d - 8.6) * 0.55));
          } else {
            const geo = trafficTurnGeometry(car.axis, car.road, car.dir, next.c, car.pendingTurn, car.half);
            car.pos = next.c - car.dir * 7;
            car.turn = {
              t: 0, arcLen: car.pendingTurn === 'direita' ? 10.5 : 15,
              turnSpeed: car.pendingTurn === 'direita' ? 4.4 : 5.2,
              ...geo,
            };
            car.laneShift = 0;
            car.overtake = 0;
          }
        }
        // Semáforo: para ANTES da faixa de pedestre (linha de retenção)
        for (const sig of route.signals) {
          // Linha de retenção pela FRENTE do veículo (caminhão para antes)
          const distStop = (sig - car.dir * (11.2 + car.len / 2) - car.pos) * car.dir;
          if (distStop < -2.5 || distStop > 34) continue;
          const light = this.trafficLightFor(car.axis);
          if (light === 'verde') continue;
          if (light === 'amarelo' && distStop < 5.5) continue; // já não para
          target = Math.min(target, Math.max(0, (distStop - 0.2) * 0.5));
        }
        // Cruzamento sem semáforo: dá preferência a quem já está nele
        if (next && next.d > 8 && next.d < 17 && !route.signals.includes(next.c)) {
          const crossX = car.axis === 'z' ? car.road : next.c;
          const crossZ = car.axis === 'z' ? next.c : car.road;
          for (const other of this.trafficCars) {
            if (other === car || !other.active) continue;
            const op = other.group.position;
            const sameLane = other.axis === car.axis && other.road === car.road && other.dir === car.dir;
            if (!sameLane && Math.abs(op.x - crossX) < 7.5 && Math.abs(op.z - crossZ) < 7.5) {
              target = Math.min(target, Math.max(0, (next.d - 9.5) * 0.5));
            }
          }
        }
        // Fila: não bate no veículo da frente (gap pelo comprimento)
        for (const other of this.trafficCars) {
          if (other === car || !other.active || other.axis !== car.axis || other.road !== car.road || other.dir !== car.dir) continue;
          const gap = (other.pos - car.pos) * car.dir;
          const minGap = (car.len + other.len) / 2 + 2.1;
          if (gap > 0 && gap < minGap + 7) {
            target = Math.min(target, Math.max(0, (gap - minGap) * 1.15));
          }
        }
        // Obstáculo na faixa (jogador a pé/de carro, pedestre, carro
        // parado): freia e buzina; se travar, desvia pela outra faixa
        // quando der — ou some e respawna longe já andando. Nunca fica
        // congelado na pista nem sobe na calçada pra desviar.
        let obstacleAhead = Infinity;
        const checkObstacle = (ox: number, oz: number) => {
          const rel = relAhead(ox, oz);
          if (rel.ahead > -4 && rel.ahead < 12 && rel.side < 2.3) {
            obstacleAhead = Math.min(obstacleAhead, rel.ahead);
          }
        };
        checkObstacle(this.playerX, this.playerZ);
        for (const ped of this.trafficPeds) {
          checkObstacle(ped.group.position.x, ped.group.position.z);
        }
        for (const v of this.vehicles) {
          if (v === this.currentVehicle) continue;
          if (['helicoptero', 'aviao', 'lancha'].includes(v.state.kind)) continue;
          checkObstacle(v.state.x, v.state.z);
        }
        const oncomingNear = this.trafficCars.some((other) => {
          if (other === car || !other.active || other.axis !== car.axis || other.road !== car.road || other.dir === car.dir) return false;
          const gap = (other.pos - car.pos) * car.dir;
          return gap > -6 && gap < 34;
        });
        if (obstacleAhead < 11) {
          if (car.overtake === 0) {
            target = Math.min(target, Math.max(0, (obstacleAhead - 4.6) * 0.8));
            if (car.honkCd <= 0 && obstacleAhead < 8 && distPlayer < 45) {
              car.honkCd = 4;
              audioEngine.playSample('buzina', 0.45);
            }
            if (car.speed < 1.2) car.stuck += dt; else car.stuck = Math.max(0, car.stuck - dt);
            const nearCross = next ? next.d < 22 : false;
            if (car.stuck > 2.4 && !oncomingNear && !nearCross && car.pendingTurn === null) {
              car.overtake = 1;
              car.stuck = 0;
            } else if (car.stuck > 11) {
              this.respawnTrafficCar(car);
              return;
            }
          } else if (car.overtake === 1) {
            target = Math.min(target, car.cruise * 0.8);
            if (oncomingNear && obstacleAhead > 2) {
              car.overtake = 2; // aborta e volta pra faixa
              target = 0;
            } else if (obstacleAhead < -3.5) {
              car.overtake = 2;
            }
          }
        } else {
          car.stuck = Math.max(0, car.stuck - dt * 2);
          if (car.overtake === 1) car.overtake = 2;
        }
        if (car.overtake === 1) {
          const opposite = -2 * trafficLaneOffset(car.axis, car.dir, car.half);
          car.laneShift += THREE.MathUtils.clamp(opposite - car.laneShift, -2.6 * dt, 2.6 * dt);
        } else if (car.overtake === 2) {
          car.laneShift += THREE.MathUtils.clamp(0 - car.laneShift, -2.6 * dt, 2.6 * dt);
          if (Math.abs(car.laneShift) < 0.05) { car.laneShift = 0; car.overtake = 0; }
        }

        car.speed += THREE.MathUtils.clamp(target - car.speed, -11 * dt, 4.6 * dt);
        if (car.speed < 0.02 && target > 0.5) car.speed = Math.min(target, 0.6);
        car.pos += car.dir * car.speed * dt;
        // Fim da rua (cidade/vilarejo): retorno na pista, sem calçada
        if ((car.dir > 0 && car.pos > route.hi - 3) || (car.dir < 0 && car.pos < route.lo + 3)) {
          if (route.cruiseMul > 1) {
            this.respawnTrafficCar(car);
            return;
          }
          const p0 = trafficPoint(car.axis, car.road, car.dir, car.pos, car.half);
          const newDir = (car.dir * -1) as 1 | -1;
          const p1 = trafficPoint(car.axis, car.road, newDir, car.pos, car.half);
          const pc = car.axis === 'z'
            ? { x: p0.x, z: car.pos + car.dir * 5 }
            : { x: car.pos + car.dir * 5, z: p0.z };
          car.turn = {
            t: 0, arcLen: 11, turnSpeed: 3.8, p0, pc, p1,
            newAxis: car.axis, newRoad: car.road, newDir, endPos: car.pos,
          };
          car.decidedFor = '';
        }
        const p = trafficPoint(car.axis, car.road, car.dir, car.pos, car.half, car.laneShift);
        car.group.position.set(p.x, groundHeightAt(p.x, p.z), p.z);
        car.group.rotation.y = car.axis === 'z'
          ? (car.dir > 0 ? 0 : Math.PI)
          : (car.dir > 0 ? Math.PI / 2 : -Math.PI / 2);
      }
      for (const w of car.wheels) w.rotation.x += (car.speed * dt) / 0.34;
      if (car.active && car.speed > 3.2 && !this.currentVehicle && !this.interiorLocation &&
          this.deathPhase === 'none' && !this.arrest &&
          distance2D(car.group.position.x, car.group.position.z, this.playerX, this.playerZ) < 1.85 &&
          Math.abs(car.group.position.y - this.playerY) < 1.8 && this.runOverCooldown <= 0) {
        this.runOverCooldown = 1.4;
        this.hurtPlayer(Math.min(80, 16 + car.speed * 3.4),
          'Você foi atropelado', car.group.position.x, car.group.position.z);
        car.speed *= 0.35;
      }
      car.lampMat.emissiveIntensity = night ? 2.6 : 0.15;
      (car.beam.material as THREE.MeshBasicMaterial).opacity = night ? 0.16 : 0;
    });
    // Pedestres: atravessam a avenida no vermelho dela, esperam no verde
    const nearCity = Math.hypot(this.playerX, this.playerZ) < 260;
    const pedGo = zLight === 'vermelho';
    for (const ped of this.trafficPeds) {
      ped.group.visible = nearCity;
      if (!nearCity) continue;
      const crossing = ped.t > 0.04 && ped.t < 0.96;
      const walking = pedGo || crossing;
      if (walking) ped.t += ped.speed * dt * 3.2;
      if (ped.t >= 1) { ped.t = 0; ped.dir = (ped.dir * -1) as 1 | -1; }
      const x = ped.dir > 0 ? -9.5 + ped.t * 19 : 9.5 - ped.t * 19;
      ped.phase += dt * (walking ? 8.5 : 0);
      const swing = walking ? Math.sin(ped.phase) * 0.55 : 0;
      ped.legL.rotation.x = swing;
      ped.legR.rotation.x = -swing;
      ped.armL.rotation.x = -swing * 0.8;
      ped.armR.rotation.x = swing * 0.8;
      ped.group.position.set(x, groundHeightAt(x, ped.laneZ) + (walking ? Math.abs(Math.sin(ped.phase)) * 0.05 : 0), ped.laneZ);
      ped.group.rotation.set(0, ped.dir > 0 ? Math.PI / 2 : -Math.PI / 2, 0);
      ped.bodyGroup.position.y = 0;
      ped.bodyGroup.rotation.set(0, 0, 0);
    }
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.addEventListener('mousedown', this.handleCanvasMouseDown);
    this.renderer.domElement.addEventListener('mouseup', this.handleCanvasMouseUp);
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.addEventListener('pointercancel', this.handlePointerUp);
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.addEventListener('contextmenu', this.handleContextMenu);

    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  };

  private handleBlur = (): void => {
    this.keys.clear();
    this.virtualMoveX = 0;
    this.virtualMoveZ = 0;
    this.virtualThrottle = 0;
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.keys.clear();
      this.virtualMoveX = 0;
      this.virtualMoveZ = 0;
    }
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleCanvasMouseDown = (e: MouseEvent): void => {
    if (this.screen !== 'playing' || this.modalPaused) return;
    audioEngine.unlock();
    if (e.button === 2 && !this.currentVehicle) {
      this.isAiming = true;
      this.emitHud();
    }
    // Clique esquerdo sem arrastar ataca (no pointerup); arrastar gira a câmera.
  };

  private handlePointerDown = (e: PointerEvent): void => {
    if (this.screen !== 'playing' || this.modalPaused) return;
    if (this.camDrag) return; // já tem um dedo arrastando a visão
    audioEngine.unlock();
    this.camDrag = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastY: e.clientY,
      moved: 0,
      startedAt: performance.now(),
      button: e.button,
    };
    try {
      try { this.renderer.domElement.setPointerCapture(e.pointerId); } catch { /* toque sintético sem captura */ }
    } catch {
      // ignore
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const drag = this.camDrag;
    if (!drag || drag.pointerId !== e.pointerId) return;
    if (this.screen !== 'playing' || this.modalPaused) return;
    let dx = e.clientX - drag.lastX;
    let dy = e.clientY - drag.lastY;
    if (document.body.dataset.girado === '1') {
      const t = dx; dx = dy; dy = -t; // eixos do jogo girado 90°
    }
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.moved > 6) {
      // Arrastar move a visão ao redor do personagem/veículo
      this.camYaw -= dx * 0.0052;
      this.camPitch = Math.max(-0.18, Math.min(1.0, this.camPitch + dy * 0.0042));
      this.lastCamDragAt = this.elapsedSim;
      this.camCentering = false;
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    const drag = this.camDrag;
    if (!drag || drag.pointerId !== e.pointerId) return;
    this.camDrag = null;
    if (this.screen !== 'playing' || this.modalPaused) return;
    const quickTap = drag.moved <= 6 && performance.now() - drag.startedAt < 450;
    if (!quickTap) return;
    const now = performance.now();
    if (now - this.lastTapAt < 380) {
      // Toque duplo / clique duplo: centraliza a visão atrás do personagem
      this.lastTapAt = 0;
      this.camCentering = true;
      return;
    }
    this.lastTapAt = now;
    // Toque/clique sem arrastar: atacar (mouse) — no toque, só se não for
    // área de joystick/botões (esses são DOM acima do canvas).
    if (e.pointerType === 'mouse' && drag.button === 0 && !this.currentVehicle) {
      this.triggerAttack();
    }
  };

  private handleCanvasMouseUp = (e: MouseEvent): void => {
    if (e.button === 2 && this.isAiming) {
      this.isAiming = false;
      this.emitHud();
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
      return;
    }

    const code = e.code;

    if (this.screen === 'title') {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startGame();
      }
      return;
    }

    if (code === 'Escape' || code === 'KeyP') {
      if (this.screen === 'playing' && !this.modalPaused) {
        this.pauseGame();
      } else if (this.screen === 'paused') {
        this.resumeGame();
      }
      return;
    }

    if (code === 'KeyT' && this.screen === 'playing') {
      this.onOpenJobs?.();
      return;
    }

    if (this.screen !== 'playing' || this.modalPaused) return;

    audioEngine.unlock();

    if (this.cutscene) {
      if (code === 'Space' || code === 'Enter') {
        e.preventDefault();
        this.skipCutscene();
      }
      return;
    }

    this.keys.add(code);

    if (e.repeat) return;

    if (code === 'KeyX') {
      this.surrenderToPolice();
    } else if (code === 'KeyF') {
      if (!this.interiorLocation) this.toggleVehicle();
    } else if (code === 'KeyE') {
      if (this.activeJob && this.activeJob.actionLabel) this.triggerJobAction();
      else this.triggerInteract();
    } else if (code === 'KeyR') {
      this.triggerRobbery();
    } else if (code === 'KeyQ') {
      if (!this.currentVehicle) this.triggerAttack();
    } else if (code === 'KeyC') {
      if (!this.currentVehicle) this.toggleCrouch();
    } else if (code === 'KeyV') {
      if (!this.currentVehicle) this.toggleAim();
    } else if (code === 'KeyN') {
      if (this.currentVehicle) this.cycleRadio(1);
    } else if (code === 'KeyB') {
      this.honk();
    } else if (code === 'KeyH') {
      this.toggleSiren();
    } else if (code === 'KeyK') {
      this.useMedkit();
    } else if (code === 'Digit1' || code === 'Digit2' || code === 'Digit3') {
      this.cycleWeapon();
    } else if (code === 'KeyL') {
      this.reloadWeapon();
    } else if (code === 'KeyG') {
      this.doHouseAction();
    } else if (code === 'Space' && !this.currentVehicle && this.playerGrounded) {
      this.triggerJump();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  public startGame(): void {
    audioEngine.unlock();
    this.keys.clear();
    this.modalPaused = false;
    this.screen = 'playing';
    document.body.dataset.state = 'playing';
    if ((this.profile.prisonRemaining ?? 0) > 0 && !this.arrest) this.placePlayerInCell(false);
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    this.emitHud();
    // Intro da história (v3.0): quem é o Cauã e a decisão de hoje.
    if (!this.introShown && proximaMissaoHistoria(this.profile.completedMissions)) {
      this.introShown = true;
      const m = this.activeMission;
      this.startCutscene(
        `🎓 ${PROTAGONISTA.nome} — estudante do SEJA`,
        PROTAGONISTA.apelido,
        `${PROTAGONISTA.intro} Missão: ${m?.title ?? 'Aula ou baguncinha?'}`,
        this.playerX, this.playerZ, 6.5
      );
    }
  }

  public pauseGame(): void {
    this.keys.clear();
    this.screen = 'paused';
    document.body.dataset.state = 'paused';
    this.emitHud();
  }

  public resumeGame(): void {
    this.keys.clear();
    this.screen = 'playing';
    document.body.dataset.state = 'playing';
    this.emitHud();
  }

  public restartAfterGameOver(): void {
    if (this.deathPhase !== 'none') {
      this.wakeFromDeath();
      return;
    }
    this.screen = 'playing';
    document.body.dataset.state = 'playing';
    const hospital = WORLD_LOCATIONS.find((l) => l.id === 'hospital');
    if (hospital) this.enterInterior(hospital);
    this.emitHud();
  }

  public returnToTitle(): void {
    this.keys.clear();
    this.cutscene = null;
    this.interiorLocation = null;
    this.modalPaused = false;
    this.screen = 'title';
    document.body.dataset.state = 'title';
    this.emitHud();
  }

  public setModalPaused(paused: boolean): void {
    this.modalPaused = paused;
    if (paused) this.keys.clear();
  }

  public setGpsTarget(loc: WorldLocation | null): void {
    if (!loc) {
      this.gpsTarget = null;
      this.gpsBeacon.visible = false;
    } else {
      this.gpsTarget = { name: loc.name, x: loc.interactX, z: loc.interactZ };
      this.gpsBeacon.visible = true;
      this.gpsBeacon.position.set(loc.interactX, groundHeightAt(loc.interactX, loc.interactZ), loc.interactZ);
      this.showToast(`GPS traçado para ${loc.shortName}`);
    }
    this.emitHud();
  }

  /** Salva o progresso da história (missão/etapa/escolha) no perfil. */
  private saveStoryProgress(choice?: string | null): void {
    if (!this.activeMission || !MISSOES_HISTORIA.some((m) => m.id === this.activeMission!.id)) return;
    this.profile.story = {
      missionId: this.activeMission.id,
      stepIndex: this.activeMissionStepIndex,
      choice: choice !== undefined ? choice : (this.profile.story?.choice ?? null),
    };
    this.saveProfile();
  }

  /** Escolha da história (M1: 'aula' ou 'bagunca') — botões no HUD. */
  public chooseStory(choiceId: string): void {
    const m = this.activeMission;
    if (!m?.branch) return;
    const step = m.steps[this.activeMissionStepIndex];
    if (!step || step.kind !== 'escolha') return;
    if (distance2D(this.playerX, this.playerZ, step.targetX, step.targetZ) > step.radius + 2) return;
    const option = m.branch.options.find((o) => o.id === choiceId);
    if (!option) return;
    this.activeMission = aplicarEscolha(m, choiceId);
    // A etapa da escolha vira a primeira etapa do caminho escolhido
    this.saveStoryProgress(choiceId);
    const nextStep = this.activeMission.steps[this.activeMissionStepIndex];
    if (nextStep) {
      this.gpsTarget = { name: this.activeMission.title, x: nextStep.targetX, z: nextStep.targetZ };
      this.gpsBeacon.visible = true;
      this.gpsBeacon.position.set(nextStep.targetX, groundHeightAt(nextStep.targetX, nextStep.targetZ), nextStep.targetZ);
    }
    this.voiceSubtitle = {
      speaker: choiceId === 'aula' ? 'Professora Marta (SEJA)' : PROTAGONISTA.nome,
      text: choiceId === 'aula'
        ? 'Isso aí, Cauã! Entra que a aula vai começar.'
        : 'Hoje não, professora... baguncinha pela cidade!',
    };
    this.voiceTimer = 4.2;
    this.showToast(`${option.label} — ${nextStep?.label ?? ''}`);
    this.emitHud();
  }

  public selectMission(missionId: string): void {
    const m = [...MISSOES_HISTORIA, ...MISSIONS].find((item) => item.id === missionId);
    if (!m) return;
    const isStory = MISSOES_HISTORIA.some((x) => x.id === m.id);
    const savedChoice = isStory && this.profile.story?.missionId === m.id
      ? this.profile.story.choice : null;
    this.activeMission = savedChoice
      ? aplicarEscolha(m, savedChoice)
      : (JSON.parse(JSON.stringify(m)) as MissionDef);
    this.activeMissionStepIndex = 0;
    if (isStory) this.saveStoryProgress(savedChoice);
    const step0 = m.steps[0];
    if (step0) {
      this.gpsTarget = { name: m.title, x: step0.targetX, z: step0.targetZ };
      this.gpsBeacon.visible = true;
      this.gpsBeacon.position.set(step0.targetX, groundHeightAt(step0.targetX, step0.targetZ), step0.targetZ);
      this.startCutscene(m.title, m.giver, m.description, step0.targetX, step0.targetZ);
    }
    this.showToast(`Missão iniciada: ${m.title}`);
    this.emitHud();
  }

  public startDynamicMission(): void {
    this.dynamicMissionSeed += 1;
    const dyn = generateDynamicMission(this.dynamicMissionSeed, WORLD_LOCATIONS);
    this.activeMission = dyn;
    this.activeMissionStepIndex = 0;
    const step0 = dyn.steps[0];
    if (step0) {
      this.gpsTarget = { name: dyn.title, x: step0.targetX, z: step0.targetZ };
      this.gpsBeacon.visible = true;
      this.gpsBeacon.position.set(step0.targetX, groundHeightAt(step0.targetX, step0.targetZ), step0.targetZ);
      this.startCutscene(dyn.title, dyn.giver, dyn.description, step0.targetX, step0.targetZ);
    }
    this.showToast(`Nova Missão Dinâmica: ${dyn.title}`);
    this.emitHud();
  }

  public startCutscene(
    title: string,
    speaker: string,
    dialogue: string,
    focusX: number,
    focusZ: number,
    duration = 5.0
  ): void {
    this.keys.clear();
    const targetX = this.interiorLocation ? this.interiorLocation.x : focusX;
    const targetZ = this.interiorLocation ? this.interiorLocation.z : focusZ;
    const startOffset = this.interiorLocation ? new THREE.Vector3(-4.5, 3.2, 5.2) : new THREE.Vector3(16, 12, 18);
    const endOffset = this.interiorLocation ? new THREE.Vector3(4.5, 2.6, 3.2) : new THREE.Vector3(-12, 8.5, 14);
    const baseY = this.interiorLocation ? 1.5 : groundHeightAt(targetX, targetZ) + 2.5;

    this.cutscene = {
      title,
      speaker,
      dialogue,
      timer: 0,
      duration,
      camStart: new THREE.Vector3(targetX + startOffset.x, baseY + startOffset.y, targetZ + startOffset.z),
      camEnd: new THREE.Vector3(targetX + endOffset.x, baseY + endOffset.y, targetZ + endOffset.z),
      lookTarget: new THREE.Vector3(targetX, baseY, targetZ),
    };
    this.voiceSubtitle = { speaker, text: dialogue };
    this.voiceTimer = duration;
    audioEngine.speakNpcLine(dialogue, 'comerciante');
    this.emitHud();
  }

  public skipCutscene(): void {
    if (!this.cutscene) return;
    this.cutscene = null;
    this.voiceSubtitle = null;
    this.voiceTimer = 0;
    this.emitHud();
  }

  public buyShopItem(item: ShopItem): { success: boolean; message: string } {
    const result = applyShopPurchase(this.profile, item);
    if (result.success) {
      this.profile = result.updatedProfile;
      this.logTransaction(`Compra: ${item.name}`, -item.price);
      // Casa das Armas: arma comprada entra no inventário salvo e já equipa
      const weaponId = weaponIdOfItem(item.id);
      if (weaponId) {
        const owned = [...(this.profile.weapons ?? ['pistola'])];
        if (!owned.includes(weaponId)) owned.push(weaponId);
        this.profile.weapons = owned;
        this.profile.currentWeapon = weaponId;
        this.magAmmo = weaponDef(weaponId).magSize;
        setRigWeapon(this.playerRig, weaponId);
      }
      this.saveProfile();
      audioEngine.playCash();
      if (
        item.effectType === 'outfit' ||
        item.effectType === 'pants' ||
        item.effectType === 'hair' ||
        item.effectType === 'accessory' ||
        item.effectType === 'tattoo'
      ) {
        this.rebuildPlayerAppearance(this.profile.customization);
      }
      this.showToast(result.message);
      this.emitHud();
    }
    return { success: result.success, message: result.message };
  }

  private logTransaction(label: string, amount: number): void {
    const list = this.profile.transactions ?? [];
    list.unshift({ label, amount, at: new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) });
    this.profile.transactions = list.slice(0, 30);
  }
  public getBankInfo(): { cash: number; bankBalance: number; transactions: { label: string; amount: number; at: string }[] } {
    return { cash: Math.round(this.profile.cash), bankBalance: Math.round(this.profile.bankBalance),
      transactions: this.profile.transactions ?? [] };
  }
  public transferToNpc(name: string, amount: number): { success: boolean; message: string } {
    if (amount <= 0) return { success: false, message: 'Valor inválido.' };
    if (this.profile.bankBalance < amount) return { success: false, message: 'Saldo na conta insuficiente pra transferir.' };
    this.profile.bankBalance -= amount;
    this.logTransaction(`Transferência para ${name}`, -amount);
    this.saveProfile(); audioEngine.playCash(); this.emitHud();
    return { success: true, message: `Transferido R$ ${amount} para ${name}.` };
  }

  public bankTransfer(mode: 'deposit' | 'withdraw', amount: number): { success: boolean; message: string } {
    if (amount <= 0) return { success: false, message: 'Valor inválido.' };
    if (mode === 'deposit') {
      if (this.profile.cash < amount) {
        return { success: false, message: 'Dinheiro em mãos insuficiente.' };
      }
      this.profile.cash -= amount;
      this.profile.bankBalance += amount;
      this.logTransaction('Depósito pelo celular/banco', amount);
      this.saveProfile();
      audioEngine.playCash();
      this.emitHud();
      return { success: true, message: `Depositado R$ ${amount} no Banco do Brasil.` };
    } else {
      if (this.profile.bankBalance < amount) {
        return { success: false, message: 'Saldo bancário insuficiente.' };
      }
      this.profile.bankBalance -= amount;
      this.profile.cash += amount;
      this.logTransaction('Saque pelo celular/banco', -amount);
      this.saveProfile();
      audioEngine.playCash();
      this.emitHud();
      return { success: true, message: `Sacado R$ ${amount} da conta.` };
    }
  }

  public useMedkit(): void {
    if (this.isControlLocked() || (this.profile.prisonRemaining ?? 0) > 0) return;
    if (this.profile.hp >= this.profile.maxHp) return;
    if (this.profile.medkits > 0) {
      this.profile.medkits -= 1;
      this.healPlayer(55);
      this.saveProfile();
      audioEngine.playCash();
      this.showToast('Kit médico usado! +55 Vida');
      this.emitHud();
    }
  }

  public setVirtualMove(x: number, z: number): void {
    this.virtualMoveX = Math.max(-1, Math.min(1, x));
    this.virtualMoveZ = Math.max(-1, Math.min(1, z));
  }

  public setVirtualThrottle(v: number): void {
    this.virtualThrottle = Math.max(-1, Math.min(1, v));
  }

  public setVirtualAscend(v: number): void {
    this.virtualAscend = Math.max(-1, Math.min(1, v));
  }

  public toggleSprint(): void {
    this.isSprintingToggle = !this.isSprintingToggle;
    this.emitHud();
  }

  public toggleCrouch(): void {
    if (this.isControlLocked() || (this.profile.prisonRemaining ?? 0) > 0) return;
    if (this.currentVehicle) return;
    this.isCrouching = !this.isCrouching;
    if (this.isCrouching) this.isSprintingToggle = false;
    this.emitHud();
  }

  public toggleAim(): void {
    if (this.isControlLocked() || (this.profile.prisonRemaining ?? 0) > 0) return;
    if (this.currentVehicle) return;
    this.isAiming = !this.isAiming;
    this.emitHud();
  }

  public triggerJump(): void {
    if (this.isControlLocked() || (this.profile.prisonRemaining ?? 0) > 0) return;
    if (this.currentVehicle) return;
    if (this.swimming) {
      this.playerVy = 4.0; // sai da água sem voar
      this.playerGrounded = false;
      this.swimming = false;
      this.splashBurst(this.playerX, this.playerY + 0.8, this.playerZ);
      return;
    }
    if (this.playerGrounded) {
      this.isCrouching = false;
      // Pulo baixo de pessoa normal (pedido 17/12): vy 5.3 com gravidade
      // 20 = ~0,70 m de altura (antes 7.8 = ~1,52 m, super-herói).
      // Sobe meio-fio/caixa baixa; escadaria/loja não dependem de pulo.
      this.playerVy = 5.3;
      this.playerJumpElapsed = 0;
      this.playerGrounded = false;
      audioEngine.playStep();
    }
  }

  public fireAction(): void {
    if (!this.currentVehicle) {
      audioEngine.unlock();
      this.triggerAttack();
    }
  }

  public cycleRadio(dir: 1 | -1 = 1): void {
    if (!this.currentVehicle) return;
    const r = audioEngine.cycleRadioStation(dir);
    this.showToast(r.active ? `Rádio: ${r.frequency} · ${r.stationName}` : 'Rádio Desligada');
    this.emitHud();
  }

  /** Sirene/giroflex de viatura, ambulância e bombeiros (tecla H ou botão). */
  public honk(): void {
    const v = this.currentVehicle;
    if (!v) return;
    const truck = ['bombeiro', 'caminhao_lixo', 'van_onibus'].includes(v.state.kind);
    audioEngine.playSample(truck ? 'buzina_caminhao' : 'buzina', 0.85);
    this.showToast('📣 Bibi!');
  }

  public toggleSiren(): void {
    const v = this.currentVehicle;
    if (!v) return;
    if (!['policia', 'ambulancia', 'bombeiro'].includes(v.state.kind)) return;
    v.state.sirenActive = !v.state.sirenActive;
    this.showToast(v.state.sirenActive ? '🚨 Sirene ligada' : 'Sirene desligada');
    this.emitHud();
  }

  public toggleVehicle(): void {
    if (this.isControlLocked() || (this.profile.prisonRemaining ?? 0) > 0) return;
    if (this.jobActionRun) return;
    if (this.activeJob?.pushingMaca && !this.currentVehicle) {
      this.showToast('Leve a maca até a ambulância primeiro!');
      return;
    }
    if (this.currentVehicle) {
      const v = this.currentVehicle;
      // Voando não sai (sem paraquedas no jogo): pousa primeiro
      if (
        (v.state.kind === 'helicoptero' || v.state.kind === 'aviao') &&
        v.state.y > groundHeightAt(v.state.x, v.state.z) + 1.6
      ) {
        this.showToast('🛬 Pousa primeiro pra sair do voo!');
        return;
      }
      if (v.state.kind === 'aviao' && Math.abs(v.state.speed) > 9) {
        this.showToast('🛬 Freia o avião pra sair!');
        return;
      }
      // Exit vehicle with animated step-out transition
      v.state.occupiedByPlayer = false;
      v.state.sirenActive = false; // sirene desliga ao sair
      v.state.speed *= 0.3;
      this.currentVehicle = null;
      this.isCrouching = false;
      this.isAiming = false;
      this.playerRig.group.visible = true;

      const startX = v.state.x + Math.cos(v.state.yaw) * 0.9;
      const startZ = v.state.z - Math.sin(v.state.yaw) * 0.9;
      const endX = v.state.x + Math.cos(v.state.yaw) * 2.5;
      const endZ = v.state.z - Math.sin(v.state.yaw) * 2.5;
      this.playerX = startX;
      this.playerZ = startZ;
      this.playerY = Math.max(groundHeightAt(endX, endZ), v.state.y);
      this.playerVy = 0;
      this.playerYaw = v.state.yaw + Math.PI / 2;
      this.playerExitAnim = {
        timer: 0,
        duration: 0.65,
        startX,
        startZ,
        endX,
        endZ,
      };
      this.playerActionState = 'sair_veiculo';
      this.playerRig.bodyGroup.rotation.set(0, 0, 0);
      this.playerRig.bodyGroup.position.y = 0;
      this.camYaw = this.playerYaw + Math.PI;
      this.showToast(v.state.kind === 'bicicleta'
        ? `Largou a ${v.state.name} encostada`
        : `Saiu de ${v.state.name}`);
      this.emitHud();
      return;
    }

    const nearest = this.findNearestVehicle(5.6);
    if (!nearest) return;

    nearest.state.occupiedByPlayer = true;
    if (nearest.state.kind !== 'bicicleta') audioEngine.playSample('porta', 0.7);
    if (!['aviao', 'helicoptero', 'bicicleta'].includes(nearest.state.kind)) {
      setTimeout(() => audioEngine.playSample('motor_ligando', 0.65), 350);
    }
    this.currentVehicle = nearest;
    this.isCrouching = false;
    this.isAiming = false;
    this.playerExitAnim = null;
    // Na bicicleta o Cauã fica VISÍVEL pedalando; nos outros, dentro
    this.playerRig.group.visible = nearest.state.kind === 'bicicleta';
    if (nearest.state.kind === 'bicicleta') this.playerActionState = 'pedalar';

    // Eject any police officer riding inside if player commandeers the car
    for (const n of this.npcs) {
      if (n.state.inVehicleId === nearest.state.id) {
        this.ejectNpcFromVehicle(n, nearest);
      }
    }

    const radioState = audioEngine.getRadioHudState(true);
    if (nearest.state.kind === 'helicoptero') {
      this.showToast('🚁 Segura ⬆ SUBIR pra levantar reto · analógico voa · ⬇ pousa');
    } else if (nearest.state.kind === 'aviao') {
      this.showToast('✈️ Acelera na pista até decolar · ⬆ sobe · ⬇ desce');
    } else if (nearest.state.kind === 'bicicleta') {
      this.showToast('🚲 Pedala com o acelerador/joystick · correr = pedalar em pé · [F] larga a bicicleta');
    } else {
      this.showToast(
        radioState?.active
          ? `Entrou em ${nearest.state.name} · ${radioState.frequency}`
          : `Entrou em ${nearest.state.name}`
      );
    }

    // Roubar viatura = estrela na hora; carro comum com testemunha perto também
    if (nearest.state.kind === 'policia') {
      this.addCrime(2, '🚔 Roubou a viatura!');
      audioEngine.playAlarm();
    } else if (!['aviao', 'helicoptero', 'lancha', 'bicicleta'].includes(nearest.state.kind)) {
      const witness = this.npcs.some((n) => n.state.role === 'policial' &&
        distance2D(n.state.x, n.state.z, this.playerX, this.playerZ) < 26);
      if (witness) this.addCrime(2, '🚔 PM viu você roubar o carro!');
    }
    this.checkMissionProgress();
    this.emitHud();
  }

  private ejectNpcFromVehicle(node: NpcRenderNode, vehicle: VehicleRenderNode): void {
    const n = node.state;
    const v = vehicle.state;
    n.inVehicleId = null;
    n.exitAnimTimer = 0.75;
    vehicle.doorOpenTimer = 1.6;
    n.actionState = 'sair_veiculo';
    n.behavior = 'saindo_carro';
    n.x = v.x + Math.cos(v.yaw) * 1.1;
    n.z = v.z - Math.sin(v.yaw) * 1.1;
    n.targetX = v.x + Math.cos(v.yaw) * 2.5;
    n.targetZ = v.z - Math.sin(v.yaw) * 2.5;
    n.yaw = Math.atan2(this.playerX - n.x, this.playerZ - n.z);
    node.rig.group.visible = true;
    node.rig.group.position.set(n.x, groundHeightAt(n.x, n.z), n.z);
  }

  /** Porta automática: abre sozinha ao aproximar a pé, fecha ao afastar. */
  private updateShopDoors(dt: number): void {
    for (const entry of this.shopDoors) {
      const d = doorwayFor(entry.loc);
      const houseLocked =
        entry.loc.category === 'moradia' &&
        !(this.profile.ownedHouses ?? []).includes(entry.loc.id) &&
        !this.interiorLocation;
      // Pedestre de rotina também abre a porta (entra/sai de verdade)
      const npcNear = this.npcs.some((node) =>
        node.mode === 'rotina' && node.routineDoorId === entry.loc.id &&
        distance2D(node.state.x, node.state.z, d.doorX, d.doorZ) < 4.6);
      const near =
        npcNear ||
        (!houseLocked &&
        !this.currentVehicle &&
        this.screen === 'playing' &&
        distance2D(this.playerX, this.playerZ, d.doorX, d.doorZ) < 4.4);
      const target = near ? 1 : 0;
      entry.open = THREE.MathUtils.clamp(
        entry.open + Math.sign(target - entry.open) * dt * 2.6,
        0,
        1
      );
      const slide = 0.75 + entry.open * 1.38;
      entry.door.left.position.x = -slide;
      entry.door.right.position.x = slide;
      if (entry.open > 0.55) this.openDoorIds.add(entry.loc.id);
      else this.openDoorIds.delete(entry.loc.id);
    }
  }

  /** Detecta entrar/sair andando e cumprimenta no balcão. */
  private updateInteriorDetection(): void {
    const inside =
      WORLD_LOCATIONS.find((loc) => isInsideLocation(loc, this.playerX, this.playerZ)) ?? null;
    if (inside?.id === this.interiorLocation?.id) return;
    const prev = this.interiorLocation;
    this.interiorLocation = inside;
    if (inside) {
      if (inside.shopType === 'hospital') this.hospitalHealToastShown = false;
      const greeting =
        inside.category === 'moradia'
          ? 'Sua casa! Durma na cama pra salvar e regenerar.'
          : inside.shopType === 'banco'
          ? 'Bem-vindo ao Banco do Brasil! Chegue no balcão para depositar ou sacar.'
          : inside.shopType === 'hospital'
          ? 'Bem-vindo ao Hospital SAMU! Recepção aqui, macas dos lados.'
          : inside.shopType === 'farmacia'
          ? 'Boa tarde! Temos kit médico, analgésico e vitaminas no balcão.'
          : inside.id === 'bombeiros'
          ? 'Quartel 193! Pegue um chamado de bombeiro no painel de Trabalhos [T].'
          : inside.id === 'escola'
          ? 'Bem-vindo à Escola Municipal! Sala de aula pronta.'
          : inside.shopType === 'armas'
          ? 'Seja bem-vindo à Casa das Armas! Espingarda, rifle, munição e colete — chega no balcão, parceiro.'
          : `Seja bem-vindo ao ${inside.shortName}! Chegue até o balcão para ser atendido.`;
      this.voiceSubtitle = { speaker: inside.category === 'moradia' ? inside.shortName : `Atendente (${inside.shortName})`, text: greeting };
      this.voiceTimer = 4.8;
      audioEngine.speakNpcLine(greeting, 'comerciante');
      this.showToast(`Entrou em ${inside.name}`);
    } else if (prev) {
      this.showToast(`Saiu de ${prev.shortName}`);
    }
    this.emitHud();
  }

  /** Coloca o jogador já dentro, logo após a porta (alta do hospital/debug). */
  public enterInterior(loc: WorldLocation): void {
    if (this.currentVehicle) return;
    const d = doorwayFor(loc);
    this.playerX = d.doorX - d.outX * 2.4;
    this.playerZ = d.doorZ - d.outZ * 2.4;
    this.playerY = groundHeightAt(this.playerX, this.playerZ);
    this.playerVy = 0;
    this.playerYaw = Math.atan2(-d.outX, -d.outZ);
    this.playerGrounded = true;
    this.camYaw = this.playerYaw + Math.PI;
    this.camPitch = 0.28;
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.updateInteriorDetection();
    this.emitHud();
  }

  /** Coloca o jogador logo fora da porta (debug). Sair normal é andando. */
  public exitInterior(): void {
    if (!this.interiorLocation) return;
    const d = doorwayFor(this.interiorLocation);
    this.playerX = d.doorX + d.outX * 2.4;
    this.playerZ = d.doorZ + d.outZ * 2.4;
    this.playerY = groundHeightAt(this.playerX, this.playerZ);
    this.playerVy = 0;
    this.playerGrounded = true;
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.updateInteriorDetection();
    this.emitHud();
  }

  public openCurrentInteriorShop(): void {
    if (!this.interiorLocation) return;
    if (this.interiorLocation.shopType) {
      this.onOpenShop(this.interiorLocation);
    } else {
      this.showToast(
        `${this.interiorLocation.shortName}: atendimento pelo painel de Trabalhos [T]`
      );
      this.emitHud();
    }
  }

  public triggerInteract(): void {
    if (this.isControlLocked() || (this.profile.prisonRemaining ?? 0) > 0) return;
    // Etapa de missão que pede interação [E] (sala, feira, rodoviária…)
    if (this.checkMissionProgress(undefined, false, true)) return;
    if (this.interiorLocation) {
      const d = doorwayFor(this.interiorLocation);
      const nearCounter =
        distance2D(this.playerX, this.playerZ, d.counterX, d.counterZ) <= 4.2;
      if (this.interiorLocation.shopType && nearCounter) {
        this.onOpenShop(this.interiorLocation);
        return;
      }
      if (!this.interiorLocation.shopType && nearCounter) {
        this.openCurrentInteriorShop();
        return;
      }
      this.showToast('Chegue até o balcão para ser atendido');
      this.emitHud();
      return;
    }

    const loc = findNearestLocation(this.playerX, this.playerZ, 8.5);
    if (loc && isEnterableLocation(loc)) {
      this.showToast(`Entre andando: a porta de vidro do ${loc.shortName} abre sozinha`);
      this.emitHud();
      return;
    }

    const npc = this.findNearestNpc(6.5);
    if (npc) {
      const lines = npc.state.voiceLines;
      const line = lines[Math.floor(Math.random() * lines.length)];
      this.voiceSubtitle = { speaker: npc.state.name, text: line };
      this.voiceTimer = 4.8;
      audioEngine.speakNpcLine(line, npc.state.role);
      this.emitHud();
    }
  }

  public triggerRobbery(): void {
    if (this.isControlLocked() || (this.profile.prisonRemaining ?? 0) > 0) return;
    const loc = this.interiorLocation ?? findNearestLocation(this.playerX, this.playerZ, 9.0);
    if (!loc) return;
    this.robAnimTimer = 0.85;
    this.playerActionState = 'roubar';
    const res = performRobbery(this.profile, loc, this.robCooldowns, this.elapsedSim);
    if (res.success) {
      this.profile = res.updatedProfile;
      this.robCooldowns = res.updatedCooldowns;
      this.saveProfile();
      audioEngine.playAlarm();
      audioEngine.playCash();
      this.trauma = 0.55;
      this.showToast(res.message);
      this.speakNearbyReaction(
        this.interiorLocation
          ? 'Isso é um assalto! Passa toda a grana do caixa!'
          : 'Assalto em andamento! Chama a polícia!'
      );
      this.checkMissionProgress(loc.id, true);
    } else {
      this.showToast(res.message);
    }
    this.emitHud();
  }

  private speakNearbyReaction(text: string): void {
    this.voiceSubtitle = { speaker: 'Testemunha na Rua', text };
    this.voiceTimer = 4.2;
    audioEngine.speakNpcLine(text, 'cidadao');
    for (const n of this.npcs) {
      if (distance2D(n.state.x, n.state.z, this.playerX, this.playerZ) < 25 && n.state.role === 'cidadao') {
        n.state.fleeing = true;
      }
    }
  }

  private triggerAttack(): void {
    if (this.isControlLocked() || (this.profile.prisonRemaining ?? 0) > 0) return;
    if (this.attackCooldown > 0) return;
    if (this.jobActionRun || this.sprayingWater) return;
    // Atirar/mirar na direção que a câmera olha
    if (!this.interiorLocation) this.playerYaw = this.camYaw + Math.PI;
    const wdef = weaponDef(this.profile.currentWeapon ?? 'pistola');
    this.attackCooldown = wdef.cooldown;
    this.punchAnimTimer = 0.22;

    if (this.reloadTimer > 0) return;
    const isKnife = wdef.id === 'faca' || wdef.id === 'punho';
    if (isKnife) {
      audioEngine.playPunch();
      this.trauma = Math.min(1, this.trauma + 0.08);
    } else if (this.magAmmo > 0) {
      this.magAmmo -= 1;
      // Atirar perto de PM sobe estrela
      const pmNear = this.npcs.some((n) => n.state.role === 'policial' &&
        distance2D(n.state.x, n.state.z, this.playerX, this.playerZ) < 30);
      if (pmNear) this.addCrime(2, '🚔 PM ouviu o tiro!');
      // Entrar atirando perto da gangue provoca o grupo inteiro
      for (const n of this.npcs) {
        if (n.gangGroup && n.state.hp > 0 &&
            distance2D(n.state.x, n.state.z, this.playerX, this.playerZ) < 38) {
          this.provokeGang(n.gangGroup);
          break;
        }
      }
      audioEngine.playShot();
      const dirX = Math.sin(this.playerYaw);
      const dirZ = Math.cos(this.playerYaw);
      // Espingarda espalha chumbo, precisao vai longe e rapido
      const pellets = wdef.id === 'espingarda' ? 6 : 1;
      const speed = wdef.id === 'sniper' ? 95 : 42;
      for (let pi = 0; pi < pellets; pi++) {
        const spread = pellets > 1 ? (Math.random() - 0.5) * 0.14 : 0;
        const cos = Math.cos(spread), sin = Math.sin(spread);
        const bullet = new THREE.Mesh(
          new THREE.SphereGeometry(0.11, 6, 6),
          new THREE.MeshBasicMaterial({ color: '#c2a95c' })
        );
        bullet.position.set(this.playerX + dirX * 0.7, this.playerY + 1.35, this.playerZ + dirZ * 0.7);
        this.scene.add(bullet);
        this.bullets.push({
          mesh: bullet,
          vx: (dirX * cos - dirZ * sin) * speed,
          vy: 0,
          vz: (dirX * sin + dirZ * cos) * speed,
          life: wdef.id === 'sniper' ? 2.4 : pellets > 1 ? 0.55 : 1.1,
          dmg: pellets > 1 ? Math.round(wdef.damage / pellets) + 2 : wdef.damage,
        });
      }
      this.trauma = Math.min(1, this.trauma + 0.18);
    } else if (this.profile.ammo > 0) {
      this.reloadWeapon();
      audioEngine.playPunch();
    } else {
      audioEngine.playPunch();
    }

    // Melee hit check (faca bate mais forte e um pouco mais longe)
    const meleeDmg = isKnife ? wdef.damage : 25;
    for (const n of this.npcs) {
      if (distance2D(n.state.x, n.state.z, this.playerX, this.playerZ) < (isKnife ? 2.7 : 2.4) &&
          Math.abs(groundHeightAt(n.state.x, n.state.z) - this.playerY) < 2.6) {
        this.damageNpc(n, meleeDmg, this.playerX, this.playerZ, { byPlayer: true });
        this.showToast(`Acertou ${n.state.name}!`);
      }
    }
    this.emitHud();
  }

  private showToast(msg: string): void {
    this.toastMessage = msg;
    this.toastTimer = 3.6;
  }

  private findNearestVehicle(maxDist: number): VehicleRenderNode | null {
    let best: VehicleRenderNode | null = null;
    let bestD = maxDist;
    for (const v of this.vehicles) {
      const d = distance2D(this.playerX, this.playerZ, v.state.x, v.state.z);
      if (d <= bestD && Math.abs(v.state.y - this.playerY) < 4) {
        bestD = d;
        best = v;
      }
    }
    return best;
  }

  private findNearestNpc(maxDist: number): NpcRenderNode | null {
    let best: NpcRenderNode | null = null;
    let bestD = maxDist;
    for (const n of this.npcs) {
      const d = distance2D(this.playerX, this.playerZ, n.state.x, n.state.z);
      if (d <= bestD) {
        bestD = d;
        best = n;
      }
    }
    return best;
  }

  private checkMissionProgress(robbedLocId?: string, didRob = false, interacted = false): boolean {
    if (!this.activeMission) return false;
    const step = this.activeMission.steps[this.activeMissionStepIndex];
    if (!step) return false;

    const evalX = this.playerX;
    const evalZ = this.playerZ;

    let complete = false;
    const d = distance2D(evalX, evalZ, step.targetX, step.targetZ);

    if (step.kind === 'goto' || step.kind === 'deliver') {
      if (d <= step.radius) complete = true;
    } else if (step.kind === 'interagir') {
      // Só completa apertando E/botão perto do alvo (não é só passar)
      if (interacted && d <= step.radius) complete = true;
    } else if (step.kind === 'escolha') {
      complete = false; // decisão é pelos botões do HUD (chooseStory)
    } else if (step.kind === 'vehicle') {
      if (this.currentVehicle && this.currentVehicle.state.kind === step.requiredVehicleKind) {
        complete = true;
      }
    } else if (step.kind === 'rob') {
      if (didRob && robbedLocId === step.requiredLocationId) {
        complete = true;
      }
    } else if (step.kind === 'fly') {
      if (
        this.currentVehicle &&
        (this.currentVehicle.state.kind === 'helicoptero' || this.currentVehicle.state.kind === 'aviao') &&
        d <= step.radius &&
        this.playerY >= (step.targetY ?? 10)
      ) {
        complete = true;
      }
    }

    if (complete) {
      if (this.activeMissionStepIndex + 1 < this.activeMission.steps.length) {
        this.activeMissionStepIndex += 1;
        const nextStep = this.activeMission.steps[this.activeMissionStepIndex];
        this.gpsTarget = { name: this.activeMission.title, x: nextStep.targetX, z: nextStep.targetZ };
        this.gpsBeacon.visible = true;
        this.gpsBeacon.position.set(nextStep.targetX, groundHeightAt(nextStep.targetX, nextStep.targetZ), nextStep.targetZ);
        audioEngine.playCash();
        this.showToast(`Etapa concluída! Próxima: ${nextStep.label}`);
        this.saveStoryProgress();
      } else {
        const respectGain = this.activeMission.rewardRespect ?? 1;
        this.profile.respect = (this.profile.respect ?? 0) + respectGain;
        const completedTitle = this.activeMission.title;
        const reward = this.activeMission.rewardCash;
        this.profile.cash += reward;
        this.profile.totalEarned = (this.profile.totalEarned ?? 0) + reward;
        if (!this.profile.completedMissions.includes(this.activeMission.id)) {
          this.profile.completedMissions.push(this.activeMission.id);
        }
        this.saveProfile();
        audioEngine.playMissionComplete();
        this.showToast(`Missão Completa: ${completedTitle}! +R$ ${reward} · ⭐+${respectGain} respeito`);

        // Encadeamento: história continua na próxima; depois, as antigas
        const chained = this.activeMission.nextMissionId
          ? MISSOES_HISTORIA.find((m) => m.id === this.activeMission!.nextMissionId &&
              !this.profile.completedMissions.includes(m.id))
          : undefined;
        const nextMission = chained ??
          proximaMissaoHistoria(this.profile.completedMissions) ??
          MISSIONS.find((m) => !this.profile.completedMissions.includes(m.id)) ??
          generateDynamicMission(++this.dynamicMissionSeed, WORLD_LOCATIONS);
        this.activeMission = JSON.parse(JSON.stringify(nextMission)) as MissionDef;
        this.activeMissionStepIndex = 0;
        this.saveStoryProgress(null);
        const s0 = nextMission.steps[0];
        if (s0) {
          this.gpsTarget = { name: nextMission.title, x: s0.targetX, z: s0.targetZ };
          this.gpsBeacon.visible = true;
          this.gpsBeacon.position.set(s0.targetX, groundHeightAt(s0.targetX, s0.targetZ), s0.targetZ);
        }
        this.startCutscene(
          `Missão Concluída: ${completedTitle}`,
          nextMission.giver,
          `Mandou bem demais! Pagamento de R$ ${reward} liberado. Próximo serviço: ${nextMission.title}.`,
          evalX,
          evalZ,
          4.5
        );
      }
      this.emitHud();
      return true;
    }
    return false;
  }

  // ===================== TRABALHOS DO BRASIL =====================

  public startJob(jobId: JobId): void {
    const def = getJobDef(jobId);
    if (this.activeJob?.def.id === jobId) {
      this.showToast(`Você já está trabalhando de ${def.name}`);
      return;
    }
    this.cleanupJobEntities();
    this.activeJob = {
      def,
      stage: 'inicio',
      stageLabel: '',
      targetName: '',
      targetX: this.playerX,
      targetZ: this.playerZ,
      seed: 0,
      transport: false,
      patientAboard: false,
      pushingMaca: false,
      progress: null,
      progressLabel: null,
      actionLabel: null,
      nextCallTimer: 0,
    };
    this.rebuildPlayerRig(); // veste o uniforme (customização salva fica intacta)
    const base = WORLD_LOCATIONS.find((l) => l.id === def.baseLocationId);
    this.showToast(
      `${def.icon} Trabalho iniciado: ${def.name}${base ? ` · Base: ${base.shortName}` : ''}`
    );
    audioEngine.playCash();
    this.nextJobCall();
    this.emitHud();
  }

  public quitJob(): void {
    if (!this.activeJob) return;
    const name = this.activeJob.def.name;
    this.cleanupJobEntities();
    this.activeJob = null;
    this.jobBeacon.visible = false;
    this.rebuildPlayerRig(); // volta à roupa customizada salva
    this.showToast(`Você saiu do trabalho de ${name}. Até logo!`);
    this.emitHud();
  }

  public triggerJobAction(): void {
    if (this.sprayingWater) {
      this.sprayingWater = false;
      this.showToast('Mangueira fechada');
      this.emitHud();
      return;
    }
    if (this.currentJobAction && !this.jobActionRun) {
      const run = this.currentJobAction;
      this.currentJobAction = null;
      run();
      this.emitHud();
    }
  }

  private cleanupJobEntities(): void {
    this.jobActionRun = null;
    this.currentJobAction = null;
    this.sprayingWater = false;
    for (const ref of ['patientNode', 'passengerNode', 'helperNode', 'suspectNode', 'customerNode'] as const) {
      const node = this[ref];
      if (node) {
        this.scene.remove(node.rig.group);
        this.npcs = this.npcs.filter((n) => n !== node);
        this[ref] = null;
      }
    }
    if (this.fire) {
      this.scene.remove(this.fire.group);
      this.fire = null;
    }
    if (this.macaGroup) {
      this.macaGroup.visible = false;
    }
    if (this.waterPoints) this.waterPoints.visible = false;
    if (this.helperWaterPoints) this.helperWaterPoints.visible = false;
    if (this.activeJob) {
      this.activeJob.pushingMaca = false;
      this.activeJob.patientAboard = false;
      this.activeJob.progress = null;
      this.activeJob.progressLabel = null;
      this.activeJob.actionLabel = null;
    }
  }

  private spawnJobNpc(
    tag: string,
    name: string,
    role: NPCEntityState['role'],
    x: number,
    z: number,
    shirt: string
  ): NpcRenderNode {
    const state: NPCEntityState = {
      id: `job_${tag}_${this.jobCallCount}_${Math.floor(Math.random() * 9999)}`,
      name,
      role,
      behavior: 'conversando',
      actionState: 'idle',
      x,
      z,
      yaw: Math.random() * Math.PI * 2,
      vx: 0,
      vz: 0,
      targetX: x,
      targetZ: z,
      shirtColor: shirt,
      pantsColor: '#334155',
      skinTone: ['#d9a077', '#b87a52', '#8d5534', '#f1c29b'][this.jobCallCount % 4],
      hp: 60,
      fleeing: false,
      hostile: false,
      walkPhase: 0,
      inVehicleId: null,
      exitAnimTimer: 0,
      voiceLines: NPC_VOICE_BANK[role],
    };
    const rig = createNpcMesh(state);
    rig.group.position.set(x, groundHeightAt(x, z), z);
    this.scene.add(rig.group);
    const node: NpcRenderNode = { state, rig, wanderTimer: 0, jobTag: tag, jobTimer: 0 };
    this.npcs.push(node);
    this.attachActorLod();
    return node;
  }

  private setJobTarget(x: number, z: number, name: string, stageLabel: string): void {
    if (!this.activeJob) return;
    this.activeJob.targetX = x;
    this.activeJob.targetZ = z;
    this.activeJob.targetName = name;
    this.activeJob.stageLabel = stageLabel;
  }

  private startJobAction(
    action: CharacterActionState,
    label: string,
    seconds: number,
    onComplete: () => void
  ): void {
    this.jobActionRun = { timer: 0, duration: seconds, action, label, onComplete };
    if (this.activeJob) {
      this.activeJob.progress = 0;
      this.activeJob.progressLabel = label;
      this.activeJob.actionLabel = null;
    }
    this.emitHud();
  }

  private completeJobCall(extraLabel: string): void {
    const job = this.activeJob;
    if (!job) return;
    const progBefore = this.profile.jobs?.[job.def.id];
    const level = progBefore?.level ?? 1;
    const pay = jobPayForLevel(job.def.payBase, level);
    const applied = applyJobCompletion(this.profile.jobs, job.def.id, job.def.xpPerCall);
    this.profile.jobs = applied.jobs;
    this.profile.cash += pay;
    this.profile.totalEarned = (this.profile.totalEarned ?? 0) + pay;
    this.saveProfile();
    audioEngine.playMissionComplete();
    this.showToast(
      `${extraLabel} +R$ ${pay} · +${job.def.xpPerCall} XP de ${job.def.name}` +
        (applied.leveledUp ? ` · SUBIU PRO NÍVEL ${applied.entry.level}!` : '')
    );
    job.stage = 'aguardando';
    job.progress = null;
    job.progressLabel = null;
    job.actionLabel = null;
    job.pushingMaca = false;
    job.nextCallTimer = 3;
    const base = WORLD_LOCATIONS.find((l) => l.id === job.def.baseLocationId);
    this.setJobTarget(
      base?.interactX ?? this.playerX,
      base?.interactZ ?? this.playerZ,
      base?.name ?? '',
      'Chamado concluído! Aguardando o próximo...'
    );
    this.emitHud();
  }

  private nextJobCall(): void {
    const job = this.activeJob;
    if (!job) return;
    this.cleanupJobEntities();
    this.jobCallCount += 1;
    const seed = this.jobCallCount * 7 + job.def.id.length * 13;
    job.seed = seed;
    job.transport = false;
    job.patientAboard = false;
    job.nextCallTimer = 0;

    switch (job.def.kind) {
      case 'resgate': {
        const spot = pickJobSpot(seed, 'hospital');
        job.transport = seed % 2 === 0;
        this.patientNode = this.spawnJobNpc(
          'patient',
          ['Seu Raimundo', 'Dona Lourdes', 'Carlos', 'Ana Beatriz'][seed % 4],
          'paciente',
          spot.x + 1.2,
          spot.z + 0.6,
          '#f59e0b'
        );
        this.patientNode.state.yaw = Math.random() * Math.PI * 2;
        job.stage = 'ir_paciente';
        this.setJobTarget(
          this.patientNode.state.x,
          this.patientNode.state.z,
          spot.name,
          job.transport
            ? `🚑 Chamado 192: paciente caído em ${spot.name} (vai precisar de ambulância)`
            : `🚑 Chamado 192: paciente caído em ${spot.name}`
        );
        this.voiceSubtitle = {
          speaker: 'Central SAMU 192',
          text: `Paciente caído em ${spot.name}. Vai lá salvar, doutor!`,
        };
        this.voiceTimer = 4.5;
        break;
      }
      case 'incendio': {
        const spot = pickFireSpot(seed);
        this.startFire(spot.x, spot.z, spot.name, spot.locationId);
        // Bombeiro ajudante já no local, apagando junto
        const hx = (this.fire?.x ?? spot.x) + 7;
        const hz = (this.fire?.z ?? spot.z) + 3;
        this.helperNode = this.spawnJobNpc('helper', 'Bombeiro Carlos', 'bombeiro', hx, hz, '#b91c1c');
        job.stage =
          this.currentVehicle?.state.kind === 'bombeiro' ? 'ir_incendio' : 'pegar_caminhao';
        this.setJobTarget(
          this.fire?.x ?? spot.x,
          this.fire?.z ?? spot.z,
          spot.name,
          `🔥 Incêndio em ${spot.name}! ${
            job.stage === 'pegar_caminhao'
              ? 'Pegue o caminhão no Quartel 193 e vá apagar.'
              : 'Vá apagar o fogo!'
          }`
        );
        this.voiceSubtitle = {
          speaker: 'Central Bombeiros 193',
          text: `Incêndio confirmado em ${spot.name}! Equipe a caminho.`,
        };
        this.voiceTimer = 4.5;
        audioEngine.playAlarm();
        break;
      }
      case 'patrulha': {
        job.stage =
          this.currentVehicle?.state.kind === 'policia' ? 'patrulha' : 'pegar_viatura';
        const spot = pickJobSpot(seed, 'delegacia');
        this.setJobTarget(spot.x, spot.z, spot.name, `🚓 Patrulhe até ${spot.name}`);
        break;
      }
      case 'veiculo_passageiro':
      case 'veiculo_entrega': {
        job.stage =
          this.currentVehicle?.state.kind === job.def.vehicleKind
            ? 'ir_embarque'
            : 'pegar_veiculo';
        this.setupVehiclePickup(seed);
        break;
      }
      case 'ape': {
        this.setupFootCall(seed);
        break;
      }
    }
    this.emitHud();
  }

  private setupVehiclePickup(seed: number): void {
    const job = this.activeJob;
    if (!job) return;
    if (job.def.kind === 'veiculo_entrega') {
      const base = WORLD_LOCATIONS.find((l) => l.id === 'mercadinho')!;
      this.setJobTarget(
        base.interactX,
        base.interactZ,
        base.name,
        '🛵 Pegue o pedido no Mercadinho do Zé'
      );
      return;
    }
    const spot = pickJobSpot(seed, job.def.baseLocationId);
    this.passengerNode = this.spawnJobNpc(
      'passenger',
      ['Maria Clara', 'João Pedro', 'Fernanda', 'Roberto'][seed % 4],
      'cidadao',
      spot.x + 1,
      spot.z + 0.5,
      '#db2777'
    );
    this.setJobTarget(
      this.passengerNode.state.x,
      this.passengerNode.state.z,
      spot.name,
      `Passageiro esperando em ${spot.name}`
    );
  }

  private setupFootCall(seed: number): void {
    const job = this.activeJob;
    if (!job) return;
    const base = WORLD_LOCATIONS.find((l) => l.id === job.def.baseLocationId);
    let spot = base
      ? { name: base.name, x: base.interactX, z: base.interactZ, locationId: base.id }
      : pickJobSpot(seed);
    // Trabalhos que rodam a cidade a cada chamado
    if (['gari', 'ambulante', 'pedreiro', 'eletricista', 'encanador'].includes(job.def.id)) {
      spot = pickJobSpot(seed);
    }
    if (job.def.id === 'carteiro') {
      const correios = WORLD_LOCATIONS.find((l) => l.id === 'correios')!;
      job.stage = 'pegar_encomendas';
      this.setJobTarget(
        correios.interactX,
        correios.interactZ,
        correios.name,
        '📬 Pegue as encomendas nos Correios'
      );
      return;
    }
    job.stage = 'ir_local';
    if (job.def.id !== 'gari' && job.def.id !== 'pedreiro') {
      this.customerNode = this.spawnJobNpc(
        'customer',
        ['Cliente', 'Aluno', 'Morador', 'Freguês'][seed % 4],
        'cidadao',
        spot.x + 1.4,
        spot.z + 0.8,
        '#0891b2'
      );
    }
    this.setJobTarget(spot.x, spot.z, spot.name, `${job.def.icon} ${job.def.actionLabel} em ${spot.name}`);
  }

  private ensureMaca(): THREE.Group {
    if (this.macaGroup) return this.macaGroup;
    const g = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({ color: '#94a3b8', metalness: 0.7, roughness: 0.35 });
    const bed = new THREE.Mesh(
      new THREE.BoxGeometry(0.85, 0.16, 2.1),
      new THREE.MeshStandardMaterial({ color: '#a8744c', roughness: 0.6 })
    );
    bed.position.y = 0.72;
    const mattress = new THREE.Mesh(
      new THREE.BoxGeometry(0.78, 0.12, 2.0),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.85 })
    );
    mattress.position.y = 0.85;
    g.add(bed, mattress);
    [[-0.32, 0.8], [0.32, 0.8], [-0.32, -0.8], [0.32, -0.8]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.62, 6), frameMat);
      leg.position.set(lx, 0.36, lz);
      const wheel = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 8), frameMat);
      wheel.position.set(lx, 0.09, lz);
      g.add(leg, wheel);
    });
    g.visible = false;
    this.scene.add(g);
    this.macaGroup = g;
    return g;
  }

  private ensureWaterPoints(helper: boolean): THREE.Points {
    const existing = helper ? this.helperWaterPoints : this.waterPoints;
    if (existing) return existing;
    const count = helper ? 80 : 140;
    const positions = new Float32Array(count * 3);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const points = new THREE.Points(
      geo,
      new THREE.PointsMaterial({
        color: '#7dd3fc',
        size: 0.26,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
      })
    );
    points.visible = false;
    points.frustumCulled = false;
    this.scene.add(points);
    if (helper) this.helperWaterPoints = points;
    else this.waterPoints = points;
    return points;
  }

  private updateWaterJet(
    points: THREE.Points,
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number
  ): void {
    const attr = points.geometry.getAttribute('position') as THREE.BufferAttribute;
    const count = attr.count;
    for (let i = 0; i < count; i++) {
      const t = (this.elapsedSim * 1.9 + i / count) % 1;
      const spread = Math.sin(i * 12.9898) * 0.55 * t;
      const spreadZ = Math.cos(i * 78.233) * 0.55 * t;
      attr.setXYZ(
        i,
        fromX + (toX - fromX) * t + spread,
        fromY + (toY - fromY) * t + Math.sin(t * Math.PI) * 1.1,
        fromZ + (toZ - fromZ) * t + spreadZ
      );
    }
    attr.needsUpdate = true;
  }

  private startFire(x: number, z: number, name: string, locationId?: string): void {
    if (this.fire) {
      this.scene.remove(this.fire.group);
      this.fire = null;
    }
    // Fogo na frente do prédio/casa, encostado na fachada
    let fx = x;
    let fz = z;
    const loc = locationId ? WORLD_LOCATIONS.find((l) => l.id === locationId) : undefined;
    if (loc) {
      fx = x + (loc.x - x) * 0.3;
      fz = z + (loc.z - z) * 0.3;
      // Garante o fogo FORA do prédio (na fachada), visível pra apagar
      const halfW = loc.width / 2 + 1.1;
      const halfD = loc.depth / 2 + 1.1;
      if (Math.abs(fx - loc.x) < halfW && Math.abs(fz - loc.z) < halfD) {
        const pushX = halfW - Math.abs(fx - loc.x);
        const pushZ = halfD - Math.abs(fz - loc.z);
        if (pushX < pushZ) fx += fx >= loc.x ? pushX : -pushX;
        else fz += fz >= loc.z ? pushZ : -pushZ;
      }
    }
    const group = new THREE.Group();
    group.position.set(fx, groundHeightAt(fx, fz), fz);
    const flames: THREE.Mesh[] = [];
    const flameColors = ['#ef4444', '#f97316', '#facc15', '#f97316', '#dc2626'];
    for (let i = 0; i < 5; i++) {
      const h = 2.6 + (i % 3) * 0.9;
      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.85 - i * 0.09, h, 8),
        new THREE.MeshBasicMaterial({
          color: flameColors[i],
          transparent: true,
          opacity: 0.82,
          depthWrite: false,
        })
      );
      flame.position.set(Math.sin(i * 2.4) * 1.15, h / 2, Math.cos(i * 2.4) * 1.15);
      flames.push(flame);
      group.add(flame);
    }
    // Fumaça (partículas reutilizadas, leve pro celular)
    const smokeCount = 46;
    const smokeData = new Float32Array(smokeCount * 3);
    const smokePos = new Float32Array(smokeCount * 3);
    for (let i = 0; i < smokeCount; i++) {
      smokeData[i * 3] = Math.sin(i * 7.3) * 1.2;
      smokeData[i * 3 + 1] = (i / smokeCount) * 7;
      smokeData[i * 3 + 2] = Math.cos(i * 5.1) * 1.2;
    }
    const smokeGeo = new THREE.BufferGeometry();
    smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
    const smoke = new THREE.Points(
      smokeGeo,
      new THREE.PointsMaterial({
        color: '#57534e',
        size: 0.85,
        transparent: true,
        opacity: 0.5,
        depthWrite: false,
      })
    );
    smoke.frustumCulled = false;
    group.add(smoke);
    const light = new THREE.PointLight('#f97316', 60, 26, 1.6);
    light.position.y = 2.4;
    group.add(light);
    // Mancha queimada no chão
    const charred = new THREE.Mesh(
      new THREE.CircleGeometry(3.4, 18),
      new THREE.MeshBasicMaterial({ color: '#1c1917', transparent: true, opacity: 0.55, depthWrite: false })
    );
    charred.rotation.x = -Math.PI / 2;
    charred.position.y = 0.05;
    group.add(charred);
    this.scene.add(group);
    this.fire = {
      group,
      flames,
      smoke,
      smokeData,
      light,
      x: fx,
      z: fz,
      name,
      hp: 100,
      out: false,
      smokeTimer: 0,
    };
  }

  private updateFire(dt: number): void {
    const fire = this.fire;
    if (!fire) return;
    const t = this.elapsedSim;
    const scale = fire.out ? 0 : Math.max(0.18, fire.hp / 100);
    fire.flames.forEach((flame, i) => {
      flame.visible = !fire.out;
      const flicker = 1 + Math.sin(t * 11 + i * 1.7) * 0.22;
      flame.scale.set(scale * flicker, scale * (1 + Math.sin(t * 13 + i) * 0.3), scale * flicker);
      flame.rotation.y = t * (1.4 + i * 0.3);
    });
    fire.light.intensity = fire.out ? 0 : 45 + Math.sin(t * 12) * 18;
    // Fumaça subindo (continua um pouco depois de apagar)
    const attr = fire.smoke.geometry.getAttribute('position') as THREE.BufferAttribute;
    const smokeStrength = fire.out ? Math.max(0, fire.smokeTimer / 8) : 1;
    (fire.smoke.material as THREE.PointsMaterial).opacity = 0.5 * smokeStrength;
    fire.smoke.visible = smokeStrength > 0.02;
    for (let i = 0; i < attr.count; i++) {
      const rise = (fire.smokeData[i * 3 + 1] + t * 1.15) % 7.5;
      attr.setXYZ(
        i,
        fire.smokeData[i * 3] + rise * 0.22,
        2.2 + rise,
        fire.smokeData[i * 3 + 2]
      );
    }
    attr.needsUpdate = true;
    if (fire.out && fire.smokeTimer > 0) {
      fire.smokeTimer -= dt;
      if (fire.smokeTimer <= 0 && this.activeJob?.stage !== 'aguardando') {
        this.scene.remove(fire.group);
        this.fire = null;
      }
    }
    // Fogo machuca quem encosta
    if (
      !fire.out &&
      !this.currentVehicle &&
      !this.interiorLocation &&
      distance2D(this.playerX, this.playerZ, fire.x, fire.z) < 3.6
    ) {
      this.hurtPlayer(dt * 9, 'Você morreu queimado', fire.x, fire.z, { ignoreArmor: true, silent: true });
      if (t - this.fireHurtToastAt > 3) {
        this.fireHurtToastAt = t;
        this.showToast('🔥 Cuidado! O fogo tá te queimando — afasta e usa a mangueira!');
      }
    }
  }

  private poseJobNpc(node: NpcRenderNode, action: CharacterActionState, timer: number): void {
    const pose = computeCharacterPose(action, node.state.walkPhase, timer, false);
    this.applyPose(node.rig, pose, action);
    node.rig.group.rotation.y = node.state.yaw;
  }

  private updateJobs(dt: number): void {
    // Animação de ação de trabalho + progresso
    if (this.jobActionRun) {
      this.jobActionRun.timer += dt;
      if (this.activeJob) {
        this.activeJob.progress = Math.min(
          1,
          this.jobActionRun.timer / this.jobActionRun.duration
        );
        this.activeJob.progressLabel = this.jobActionRun.label;
      }
      if (this.jobActionRun.timer >= this.jobActionRun.duration) {
        const done = this.jobActionRun.onComplete;
        this.jobActionRun = null;
        if (this.activeJob) {
          this.activeJob.progress = null;
          this.activeJob.progressLabel = null;
        }
        done();
      }
    }

    const job = this.activeJob;
    // Beacon do trabalho
    this.jobBeacon.visible = Boolean(job && !this.interiorLocation);
    if (job && this.jobBeacon.visible) {
      this.jobBeacon.position.set(
        job.targetX,
        groundHeightAt(job.targetX, job.targetZ),
        job.targetZ
      );
      this.jobBeacon.rotation.y += dt * 1.8;
    }
    if (!job) return;

    if (job.nextCallTimer > 0) {
      job.nextCallTimer -= dt;
      job.actionLabel = null;
      this.currentJobAction = null;
      // Paciente/passageiro agradece enquanto espera o próximo chamado
      if (this.helperWaterPoints) this.helperWaterPoints.visible = false;
      if (this.helperNode) this.poseJobNpc(this.helperNode, 'idle', this.elapsedSim);
      if (this.patientNode && this.patientNode.jobTag === 'getting_up') {
        const p = this.patientNode;
        p.jobTimer = (p.jobTimer ?? 0) + dt;
        const t = Math.min(1, (p.jobTimer ?? 0) / 1.3);
        p.rig.group.rotation.x = -Math.PI / 2 * (1 - t);
        p.rig.group.position.set(
          p.state.x,
          groundHeightAt(p.state.x, p.state.z) + 0.28 * (1 - t),
          p.state.z + 0.85 * (1 - t)
        );
        this.poseJobNpc(p, 'levantando', t);
        p.rig.group.rotation.x = -Math.PI / 2 * (1 - t);
        if (t >= 1) {
          p.jobTag = 'patient';
          p.rig.group.rotation.x = 0;
          p.rig.group.position.set(p.state.x, groundHeightAt(p.state.x, p.state.z), p.state.z);
        }
      } else if (this.patientNode && this.patientNode.jobTag === 'patient') {
        this.patientNode.rig.group.rotation.x = 0;
        this.poseJobNpc(this.patientNode, 'ensinar', this.elapsedSim);
      }
      if (job.nextCallTimer <= 0) this.nextJobCall();
      return;
    }

    job.actionLabel = null;
    this.currentJobAction = null;
    const onFoot = !this.currentVehicle && !this.interiorLocation;
    const distToTarget = distance2D(this.playerX, this.playerZ, job.targetX, job.targetZ);
    const faceTarget = (x: number, z: number) => {
      this.playerYaw = Math.atan2(x - this.playerX, z - this.playerZ);
    };

    // NPCs do chamado: poses vivas
    if (this.patientNode) {
      const p = this.patientNode;
      if (job.stage === 'ir_paciente' || job.stage === 'salvando') {
        // Caído no chão, respirando
        p.rig.group.rotation.x = -Math.PI / 2;
        p.rig.group.position.set(p.state.x, groundHeightAt(p.state.x, p.state.z) + 0.28, p.state.z + 0.85);
        this.poseJobNpc(p, 'caido', this.elapsedSim);
        p.rig.group.rotation.x = -Math.PI / 2;
      } else if (p.jobTag === 'getting_up') {
        p.jobTimer = (p.jobTimer ?? 0) + dt;
        const t = Math.min(1, (p.jobTimer ?? 0) / 1.3);
        p.rig.group.rotation.x = -Math.PI / 2 * (1 - t);
        p.rig.group.position.set(
          p.state.x,
          groundHeightAt(p.state.x, p.state.z) + 0.28 * (1 - t),
          p.state.z + 0.85 * (1 - t)
        );
        this.poseJobNpc(p, 'levantando', t);
        p.rig.group.rotation.x = -Math.PI / 2 * (1 - t);
        if (t >= 1) {
          p.jobTag = 'patient';
          p.rig.group.rotation.x = 0;
          p.rig.group.position.set(p.state.x, groundHeightAt(p.state.x, p.state.z), p.state.z);
        }
      } else if (job.pushingMaca && this.macaGroup) {
        // Deitado na maca, na frente do jogador
        const fx = Math.sin(this.playerYaw);
        const fz = Math.cos(this.playerYaw);
        const mx = this.playerX + fx * 1.55;
        const mz = this.playerZ + fz * 1.55;
        this.macaGroup.position.set(mx, groundHeightAt(mx, mz), mz);
        this.macaGroup.rotation.y = this.playerYaw;
        p.state.x = mx;
        p.state.z = mz;
        p.rig.group.rotation.x = -Math.PI / 2;
        p.rig.group.rotation.y = this.playerYaw;
        p.rig.group.position.set(mx, groundHeightAt(mx, mz) + 1.05, mz);
        this.poseJobNpc(p, 'caido', this.elapsedSim);
        p.rig.group.rotation.x = -Math.PI / 2;
        p.rig.group.rotation.y = this.playerYaw;
      } else if (!job.patientAboard) {
        p.rig.group.rotation.x = 0;
        p.rig.group.position.set(p.state.x, groundHeightAt(p.state.x, p.state.z), p.state.z);
        this.poseJobNpc(p, 'idle', this.elapsedSim);
      }
    }
    if (this.passengerNode && this.passengerNode.rig.group.visible) {
      this.passengerNode.state.yaw = Math.atan2(
        this.playerX - this.passengerNode.state.x,
        this.playerZ - this.passengerNode.state.z
      );
      this.poseJobNpc(this.passengerNode, 'ensinar', this.elapsedSim); // acenando
    }
    if (this.customerNode) {
      this.customerNode.state.yaw = Math.atan2(
        this.playerX - this.customerNode.state.x,
        this.playerZ - this.customerNode.state.z
      );
      this.poseJobNpc(this.customerNode, this.jobActionRun ? 'trabalhar' : 'idle', this.elapsedSim);
    }
    if (this.suspectNode) {
      this.poseJobNpc(
        this.suspectNode,
        job.stage === 'abordando' ? 'abordar' : 'idle',
        this.elapsedSim
      );
    }
    if (this.helperNode && this.fire && !this.fire.out) {
      const h = this.helperNode;
      h.state.yaw = Math.atan2(this.fire.x - h.state.x, this.fire.z - h.state.z);
      h.rig.group.position.set(h.state.x, groundHeightAt(h.state.x, h.state.z), h.state.z);
      this.poseJobNpc(h, 'apagar_fogo', this.elapsedSim);
      const hw = this.ensureWaterPoints(true);
      hw.visible = true;
      this.updateWaterJet(
        hw,
        h.state.x + Math.sin(h.state.yaw) * 0.6,
        1.25,
        h.state.z + Math.cos(h.state.yaw) * 0.6,
        this.fire.x,
        1.6,
        this.fire.z
      );
      // Ajudante também baixa o incêndio devagar (mas não apaga sozinho)
      if (this.fire.hp > 8) this.fire.hp = Math.max(8, this.fire.hp - dt * 1.1);
    } else if (this.helperWaterPoints) {
      this.helperWaterPoints.visible = false;
    }

    switch (job.def.kind) {
      case 'resgate': {
        const patient = this.patientNode;
        if (!patient) break;
        if (job.stage === 'ir_paciente') {
          this.setJobTarget(patient.state.x, patient.state.z, job.targetName, job.stageLabel);
          if (onFoot && distance2D(this.playerX, this.playerZ, patient.state.x, patient.state.z) < 3.4) {
            job.actionLabel = 'Salvar pessoa';
            this.currentJobAction = () => {
              faceTarget(patient.state.x, patient.state.z);
              job.stage = 'salvando';
              this.startJobAction('salvar_pessoa', 'Salvando a pessoa... compressões!', job.def.actionSeconds, () => {
                patient.jobTag = 'getting_up';
                patient.jobTimer = 0;
                this.voiceSubtitle = {
                  speaker: patient.state.name,
                  text: 'Obrigado por me salvar, doutor! 🙏',
                };
                this.voiceTimer = 4;
                audioEngine.speakNpcLine('Obrigado por me salvar!', 'paciente');
                if (job.transport) {
                  job.stage = 'buscar_ambulancia';
                  const amb = this.vehicles.find((v) => v.state.kind === 'ambulancia');
                  this.setJobTarget(
                    amb?.state.x ?? -66,
                    amb?.state.z ?? 18,
                    'Ambulância SAMU',
                    '🚑 Paciente estabilizado! Busque a ambulância e aproxime dela'
                  );
                } else {
                  this.completeJobCall('Paciente salvo!');
                }
              });
            };
          }
        } else if (job.stage === 'buscar_ambulancia') {
          const amb = this.vehicles.find((v) => v.state.kind === 'ambulancia');
          if (amb) this.setJobTarget(amb.state.x, amb.state.z, 'Ambulância SAMU', job.stageLabel);
          if (this.currentVehicle?.state.kind === 'ambulancia') {
            job.stage = 'voltar_paciente';
            this.setJobTarget(
              patient.state.x,
              patient.state.z,
              job.targetName,
              '🚑 Volte de ambulância até o paciente e desça perto dele'
            );
          }
        } else if (job.stage === 'voltar_paciente') {
          const amb = this.vehicles.find((v) => v.state.kind === 'ambulancia');
          const ambNear =
            amb && distance2D(amb.state.x, amb.state.z, patient.state.x, patient.state.z) < 16;
          this.setJobTarget(patient.state.x, patient.state.z, job.targetName, job.stageLabel);
          if (
            onFoot &&
            ambNear &&
            distance2D(this.playerX, this.playerZ, patient.state.x, patient.state.z) < 3.6
          ) {
            job.actionLabel = 'Colocar na maca';
            this.currentJobAction = () => {
              faceTarget(patient.state.x, patient.state.z);
              this.startJobAction('carregar_maca', 'Colocando o paciente na maca...', 2, () => {
                job.pushingMaca = true;
                this.ensureMaca().visible = true;
                job.stage = 'empurrar_maca';
                const a = this.vehicles.find((v) => v.state.kind === 'ambulancia');
                this.setJobTarget(
                  a?.state.x ?? patient.state.x,
                  a?.state.z ?? patient.state.z,
                  'Ambulância SAMU',
                  'Empurre a maca até a ambulância (ande até ela)'
                );
              });
            };
          } else if (onFoot && !ambNear) {
            job.stageLabel = 'Aproxime a ambulância do paciente primeiro!';
          }
        } else if (job.stage === 'empurrar_maca') {
          const amb = this.vehicles.find((v) => v.state.kind === 'ambulancia');
          if (amb) {
            this.setJobTarget(amb.state.x, amb.state.z, 'Ambulância SAMU', job.stageLabel);
            if (onFoot && distance2D(this.playerX, this.playerZ, amb.state.x, amb.state.z) < 5.2) {
              job.actionLabel = 'Embarcar paciente';
              this.currentJobAction = () => {
                this.startJobAction('carregar_maca', 'Embarcando o paciente...', 1.6, () => {
                  job.pushingMaca = false;
                  job.patientAboard = true;
                  patient.rig.group.visible = false;
                  if (this.macaGroup) this.macaGroup.visible = false;
                  job.stage = 'levar_hospital';
                  const hosp = WORLD_LOCATIONS.find((l) => l.id === 'hospital')!;
                  this.setJobTarget(
                    hosp.interactX,
                    hosp.interactZ,
                    hosp.name,
                    '🚑 Leve o paciente de ambulância ao Hospital SAMU'
                  );
                });
              };
            }
          }
        } else if (job.stage === 'levar_hospital') {
          if (
            this.currentVehicle?.state.kind === 'ambulancia' &&
            distToTarget < 11
          ) {
            patient.rig.group.visible = true;
            patient.state.x = -69;
            patient.state.z = 21;
            patient.rig.group.rotation.x = 0;
            patient.rig.group.position.set(-69, 0, 21);
            this.voiceSubtitle = {
              speaker: patient.state.name,
              text: 'Chegamos ao hospital. Obrigado, doutor!',
            };
            this.voiceTimer = 4;
            this.completeJobCall('Paciente entregue no hospital!');
          }
        }
        break;
      }

      case 'incendio': {
        const fire = this.fire;
        if (!fire) break;
        if (job.stage === 'pegar_caminhao') {
          const truck = this.vehicles.find((v) => v.state.kind === 'bombeiro');
          if (truck) {
            this.setJobTarget(
              truck.state.x,
              truck.state.z,
              'Caminhão de Bombeiros 193',
              `🔥 Incêndio em ${fire.name}! Pegue o caminhão no Quartel 193`
            );
          }
          if (this.currentVehicle?.state.kind === 'bombeiro') {
            job.stage = 'ir_incendio';
            this.setJobTarget(fire.x, fire.z, fire.name, `🔥 Vá apagar o incêndio em ${fire.name}!`);
            if (this.currentVehicle) this.currentVehicle.state.sirenActive = true;
          }
        } else if (job.stage === 'ir_incendio') {
          this.setJobTarget(fire.x, fire.z, fire.name, job.stageLabel);
          const distFire = distance2D(this.playerX, this.playerZ, fire.x, fire.z);
          if (this.currentVehicle && distFire < 18) {
            job.stageLabel = 'Desça do caminhão [F] e apague o fogo com a mangueira!';
          } else if (onFoot && distFire < 15.5) {
            job.stageLabel = `🔥 Apague o incêndio em ${fire.name} com a mangueira!`;
            job.actionLabel = this.sprayingWater ? 'Fechar mangueira' : 'Apagar o fogo';
            this.currentJobAction = () => {
              faceTarget(fire.x, fire.z);
              this.sprayingWater = true;
              this.showToast('💦 Mangueira aberta! Mirando no fogo...');
            };
          }
          if (this.sprayingWater) {
            if (!onFoot || distFire > 17) {
              this.sprayingWater = false;
            } else {
              faceTarget(fire.x, fire.z);
              fire.hp -= dt * (100 / job.def.actionSeconds);
              job.progress = Math.max(0, Math.min(1, 1 - fire.hp / 100));
              job.progressLabel = `Apagando o incêndio em ${fire.name}`;
              const water = this.ensureWaterPoints(false);
              water.visible = true;
              this.updateWaterJet(
                water,
                this.playerX + Math.sin(this.playerYaw) * 0.65,
                this.playerY + 1.25,
                this.playerZ + Math.cos(this.playerYaw) * 0.65,
                fire.x,
                1.7,
                fire.z
              );
              if (fire.hp <= 0) {
                fire.hp = 0;
                fire.out = true;
                fire.smokeTimer = 8;
                this.sprayingWater = false;
                if (this.waterPoints) this.waterPoints.visible = false;
                this.voiceSubtitle = {
                  speaker: 'Morador',
                  text: 'Vocês salvaram minha casa! Obrigado, bombeiros! 🙏',
                };
                this.voiceTimer = 4.5;
                this.completeJobCall('Incêndio apagado!');
              }
            }
          } else if (this.waterPoints) {
            this.waterPoints.visible = false;
          }
        }
        break;
      }

      case 'patrulha': {
        if (job.stage === 'pegar_viatura') {
          const car = this.vehicles.find((v) => v.state.kind === 'policia');
          if (car) {
            this.setJobTarget(car.state.x, car.state.z, 'Viatura PM', '🚓 Pegue uma viatura da PM');
          }
          if (this.currentVehicle?.state.kind === 'policia') {
            job.stage = 'patrulha';
            const spot = pickJobSpot(job.seed, 'delegacia');
            this.setJobTarget(spot.x, spot.z, spot.name, `🚓 Patrulhe até ${spot.name}`);
          }
        } else if (job.stage === 'patrulha') {
          if (distToTarget < 9) {
            const sx = job.targetX + 4;
            const sz = job.targetZ + 2;
            this.suspectNode = this.spawnJobNpc('suspect', 'Suspeito', 'cidadao', sx, sz, '#18181b');
            job.stage = 'abordar';
            this.setJobTarget(sx, sz, job.targetName, 'Suspeito avistado! Desça e aborde ele');
          }
        } else if (job.stage === 'abordar' && this.suspectNode) {
          const sus = this.suspectNode;
          this.setJobTarget(sus.state.x, sus.state.z, job.targetName, job.stageLabel);
          if (onFoot && distance2D(this.playerX, this.playerZ, sus.state.x, sus.state.z) < 3.6) {
            job.actionLabel = 'Abordar suspeito';
            this.currentJobAction = () => {
              faceTarget(sus.state.x, sus.state.z);
              sus.state.yaw = Math.atan2(this.playerX - sus.state.x, this.playerZ - sus.state.z);
              job.stage = 'abordando';
              this.startJobAction('abordar', 'Abordando: mãos na cabeça!', job.def.actionSeconds, () => {
                this.voiceSubtitle = {
                  speaker: 'Suspeito',
                  text: 'Calma, seu guarda! Não fiz nada não...',
                };
                this.voiceTimer = 4;
                this.completeJobCall('Abordagem concluída!');
              });
            };
          }
        }
        break;
      }

      case 'veiculo_passageiro':
      case 'veiculo_entrega': {
        const inJobVehicle = this.currentVehicle?.state.kind === job.def.vehicleKind;
        if (job.stage === 'pegar_veiculo') {
          const veh = this.vehicles.find((v) => v.state.kind === job.def.vehicleKind);
          if (veh) {
            this.setJobTarget(
              veh.state.x,
              veh.state.z,
              veh.state.name,
              `Pegue: ${job.def.vehicleName} (${veh.state.name})`
            );
          }
          if (inJobVehicle) {
            job.stage = 'ir_embarque';
            this.setupVehiclePickup(job.seed);
          }
        } else if (job.stage === 'ir_embarque') {
          if (inJobVehicle && distToTarget < 7.5) {
            job.actionLabel =
              job.def.kind === 'veiculo_entrega' ? 'Pegar pedido' : 'Embarcar passageiro';
            this.currentJobAction = () => {
              this.startJobAction(
                'entregar_caixa',
                job.def.kind === 'veiculo_entrega' ? 'Pegando o pedido...' : 'Passageiro embarcando...',
                job.def.actionSeconds,
                () => {
                  if (this.passengerNode) this.passengerNode.rig.group.visible = false;
                  const dest = pickJobSpot(job.seed + 31, job.def.baseLocationId);
                  job.stage = 'ir_destino';
                  this.setJobTarget(
                    dest.x,
                    dest.z,
                    dest.name,
                    job.def.kind === 'veiculo_entrega'
                      ? `🛵 Entregue o pedido em ${dest.name}`
                      : `Leve o passageiro até ${dest.name}`
                  );
                }
              );
            };
          } else if (!inJobVehicle) {
            job.stage = 'pegar_veiculo';
          }
        } else if (job.stage === 'ir_destino') {
          if (job.def.kind === 'veiculo_entrega') {
            if (onFoot && distToTarget < 4.2) {
              job.actionLabel = 'Entregar pedido';
              this.currentJobAction = () => {
                this.startJobAction('entregar_caixa', 'Entregando o pedido...', job.def.actionSeconds, () => {
                  this.voiceSubtitle = { speaker: 'Cliente', text: 'Valeu, entregador! 🍔' };
                  this.voiceTimer = 3.5;
                  this.completeJobCall('Entrega feita!');
                });
              };
            } else if (inJobVehicle && distToTarget < 8) {
              job.stageLabel = 'Desça da moto [F] e entregue o pedido na porta';
            }
          } else if (inJobVehicle && distToTarget < 8.5) {
            if (this.passengerNode) {
              this.passengerNode.rig.group.visible = true;
              this.passengerNode.state.x = job.targetX + 1.5;
              this.passengerNode.state.z = job.targetZ;
              this.passengerNode.rig.group.position.set(
                this.passengerNode.state.x,
                0,
                this.passengerNode.state.z
              );
            }
            this.voiceSubtitle = { speaker: 'Passageiro', text: 'Chegamos! Obrigado pela corrida!' };
            this.voiceTimer = 3.5;
            this.completeJobCall('Corrida concluída!');
          }
        }
        break;
      }

      case 'ape': {
        if (job.stage === 'pegar_encomendas') {
          if (onFoot && distToTarget < 4.5) {
            job.actionLabel = 'Pegar encomendas';
            this.currentJobAction = () => {
              this.startJobAction('entregar_caixa', 'Pegando as encomendas...', 2.5, () => {
                const dest = pickJobSpot(job.seed + 17, 'correios');
                this.customerNode = this.spawnJobNpc(
                  'customer',
                  'Morador',
                  'cidadao',
                  dest.x + 1.4,
                  dest.z + 0.8,
                  '#0891b2'
                );
                job.stage = 'ir_local';
                this.setJobTarget(dest.x, dest.z, dest.name, `📬 Entregue a encomenda em ${dest.name}`);
              });
            };
          }
        } else if (job.stage === 'ir_local') {
          if (onFoot && distToTarget < 4.6) {
            job.actionLabel = job.def.actionLabel;
            this.currentJobAction = () => {
              faceTarget(job.targetX, job.targetZ);
              this.startJobAction(job.def.action, `${job.def.actionLabel}...`, job.def.actionSeconds, () => {
                this.completeJobCall(`${job.def.name}: serviço feito!`);
              });
            };
          }
        }
        break;
      }
    }
  }

  private startLoop(): void {
    this.lastTime = performance.now();
    const tick = () => {
      if (this.disposed) return;
      const now = performance.now();
      const rawDt = (now - this.lastTime) / 1000;
      this.lastTime = now;
      let remaining = Math.min(rawDt, 0.1);
      while (remaining > 0) {
        const dt = Math.min(remaining, 0.033);
        this.update(dt);
        remaining -= dt;
      }
      // Personagens reais animados (só perto do jogador)
      updateAnimatedRigs(Math.min(rawDt, 0.05), this.playerX, this.playerZ);
      // Sombra em ritmo: leve 4x/s, normal ~8x/s, bonito ~16x/s
      if (!this.isSoftwareGl) {
        this.shadowTimer -= rawDt;
        if (this.shadowTimer <= 0) {
          this.shadowTimer = this.qualityTier === 0 ? 0.25 : this.qualityTier === 1 ? 0.12 : 0.06;
          this.renderer.shadowMap.needsUpdate = true;
        }
      }
      // Qualidade adaptativa (só no Normal; Leve/Bonito são escolha fixa)
      if (!this.isSoftwareGl && this.screen === 'playing' && rawDt > 0 && rawDt < 0.25) {
        const fps = 1 / rawDt;
        this.fpsAvg = this.fpsAvg * 0.95 + fps * 0.05;
        this.qualityCooldown -= rawDt;
        if (this.qualityCooldown <= 0) {
          const capTier = this.qualityMode === 'leve' ? 0 : this.qualityMode === 'bonito' ? 2 : 1;
          // DPR adaptativo primeiro: resolução cai antes de travar e
          // volta quando sobra (qualidade salva continua sendo o teto)
          if (this.fpsAvg < 35 && this.dprScale > 0.7) {
            this.dprScale = Math.max(0.7, this.dprScale - 0.05);
            this.qualityCooldown = 6;
            this.applyQualityTier(false);
          } else if (this.fpsAvg > 58 && this.dprScale < 1) {
            this.dprScale = Math.min(1, this.dprScale + 0.05);
            this.qualityCooldown = 12;
            this.applyQualityTier(false);
          } else if (this.qualityTier > 0 && this.fpsAvg < 26) {
            this.qualityTier -= 1;
            this.qualityCooldown = 10;
            this.applyQualityTier(false);
          } else if (this.qualityTier < capTier && this.fpsAvg > 58) {
            this.qualityTier += 1;
            this.qualityCooldown = 15;
            this.applyQualityTier(false);
          } else {
            this.qualityCooldown = 2.5;
          }
        }
      }
      this.syncLodObjects();
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private update(dt: number): void {
    this.elapsedSim += dt;
    if (this.crimeCooldown > 0) this.crimeCooldown -= dt;
    if (this.runOverCooldown > 0) this.runOverCooldown -= dt;
    if (this.reloadTimer > 0) {
      this.reloadTimer -= dt;
      if (this.reloadTimer <= 0) {
        const def = weaponDef(this.profile.currentWeapon ?? 'pistola');
        const need = def.magSize - this.magAmmo;
        const take = Math.min(need, this.profile.ammo);
        this.magAmmo += take;
        this.profile.ammo -= take;
        this.saveProfile();
        this.emitHud();
      }
    }
    this.updateSkyWeather(dt);
    this.updateCrashFx(dt);
    this.updateHitFx(dt);
    if (this.damageFlash > 0 && this.deathPhase === 'none') this.damageFlash = Math.max(0, this.damageFlash - dt * 1.65);
    if (this.policeOrderCooldown > 0) this.policeOrderCooldown -= dt;
    if (this.explosionCooldown > 0) this.explosionCooldown -= dt;

    if (this.screen === 'title') {
      this.missionBeacon.visible = false;
      this.gpsBeacon.visible = false;
      // Live world flyover camera tour around Brazilian city
      const angle = this.elapsedSim * 0.14;
      const radius = 58;
      this.camera.position.set(
        Math.sin(angle) * radius,
        24 + Math.sin(this.elapsedSim * 0.35) * 4,
        Math.cos(angle) * radius
      );
      this.camera.lookAt(0, 4, -18);
      this.updateNpcs(dt, false);
      this.updatePassiveVehicles(dt);
      this.updateTraffic(dt);
      audioEngine.updateContinuous(dt, false, null, 0, false);
      return;
    }

    if (this.screen !== 'playing' || this.modalPaused) {
      audioEngine.updateContinuous(dt, false, null, 0, false);
      return;
    }

    // Timers
    if (this.attackCooldown > 0) this.attackCooldown -= dt;
    if (this.punchAnimTimer > 0) this.punchAnimTimer -= dt;
    if (this.robAnimTimer > 0) this.robAnimTimer -= dt;
    if (this.policeShoutCooldown > 0) this.policeShoutCooldown -= dt;
    if (this.voiceTimer > 0) {
      this.voiceTimer -= dt;
      if (this.voiceTimer <= 0) this.voiceSubtitle = null;
    }
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) this.toastMessage = null;
    }
    this.trauma = Math.max(0, this.trauma - dt * 1.4);
    this.streamTimer -= dt;
    if (this.streamTimer <= 0) {
      this.streamTimer = this.chunkQueue.length ? 0.12 : 0.45;
      this.updateWorldStreaming(false);
      this.updateRegionBanner();
    }

    // Cutscene camera & progression
    if (this.cutscene) {
      this.cutscene.timer += dt;
      const t = Math.min(1, this.cutscene.timer / this.cutscene.duration);
      this.camera.position.lerpVectors(this.cutscene.camStart, this.cutscene.camEnd, t);
      this.camera.lookAt(this.cutscene.lookTarget);
      this.updateNpcs(dt, false);
      this.updatePassiveVehicles(dt);
      this.updateBeacons(dt);
      audioEngine.updateContinuous(dt, false, null, 0, false);

      if (this.cutscene.timer >= this.cutscene.duration) {
        this.cutscene = null;
      }
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.1 || !this.cutscene) {
        this.hudEmitAccum = 0;
        this.emitHud();
      }
      return;
    }

    this.pollGamepad(dt);
    this.updateShopDoors(dt);

    if (this.deathPhase !== 'none') {
      this.updateDeath(dt);
      this.updatePassiveVehicles(dt);
      this.updateTraffic(dt);
      this.updateNpcs(dt, false);
      this.updateGang(dt, false);
      this.updateBullets(dt);
      this.updateBeacons(dt);
      this.updateCamera(dt);
      audioEngine.updateContinuous(dt, true, null, 0, false);
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.08) { this.hudEmitAccum = 0; this.emitHud(); }
      return;
    }

    if (this.arrest) {
      if (this.arrest.phase === 'cell') {
        this.updatePlayerOnFoot(dt);
        this.posePlayerScripted('algemado', this.lastPlayerSpeed > 0.4);
        this.ensureHandcuffs().visible = true;
      }
      this.updateArrest(dt);
      this.updatePrison(dt);
      this.updateInteriorDetection();
      this.updatePassiveVehicles(dt);
      this.updateTraffic(dt);
      this.updateNpcs(dt, false);
      this.updateGang(dt, false);
      this.updateBullets(dt);
      this.updateBeacons(dt);
      this.updateCamera(dt);
      audioEngine.updateContinuous(dt, true, 'policia', this.arrest?.phase === 'drive' ? 0.55 : 0, this.arrest?.phase !== 'cell', 0.55, 'policia');
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.08) { this.hudEmitAccum = 0; this.emitHud(); }
      return;
    }

    if ((this.profile.prisonRemaining ?? 0) > 0) {
      this.updatePlayerOnFoot(dt);
      this.posePlayerScripted('algemado', this.lastPlayerSpeed > 0.4);
      this.ensureHandcuffs().visible = true;
      this.updatePrison(dt);
      this.updateInteriorDetection();
      this.updatePassiveVehicles(dt);
      this.updateTraffic(dt);
      this.updateNpcs(dt, false);
      this.updateCamera(dt);
      this.hudEmitAccum += dt;
      if (this.hudEmitAccum >= 0.08) { this.hudEmitAccum = 0; this.emitHud(); }
      return;
    }

    // Update Player or Vehicle
    if (this.currentVehicle) {
      this.updateDrivenVehicle(dt, this.currentVehicle);
      setRigAction(this.playerRig.animator, 'dirigir');
    } else {
      this.updatePlayerOnFoot(dt);
      if (!this.jobActionRun && !this.sprayingWater && !this.playerExitAnim) {
        setRigAction(
          this.playerRig.animator,
          this.swimming ? 'nadar' : this.playerActionState
        );
      }
    }

    this.updateInteriorDetection();
    this.updatePassiveVehicles(dt);
    this.updateTraffic(dt);
    this.updateNpcs(dt, !this.interiorLocation);
    this.updateGang(dt, !this.interiorLocation);
    this.updateGangPoliceCombat(dt);
    this.updateJobs(dt);
    this.updateFire(dt);
    this.updateBullets(dt);
    this.updateBeacons(dt);
    this.updateCamera(dt);

    // Ordem policial + rendição por parar/desarmar perto do PM.
    if (this.profile.wantedStars > 0 && !this.currentVehicle && !this.interiorLocation) {
      const officer = this.nearestPoliceOfficer(26);
      if (officer) {
        const d = distance2D(officer.state.x, officer.state.z, this.playerX, this.playerZ);
        if (this.policeOrderCooldown <= 0 && d < 24) {
          this.policeOrderCooldown = 7;
          const line = 'Parado! Polícia! Mãos na cabeça!';
          this.voiceSubtitle = { speaker: officer.state.name, text: line };
          this.voiceTimer = 3.8;
          audioEngine.speakNpcLine(line, 'policial');
        }
        if (d <= 17 && this.lastPlayerSpeed <= 1.15 && !this.isAiming) {
          this.surrenderHold += dt;
          if (this.surrenderHold >= 1.55) {
            this.surrenderHold = 0;
            this.beginArrest(officer);
          }
        } else {
          this.surrenderHold = 0;
        }
      } else this.surrenderHold = 0;
    } else this.surrenderHold = 0;

    // Veículo destruído explode (dano/morte por explosão).
    if (this.explosionCooldown <= 0) {
      const destroyed = this.vehicles.find((v) =>
        !v.exploded && (v.state.health ?? 100) <= 0 &&
        !['lancha', 'aviao', 'helicoptero'].includes(v.state.kind));
      if (destroyed) {
        this.explosionCooldown = 1;
        this.explodeVehicle(destroyed);
      }
    }

    // Wanted Decay (paused pursuit inside shops)
    const policeNear =
      !this.interiorLocation &&
      this.vehicles.some(
        (v) =>
          v.state.kind === 'policia' &&
          !v.state.occupiedByPlayer &&
          distance2D(v.state.x, v.state.z, this.playerX, this.playerZ) < 28
      );
    this.profile = tickWantedDecay(this.profile, dt, policeNear);

    // Audio
    let sirenDist = Infinity;
    let sirenKind: string | null = null;
    for (const v of this.vehicles) {
      const on =
        v.state.sirenActive ||
        (v.state.kind === 'policia' && this.profile.wantedStars > 0 && !v.state.occupiedByPlayer);
      if (on) {
        const d = distance2D(v.state.x, v.state.z, this.playerX, this.playerZ);
        if (d < sirenDist) { sirenDist = d; sirenKind = v.state.kind; }
      }
    }
    const sirenOn = !this.interiorLocation && sirenDist < 160;
    const sirenVolume = sirenDist === Infinity ? 0 : Math.max(0.12, 1 - sirenDist / 160);
    const speedNorm = this.currentVehicle ? Math.abs(this.currentVehicle.state.speed) / 28 : 0;
    audioEngine.updateContinuous(
      dt,
      true,
      this.currentVehicle?.state.kind ?? null,
      speedNorm,
      sirenOn,
      sirenVolume,
      sirenKind
    );

    // Tratamento no hospital: recupera a vida dentro do interior
    if (
      this.interiorLocation?.shopType === 'hospital' &&
      this.profile.hp < this.profile.maxHp
    ) {
      this.profile.hp = Math.min(this.profile.maxHp, this.profile.hp + dt * 14);
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2);
      if (!this.hospitalHealToastShown) {
        this.hospitalHealToastShown = true;
        this.showToast('Recebendo tratamento no Hospital SAMU...');
      }
    }

    // Check mission step completion
    this.checkMissionProgress();

    if (this.profile.hp <= 0 && this.screen === 'playing' && this.deathPhase === 'none') {
      this.beginDeath(this.lastDamageCause || 'Você morreu');
      return;
    }

    this.hudEmitAccum += dt;
    if (this.hudEmitAccum >= 0.1) {
      this.hudEmitAccum = 0;
      this.emitHud();
    }
  }

  private applyPose(
    rig: CharacterRig,
    pose: ReturnType<typeof computeCharacterPose>,
    action?: CharacterActionState
  ): void {
    if (action) setRigAction(rig.animator, action);
    // Com o clipe real tocando, o offset/pitch procedural só entra onde
    // o pack não tem animação (nadar/caído) pra não dobrar o movimento.
    const clipDriven = Boolean(rig.animator.mixer);
    rig.bodyGroup.position.y = clipDriven ? 0 : pose.bodyOffsetY;
    rig.bodyGroup.rotation.x =
      clipDriven && action !== 'nadar' && action !== 'caido' && action !== 'morto' ? 0 : pose.bodyPitch;
    rig.bodyGroup.rotation.z = pose.bodyRoll ?? 0;
    rig.leftLeg.rotation.x = pose.leftLegX;
    rig.rightLeg.rotation.x = pose.rightLegX;
    // set() limpa rotação Y que o IK da empunhadura possa ter deixado
    rig.leftArm.rotation.set(pose.leftArmX, 0, pose.leftArmZ ?? 0);
    rig.rightArm.rotation.set(pose.rightArmX, 0, pose.rightArmZ ?? 0);
    if (rig.leftForeArm !== rig.leftArm) {
      rig.leftForeArm.rotation.set(pose.leftForeArmX ?? 0, 0, pose.leftForeArmZ ?? 0);
    }
    if (rig.rightForeArm !== rig.rightArm) {
      rig.rightForeArm.rotation.set(pose.rightForeArmX ?? 0, 0, pose.rightForeArmZ ?? 0);
    }
    rig.weaponMesh.visible = pose.showWeapon;
  }

  private updatePlayerOnFoot(dt: number): void {
    // Ação de trabalho em andamento (salvar, apagar, consertar...): personagem
    // fica no lugar fazendo a animação, com barra de progresso no HUD.
    if (this.jobActionRun) {
      this.playerActionState = this.jobActionRun.action;
      const pose = computeCharacterPose(
        this.jobActionRun.action,
        this.walkDistance * 2.1,
        this.elapsedSim,
        false
      );
      this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerRig.group.rotation.y = this.playerYaw;
      this.applyPose(this.playerRig, pose, this.playerActionState);
      this.playerRig.muzzleFlash.visible = false;
      return;
    }
    if (this.sprayingWater) {
      this.playerActionState = 'apagar_fogo';
      const pose = computeCharacterPose('apagar_fogo', 0, this.elapsedSim, false);
      this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerRig.group.rotation.y = this.playerYaw;
      this.applyPose(this.playerRig, pose, this.playerActionState);
      this.playerRig.muzzleFlash.visible = false;
      return;
    }

    // Vehicle Exit Animation Phase
    if (this.playerExitAnim) {
      this.playerExitAnim.timer += dt;
      const p = Math.min(1, this.playerExitAnim.timer / this.playerExitAnim.duration);
      this.playerX = THREE.MathUtils.lerp(this.playerExitAnim.startX, this.playerExitAnim.endX, p);
      this.playerZ = THREE.MathUtils.lerp(this.playerExitAnim.startZ, this.playerExitAnim.endZ, p);
      this.playerY = this.interiorLocation ? 0.14 : groundHeightAt(this.playerX, this.playerZ);
      this.playerActionState = 'sair_veiculo';

      const pose = computeCharacterPose('sair_veiculo', this.walkDistance * 2.2, p, false);
      this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
      this.playerRig.group.rotation.y = this.playerYaw;
      this.playerRig.bodyGroup.position.y = pose.bodyOffsetY;
      this.playerRig.bodyGroup.rotation.x = pose.bodyPitch;
      this.playerRig.leftLeg.rotation.x = pose.leftLegX;
      this.playerRig.rightLeg.rotation.x = pose.rightLegX;
      this.playerRig.leftArm.rotation.set(pose.leftArmX, 0, 0);
      this.playerRig.rightArm.rotation.set(pose.rightArmX, 0, 0);
      this.playerRig.leftForeArm.rotation.set(0, 0, 0);
      this.playerRig.rightForeArm.rotation.set(0, 0, 0);
      this.playerRig.weaponMesh.visible = false;
      this.playerRig.muzzleFlash.visible = false;

      if (p >= 1) {
        this.playerExitAnim = null;
      }
      return;
    }

    let moveX = this.virtualMoveX + this.gamepadMoveX;
    let moveZ = this.virtualMoveZ + this.gamepadMoveZ;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    moveX = Math.max(-1, Math.min(1, moveX));
    moveZ = Math.max(-1, Math.min(1, moveZ));

    const wantsSprint =
      this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.isSprintingToggle;
    const lowHp = this.profile.hp <= 30;
    const inCell = (this.profile.prisonRemaining ?? 0) > 0 || this.arrest?.phase === 'cell';
    const sprinting = wantsSprint && !lowHp && !inCell && !this.isCrouching && !this.isAiming && this.profile.stamina > 3;
    const isMoving = Math.hypot(moveX, moveZ) > 0.08;

    if (sprinting && isMoving) {
      this.profile.stamina = Math.max(0, this.profile.stamina - dt * 16);
    } else {
      this.profile.stamina = Math.min(100, this.profile.stamina + dt * 11);
    }

    const pushingMaca = Boolean(this.activeJob?.pushingMaca);
    const water = this.interiorLocation ? null : waterAt(this.playerX, this.playerZ);
    const inWater = Boolean(water?.surfaceY !== null && water && water.depth > 0.25 && this.playerY < (water.surfaceY ?? 0) + 0.4);
    this.swimming = Boolean(water && isSwimmingDepth(water.depth) && inWater);
    const baseSpeed = isMoving
      ? pushingMaca ? 4.4 : this.isCrouching ? 4.2 : this.isAiming ? 5.0 : sprinting ? 12.2 : 7.4
      : 0;
    const speed = (this.swimming ? 3.6 : inWater ? 4.6 : 1) * baseSpeed *
      (lowHp ? 0.58 : 1) * (inCell ? 0.42 : 1);
    this.lastPlayerSpeed = speed;

    if (isMoving) {
      // Movimento relativo à câmera: joystick pra cima = pra onde a câmera olha
      const camForwardX = -Math.sin(this.camYaw);
      const camForwardZ = -Math.cos(this.camYaw);
      const camRightX = Math.cos(this.camYaw);
      const camRightZ = -Math.sin(this.camYaw);
      const worldMoveX = camForwardX * -moveZ + camRightX * moveX;
      const worldMoveZ = camForwardZ * -moveZ + camRightZ * moveX;
      const targetYaw = Math.atan2(worldMoveX, worldMoveZ);
      let diff = targetYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, dt * 12);

      const len = Math.max(0.001, Math.hypot(worldMoveX, worldMoveZ));
      let nx = this.playerX + (worldMoveX / len) * speed * dt;
      let nz = this.playerZ + (worldMoveZ / len) * speed * dt;
      if (this.swimming && water) nx += water.currentX * dt; // correnteza do rio
      // Sem caminho nao sobe: parede/telhado/terraco bloqueia (desliza)
      if (this.playerGrounded && !this.interiorLocation && !canStepTo(this.playerY, nx, nz)) {
        if (canStepTo(this.playerY, nx, this.playerZ)) nz = this.playerZ;
        else if (canStepTo(this.playerY, this.playerX, nz)) nx = this.playerX;
        else { nx = this.playerX; nz = this.playerZ; }
      }
      const resolved = resolveBuildingCollisions(nx, nz, 0.55, WORLD_LOCATIONS, this.openDoorIds, this.playerY);
      const circ = resolveCircleColliders(resolved.x, resolved.z, 0.55, this.playerY, collidersNear(resolved.x, resolved.z));
      this.playerX = circ.x;
      this.playerZ = circ.z;
      // Veículo é SÓLIDO a pé (não atravessa carro/moto/viatura)
      if (!this.interiorLocation) {
        const pushOut = (vx: number, vz: number, vy: number, r: number) => {
          if (Math.abs(this.playerY - vy) > 1.7) return;
          const dx = this.playerX - vx;
          const dz = this.playerZ - vz;
          const d = Math.hypot(dx, dz);
          const minD = r + 0.5;
          if (d > 0.01 && d < minD) {
            this.playerX = vx + (dx / d) * minD;
            this.playerZ = vz + (dz / d) * minD;
          }
        };
        for (const v of this.vehicles) {
          if (['helicoptero', 'aviao', 'lancha'].includes(v.state.kind)) continue;
          pushOut(v.state.x, v.state.z, v.state.y, v.state.kind === 'moto' || v.state.kind === 'bicicleta' ? 0.75 : 1.55);
        }
        for (const car of this.trafficCars) {
          if (!car.active) continue;
          pushOut(car.group.position.x, car.group.position.z, car.group.position.y,
            car.kind === 'moto' ? 0.75 : 1.55);
        }
      }
      // Empurrão entre pessoas (ninguém atravessa ninguém)
      for (const n of this.npcs) {
        if (n.jobTag || n.state.inVehicleId) continue;
        const dx = n.state.x - this.playerX;
        const dz = n.state.z - this.playerZ;
        const d = Math.hypot(dx, dz);
        if (d > 0.01 && d < 0.95) {
          n.pushX = (n.pushX ?? 0) + (dx / d) * 2.4;
          n.pushZ = (n.pushZ ?? 0) + (dz / d) * 2.4;
          this.playerX -= (dx / d) * (0.95 - d) * 0.35;
          this.playerZ -= (dz / d) * (0.95 - d) * 0.35;
        }
      }

      this.walkDistance += speed * dt;
      this.stepSoundAccum += speed * dt;
      if (this.playerGrounded && this.stepSoundAccum > (this.isCrouching ? 3.2 : 2.6)) {
        this.stepSoundAccum = 0;
        audioEngine.playStep();
      }
    }

    // Gravidade, chão em todo o terreno, água com boiar/fôlego, dano de queda
    const groundY = this.interiorLocation ? 0.14 : groundHeightAt(this.playerX, this.playerZ);
    const surfaceY = water?.surfaceY ?? null;
    if (this.swimming && surfaceY !== null) {
      const floatY = surfaceY - 0.3 + Math.sin(this.elapsedSim * 2.2) * 0.07;
      if (!this.wasInWater) {
        this.splashBurst(this.playerX, surfaceY + 0.1, this.playerZ, true);
        this.showToast(water?.kind === 'mar' ? '🌊 Nadando no oceano!' : '🏊 Nadando no rio!');
      }
      this.playerY += (floatY - this.playerY) * Math.min(1, dt * 5);
      this.playerVy = 0;
      this.playerGrounded = false;
      // Fôlego: mergulha segurando agachar; sem ar machuca
      if (this.isCrouching) {
        this.playerY = surfaceY - 1.5;
        this.breath = Math.max(0, this.breath - dt * 14);
        if (this.breath <= 0) this.hurtPlayer(dt * 9, 'Você morreu afogado', this.playerX, this.playerZ + 4, { ignoreArmor: true, silent: true });
      } else {
        this.breath = Math.min(100, this.breath + dt * 30);
      }
      this.underwater = this.camera.position.y < surfaceY;
    } else {
      this.underwater = false;
      this.breath = Math.min(100, this.breath + dt * 40);
      if (!this.playerGrounded || this.playerY > groundY + 0.02) {
        this.playerJumpElapsed += dt;
        this.playerVy -= 20 * dt;
        this.playerY += this.playerVy * dt;
        if (this.playerY <= groundY) {
          const dmg = inWater ? 0 : fallDamage(this.playerVy);
          if (dmg > 0) {
            this.hurtPlayer(dmg, 'Você morreu na queda', this.playerX, this.playerZ + 3);
            if (this.deathPhase === 'none') this.showToast(`💥 Queda forte! -${dmg} de vida`);
          }
          if (inWater && surfaceY !== null) this.splashBurst(this.playerX, surfaceY + 0.1, this.playerZ);
          this.playerY = groundY;
          this.playerVy = 0;
          this.playerGrounded = true;
          this.playerJumpElapsed = 0;
        } else {
          this.playerGrounded = false;
        }
      } else {
        this.playerY = groundY;
        this.playerGrounded = true;
      }
    }
    this.wasInWater = inWater;

    // Determine active CharacterActionState & apply 3D rig pose
    let action: CharacterActionState = 'idle';
    if (this.swimming) action = 'nadar';
    else if (pushingMaca) action = 'carregar_maca';
    else if (!this.playerGrounded) action = 'pular';
    else if (this.robAnimTimer > 0) action = 'roubar';
    else if (this.punchAnimTimer > 0) action = 'atirar';
    else if (inCell) action = 'algemado';
    else if (this.isAiming) action = 'mirar';
    else if (this.isCrouching) action = 'agachar';
    else if (lowHp) action = 'mancando';
    else if (isMoving && sprinting) action = 'correr';
    else if (isMoving) action = 'andar';

    this.playerActionState = action;
    const poseTimer =
      action === 'pular' ? Math.min(1, this.playerJumpElapsed / 0.72) : this.elapsedSim;
    const pose = computeCharacterPose(
      action,
      this.walkDistance * (sprinting ? 2.6 : 2.1),
      poseTimer,
      isMoving
    );

    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;
    this.applyPose(this.playerRig, pose, this.playerActionState);
    if (this.playerGrounded && !this.interiorLocation) {
      const slope = terrainSlope(this.playerX, this.playerZ);
      this.playerRig.bodyGroup.rotation.x += THREE.MathUtils.clamp(
        slope.pitch * Math.cos(this.playerYaw) - slope.roll * Math.sin(this.playerYaw), -0.4, 0.4) * 0.6;
    }
    // Empunhadura igual GTA V (pedido 17/12 19:10): arma longa nas
    // DUAS mãos parado/andando/correndo/mirando/atirando; pistola,
    // revólver e faca numa mão só. Recarregar solta a esquerda.
    if (this.reloadTimer > 0 && action !== 'nadar') {
      this.playerRig.weaponMesh.visible = true;
      poseWeaponGrip(this.playerRig, 'recarregar', 1 - this.reloadTimer / 1.1);
    } else if (action === 'mirar' || action === 'atirar') {
      this.playerRig.weaponMesh.visible = true;
      poseWeaponGrip(this.playerRig, action);
    } else if (action === 'idle' || action === 'andar' || action === 'correr' ||
               action === 'agachar' || action === 'pular' || action === 'mancando') {
      this.playerRig.weaponMesh.visible = true;
      poseWeaponGrip(
        this.playerRig, 'carregar',
        isMoving ? this.walkDistance * (sprinting ? 2.6 : 2.1) : 0
      );
    } else {
      this.playerRig.weaponMesh.visible = false;
    }
    this.playerRig.muzzleFlash.visible =
      this.punchAnimTimer > 0.14 && this.magAmmo > 0 &&
      this.profile.currentWeapon !== 'faca';
  }

  /** Faísca + poeira da batida (1 sistema de partículas, teto fixo). */
  private crashFxBurst(x: number, y: number, z: number, strength = 0.5): void {
    if (this.crashFx) {
      this.scene.remove(this.crashFx.points);
      this.crashFx.points.geometry.dispose();
    }
    const count = Math.floor(26 + strength * 54);
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    const vel = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = x;
      pos[i * 3 + 1] = y;
      pos[i * 3 + 2] = z;
      const spark = i % 3 !== 0;
      // Faísca amarelo-laranja; poeira marrom-acinzentada
      col[i * 3] = spark ? 1 : 0.55;
      col[i * 3 + 1] = spark ? 0.72 : 0.48;
      col[i * 3 + 2] = spark ? 0.25 : 0.4;
      vel[i * 3] = (Math.random() - 0.5) * (4 + strength * 9);
      vel[i * 3 + 1] = Math.random() * (2.5 + strength * 5);
      vel[i * 3 + 2] = (Math.random() - 0.5) * (4 + strength * 9);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.16, vertexColors: true, transparent: true, opacity: 0.95,
      depthWrite: false,
    }));
    points.frustumCulled = false;
    this.scene.add(points);
    this.crashFx = { points, vel, life: 0.75 };
    if (this.elapsedSim - this.lastCrashSoundAt > 0.35) {
      this.lastCrashSoundAt = this.elapsedSim;
      audioEngine.playCrash(strength);
    }
  }

  /**
   * Amassado visível por nível de dano (barato, sem deformar o GLB):
   * capô levantado/torto, para-choque caído, porta amassada, vidro
   * trincado, fumaça do motor e fogo quando tá quase destruído.
   * Oficina conserta e volta ao normal (damageGroup removido).
   */
  private applyVehicleDamageVisual(node: VehicleRenderNode): void {
    const health = node.state.health ?? 100;
    const level = health > 72 ? 0 : health > 45 ? 1 : health > 20 ? 2 : 3;
    if (node.damageLevel === level && (level === 0 || node.damageGroup)) return;
    node.damageLevel = level;
    if (node.damageGroup) {
      node.group.remove(node.damageGroup);
      node.damageGroup = undefined;
      node.damageSmoke = undefined;
    }
    if (level === 0) return;
    const g = new THREE.Group();
    const dentMat = new THREE.MeshStandardMaterial({ color: '#3a3a3c', roughness: 0.55, metalness: 0.5 });
    const darkMat = new THREE.MeshStandardMaterial({ color: '#1c1c1e', roughness: 0.8 });
    // Capô amassado e levantado na frente
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.1, 1.15), dentMat);
    hood.position.set(0.12, 1.02, 1.78);
    hood.rotation.set(-0.5 - level * 0.14, 0.08, 0.1);
    g.add(hood);
    const nose = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.5, 0.5), darkMat);
    nose.position.set(-0.1, 0.62, 2.18);
    nose.rotation.set(0.12, -0.09, 0.05);
    g.add(nose);
    if (level >= 2) {
      // Para-choque caído arrastando + porta amassada
      const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.28, 0.24), dentMat);
      bumper.position.set(0.35, 0.22, 2.42);
      bumper.rotation.set(0.35, 0.22, -0.18);
      g.add(bumper);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.85, 1.25), dentMat);
      door.position.set(0.94, 0.82, 0.25);
      door.rotation.z = 0.1;
      g.add(door);
      // Vidro trincado (textura canvas original)
      const canvas = document.createElement('canvas');
      canvas.width = 128;
      canvas.height = 80;
      const ctx = canvas.getContext('2d')!;
      ctx.clearRect(0, 0, 128, 80);
      ctx.strokeStyle = 'rgba(230,240,245,0.9)';
      ctx.lineWidth = 1.6;
      for (let i = 0; i < 11; i++) {
        ctx.beginPath();
        ctx.moveTo(64, 40);
        ctx.lineTo(64 + Math.cos(i * 0.57) * (34 + (i % 3) * 14), 40 + Math.sin(i * 0.57) * 30);
        ctx.stroke();
      }
      for (const r of [13, 24, 36]) {
        ctx.beginPath();
        ctx.ellipse(64, 40, r, r * 0.62, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
      const crackTex = new THREE.CanvasTexture(canvas);
      const crack = new THREE.Mesh(
        new THREE.PlaneGeometry(1.45, 0.8),
        new THREE.MeshBasicMaterial({ map: crackTex, transparent: true, depthWrite: false })
      );
      crack.position.set(0, 1.42, 0.98);
      crack.rotation.x = -0.32;
      g.add(crack);
    }
    // Fumaça do motor (e fogo no nível 3): pontos subindo em loop
    const count = 42;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 0.7;
      pos[i * 3 + 1] = 1.05 + Math.random() * 2.6;
      pos[i * 3 + 2] = 1.85 + (Math.random() - 0.5) * 0.6;
      const fire = level >= 3 && i % 3 === 0;
      col[i * 3] = fire ? 1 : 0.32;
      col[i * 3 + 1] = fire ? 0.45 : 0.32;
      col[i * 3 + 2] = fire ? 0.12 : 0.34;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const smoke = new THREE.Points(geo, new THREE.PointsMaterial({
      size: level >= 3 ? 0.42 : 0.34, vertexColors: true, transparent: true,
      opacity: level === 1 ? 0.4 : 0.72, depthWrite: false,
    }));
    smoke.frustumCulled = false;
    g.add(smoke);
    node.damageSmoke = smoke;
    node.damageGroup = g;
    node.group.add(g);
  }

  /** Anima fumaça/fogo dos carros danificados perto + partículas da batida. */
  private updateCrashFx(dt: number): void {
    if (this.crashFx) {
      this.crashFx.life -= dt;
      const pos = this.crashFx.points.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        this.crashFx.vel[i * 3 + 1] -= 7.5 * dt;
        pos.setXYZ(i,
          pos.getX(i) + this.crashFx.vel[i * 3] * dt,
          Math.max(0.08, pos.getY(i) + this.crashFx.vel[i * 3 + 1] * dt),
          pos.getZ(i) + this.crashFx.vel[i * 3 + 2] * dt);
      }
      pos.needsUpdate = true;
      if (this.crashFx.life <= 0) {
        this.scene.remove(this.crashFx.points);
        this.crashFx.points.geometry.dispose();
        this.crashFx = null;
      }
    }
    for (const node of this.vehicles) {
      if (!node.damageSmoke || !node.group.visible) continue;
      const pos = node.damageSmoke.geometry.attributes.position;
      const rise = (node.damageLevel ?? 1) >= 3 ? 2.6 : 1.7;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) + dt * rise * (0.7 + (i % 5) * 0.12);
        if (y > 3.9) y = 1.05;
        pos.setY(i, y);
        pos.setX(i, pos.getX(i) + Math.sin(this.elapsedSim * 2 + i) * dt * 0.22);
      }
      pos.needsUpdate = true;
      // Carro quase destruído pega fogo e perde vida devagar
      if ((node.damageLevel ?? 0) >= 3 && node.state.health !== undefined && node.state.health > 0) {
        node.state.health = Math.max(0, node.state.health - dt * 1.1);
      }
    }
  }

  private updateDrivenVehicle(dt: number, node: VehicleRenderNode): void {
    const v = node.state;
    const keyThrottle =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const keySteer =
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);
    const throttle = THREE.MathUtils.clamp(keyThrottle - this.virtualMoveZ - this.gamepadMoveZ + this.virtualThrottle, -1, 1);
    const steer = THREE.MathUtils.clamp(keySteer - this.virtualMoveX - this.gamepadMoveX, -1, 1);

    if (v.kind === 'helicoptero') {
      // VOO DE VERDADE: no chão NÃO dirige igual carro. Segurar Subir
      // levanta reto; só no ar o analógico inclina (frente/lados) e
      // move. Q/E gira o nariz. Descer pousa suave no heliponto/chão.
      const ascend = THREE.MathUtils.clamp(
        (this.keys.has('Space') ? 1 : 0) -
        (this.keys.has('KeyC') || this.keys.has('ShiftLeft') ? 1 : 0) +
        this.virtualAscend, -1, 1);
      const groundY = groundHeightAt(v.x, v.z);
      const airborne = v.y > groundY + 0.55;
      const yawInput = (this.keys.has('KeyQ') ? 1 : 0) - (this.keys.has('KeyE') ? 1 : 0);
      if (airborne || ascend > 0) v.yaw += yawInput * 1.5 * dt;
      const lat = THREE.MathUtils.clamp(
        this.virtualMoveX + this.gamepadMoveX - keySteer, -1, 1);
      const fwdX = Math.sin(v.yaw);
      const fwdZ = Math.cos(v.yaw);
      const rightX = Math.cos(v.yaw);
      const rightZ = -Math.sin(v.yaw);
      const targetVelX = airborne ? fwdX * throttle * 25 + rightX * lat * 15 : 0;
      const targetVelZ = airborne ? fwdZ * throttle * 25 + rightZ * lat * 15 : 0;
      node.velX = THREE.MathUtils.damp(node.velX ?? 0, targetVelX, airborne ? 1.7 : 6, dt);
      node.velZ = THREE.MathUtils.damp(node.velZ ?? 0, targetVelZ, airborne ? 1.7 : 6, dt);
      v.speed = Math.hypot(node.velX, node.velZ);
      // Coletivo: sobe reto, desce controlado, pairando sem cair
      v.vy = THREE.MathUtils.damp(v.vy, ascend * (ascend > 0 ? 11 : 8.5), 3.6, dt);
      const nx = v.x + node.velX * dt;
      const nz = v.z + node.velZ * dt;
      const clamped = clampToWorldBounds(nx, nz);
      v.x = clamped.x;
      v.z = clamped.z;
      const minG = groundHeightAt(v.x, v.z);
      const heliWater = waterAt(v.x, v.z);
      const heliFloor = heliWater.surfaceY !== null ? Math.max(minG, heliWater.surfaceY - 0.25) : minG;
      if (v.y > heliFloor + 0.4 && v.y + v.vy * dt <= heliFloor) {
        if (v.vy < -7) {
          this.hurtPlayer(18, 'Você morreu no pouso duro do helicóptero', v.x + 4, v.z);
          v.health = Math.max(0, (v.health ?? 100) - 16);
          this.trauma = Math.min(1, this.trauma + 0.6);
          this.crashFxBurst(v.x, heliFloor + 0.6, v.z, 0.8);
          this.showToast('💥 Pouso duro! Helicóptero bateu no chão');
        } else if (heliWater.surfaceY !== null) {
          this.splashBurst(v.x, heliWater.surfaceY + 0.2, v.z, true);
          this.showToast('🌊 Helicóptero na água — segura SUBIR!');
        } else {
          this.showToast('🛬 Pousou! Pode sair do helicóptero');
        }
        v.vy = 0;
      }
      v.y = Math.max(heliFloor, Math.min(85, v.y + v.vy * dt));
      if (v.y <= heliFloor + 0.02 && ascend <= 0) v.vy = Math.max(0, v.vy);
      // Colisão com prédio/morro/poste voando baixo (por cima não bate)
      const bHit = resolveBuildingCollisions(v.x, v.z, 1.7, undefined, undefined, v.y);
      const heliHit = resolveCircleColliders(bHit.x, bHit.z, 1.6, v.y, collidersNear(bHit.x, bHit.z));
      if ((bHit.collided || heliHit.collided) && v.speed > 4) {
        v.health = Math.max(0, (v.health ?? 100) - 10);
        node.velX = (node.velX ?? 0) * -0.25;
        node.velZ = (node.velZ ?? 0) * -0.25;
        this.trauma = Math.min(1, this.trauma + 0.45);
        this.crashFxBurst(v.x, v.y + 1.2, v.z, 0.7);
        this.showToast('💥 Helicóptero bateu!');
      }
      v.x = heliHit.x; v.z = heliHit.z;
      // Inclina o corpo pra onde voa (frente = nariz pra baixo)
      v.pitch = THREE.MathUtils.damp(v.pitch, airborne ? throttle * 0.24 : 0, 5, dt);
      v.roll = THREE.MathUtils.damp(v.roll, airborne ? -lat * 0.26 : 0, 5, dt);
      v.rotorAngle += (airborne || ascend > 0 ? 27 : 9) * dt;
      if (node.mainRotor) node.mainRotor.rotation.y = v.rotorAngle;
      if (node.tailRotor) node.tailRotor.rotation.x = v.rotorAngle * 1.6;
    } else if (v.kind === 'aviao') {
      // Avião de verdade: acelera na pista, nariz levanta e DECOLA pela
      // velocidade; no ar sobe/desce e inclina nas curvas; devagar no ar
      // estola e desce; freio (ré) pra pousar e parar.
      const groundY0 = groundHeightAt(v.x, v.z);
      const airborne = v.y > groundY0 + 0.6;
      if (throttle > 0) v.speed = Math.min(46, v.speed + throttle * 16 * dt);
      else if (throttle < 0) v.speed = Math.max(0, v.speed + throttle * (airborne ? 7 : 20) * dt);
      else v.speed = Math.max(0, v.speed - (airborne ? 1.6 : 3.5) * dt);
      // No chão vira devagar (taxi); no ar curva inclinando
      v.yaw += steer * (airborne ? 1.05 : 0.55) * Math.min(1, v.speed / 16) * dt;
      const pitchInput = THREE.MathUtils.clamp(
        (this.keys.has('Space') ? 1 : 0) -
        (this.keys.has('KeyC') || this.keys.has('ShiftLeft') ? 1 : 0) +
        this.virtualAscend, -1, 1);
      const liftSpeed = 15; // velocidade de decolagem
      let targetVy: number;
      if (!airborne) {
        // Na pista: só sai do chão com velocidade; nariz sobe sozinho
        targetVy = v.speed > liftSpeed ? Math.min(9, (v.speed - liftSpeed) * 0.55) + pitchInput * 4 : -4;
      } else if (v.speed < 11) {
        targetVy = -7; // estol: devagar demais, desce
      } else {
        targetVy = pitchInput * 12 + Math.max(0, (v.speed - 22)) * 0.08;
      }
      v.vy = THREE.MathUtils.damp(v.vy, targetVy, 3.2, dt);
      const nx = v.x + Math.sin(v.yaw) * v.speed * dt;
      const nz = v.z + Math.cos(v.yaw) * v.speed * dt;
      const clamped = clampToWorldBounds(nx, nz);
      v.x = clamped.x;
      v.z = clamped.z;
      const minG = groundHeightAt(v.x, v.z);
      const planeWater = waterAt(v.x, v.z);
      const planeFloor = planeWater.surfaceY !== null ? Math.max(minG, planeWater.surfaceY - 0.3) : minG;
      if (airborne && v.y + v.vy * dt <= planeFloor) {
        if (v.vy < -6.5) {
          this.hurtPlayer(24, 'Você morreu na queda do avião', v.x + 5, v.z);
          v.health = Math.max(0, (v.health ?? 100) - 20);
          this.trauma = Math.min(1, this.trauma + 0.7);
          v.speed *= 0.35;
          this.crashFxBurst(v.x, planeFloor + 0.7, v.z, 1);
          this.showToast('💥 Pouso duro! Avião bateu — desce mais devagar');
        } else if (planeWater.surfaceY !== null) {
          this.splashBurst(v.x, planeWater.surfaceY + 0.2, v.z, true);
          v.speed *= 0.55;
          this.showToast('🌊 Avião na água! Acelera pra sair');
        } else {
          this.showToast('🛬 Pousou! Freia pra parar e sair');
        }
        v.vy = 0;
      }
      v.y = Math.max(planeFloor, Math.min(90, v.y + v.vy * dt));
      if (v.y <= planeFloor && v.vy < 0) v.vy = 0;
      const planeHit = resolveBuildingCollisions(v.x, v.z, 1.8, undefined, undefined, v.y);
      if (planeHit.collided && v.speed > 6) {
        v.health = Math.max(0, (v.health ?? 100) - 14);
        v.speed *= 0.35;
        this.trauma = Math.min(1, this.trauma + 0.5);
        this.crashFxBurst(v.x, v.y + 1, v.z, 0.9);
        this.showToast('💥 Avião bateu em prédio!');
      }
      v.x = planeHit.x; v.z = planeHit.z;
      const noseUp = !airborne && v.speed > liftSpeed - 3 ? -0.16 : 0;
      v.pitch = THREE.MathUtils.damp(
        v.pitch, airborne ? -pitchInput * 0.24 - 0.03 : noseUp, 5, dt);
      v.roll = THREE.MathUtils.damp(v.roll, airborne ? -steer * 0.38 : 0, 5, dt);
      if (node.propeller) node.propeller.rotation.z += (8 + v.speed * 1.2) * dt;
    } else if (v.kind === 'bicicleta') {
      // BICICLETA (v3.0): velocidade pelo ESFORÇO de pedalar.
      // Acelerador/joystick pra frente pedala; soltar = embalo;
      // correr (Shift/botão) = pedalar em pé, mais rápido e cansa.
      const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') ||
        this.isSprintingToggle) && this.profile.stamina > 3;
      if (throttle > 0.05 && sprinting) {
        this.profile.stamina = Math.max(0, this.profile.stamina - dt * 9);
      } else {
        this.profile.stamina = Math.min(100, this.profile.stamina + dt * 7);
      }
      v.speed = bikeStepSpeed(v.speed, throttle, sprinting, dt);
      if (Math.abs(v.speed) > 0.25) {
        const dirSign = v.speed >= 0 ? 1 : -1;
        v.yaw += steer * 1.85 * dirSign * Math.min(1, Math.abs(v.speed) / 4.5) * dt;
      }
      const bikeWater = waterAt(v.x, v.z);
      if (bikeWater.surfaceY !== null && bikeWater.depth > 0.45) {
        v.speed = THREE.MathUtils.damp(v.speed, 0, 2.2, dt); // água segura a bike
      }
      let nx = v.x + Math.sin(v.yaw) * v.speed * dt;
      let nz = v.z + Math.cos(v.yaw) * v.speed * dt;
      // Bike sobe calçada e entra em beco (degrau pequeno), parede não
      if (!canStepTo(v.y, nx, nz, 0.85)) { nx = v.x; nz = v.z; v.speed *= 0.35; }
      const resolved = resolveBuildingCollisions(nx, nz, 0.55, undefined, this.openDoorIds, v.y);
      const circ = resolveCircleColliders(resolved.x, resolved.z, 0.5, v.y, collidersNear(resolved.x, resolved.z));
      if ((resolved.collided || circ.collided) && Math.abs(v.speed) > 4.5) {
        this.hurtPlayer(7, 'Você caiu da bicicleta', circ.x + Math.sin(v.yaw) * 3, circ.z + Math.cos(v.yaw) * 3);
        this.showToast('🚲 Caiu da bicicleta! Devagar na parede');
        v.speed *= 0.25;
      } else if (resolved.collided || circ.collided) {
        v.speed *= 0.55;
      }
      v.x = circ.x;
      v.z = circ.z;
      v.y = groundHeightAt(v.x, v.z);
      const slope = terrainSlope(v.x, v.z);
      v.pitch = THREE.MathUtils.damp(v.pitch,
        THREE.MathUtils.clamp(-(slope.pitch * Math.cos(v.yaw) - slope.roll * Math.sin(v.yaw)), -0.4, 0.4), 7, dt);
      // Inclina na curva igual ciclista; parado, pé no chão (sem tombar)
      v.roll = THREE.MathUtils.damp(v.roll,
        steer * Math.min(1, Math.abs(v.speed) / 9) * 0.34, 7, dt);
      v.wheelAngle += (v.speed / 0.34) * dt;
      for (const w of node.wheels) {
        w.rotation.x = v.wheelAngle;
        if (w.name.includes('front')) w.rotation.y = steer * 0.38;
      }
      // Pedivela + pernas girando juntos na cadência do esforço
      const pedaling = throttle > 0.05 && v.speed > 0.2;
      if (pedaling) this.pedalPhase += bikePedalCadence(v.speed) * dt;
      if (node.pedals) node.pedals.rotation.x = this.pedalPhase;
      this.playerActionState = 'pedalar';
      // Cauã visível no selim, mãos no guidão
      this.playerRig.group.visible = true;
      this.playerRig.group.position.set(
        v.x - Math.sin(v.yaw) * 0.05, v.y + 0.5, v.z - Math.cos(v.yaw) * 0.05);
      this.playerRig.group.rotation.set(0, v.yaw, v.roll * 0.7, 'YXZ');
      posePedalar(this.playerRig, this.pedalPhase, sprinting && pedaling);
    } else if (v.kind === 'lancha') {
      const w = waterAt(v.x, v.z);
      const onWater = w.surfaceY !== null && w.depth > 0.4;
      const maxBoat = onWater ? 19 : 2.5;
      v.speed = THREE.MathUtils.clamp(
        v.speed + throttle * (onWater ? 13 : 3) * dt - v.speed * (onWater ? 0.25 : 1.6) * dt,
        -5, maxBoat);
      if (Math.abs(v.speed) > 0.4) v.yaw += steer * 1.5 * Math.sign(v.speed) * dt;
      v.x += Math.sin(v.yaw) * v.speed * dt;
      v.z += Math.cos(v.yaw) * v.speed * dt;
      const clampedBoat = clampToWorldBounds(v.x, v.z);
      v.x = clampedBoat.x; v.z = clampedBoat.z;
      const surf = w.surfaceY ?? groundHeightAt(v.x, v.z);
      v.y = surf - 0.18 + Math.sin(this.elapsedSim * 1.9 + v.x * 0.05) * 0.09;
      v.pitch = THREE.MathUtils.damp(v.pitch, Math.sin(this.elapsedSim * 1.6) * 0.045 - throttle * 0.05, 4, dt);
      v.roll = THREE.MathUtils.damp(v.roll, steer * Math.min(1, Math.abs(v.speed) / 16) * 0.16 + Math.cos(this.elapsedSim * 1.4) * 0.03, 4, dt);
      if (onWater && Math.abs(v.speed) > 7 && Math.random() < dt * 6) {
        this.splashBurst(v.x - Math.sin(v.yaw) * 2.6, surf + 0.15, v.z - Math.cos(v.yaw) * 2.6);
      }
      if (!onWater && Math.abs(v.speed) > 1) this.showToast('⛵ Lancha encalhada na areia!');
    } else {
      // Ground Car / Police / Ambulance
      const highwayBoost = isOnHighway(v.x, v.z) ? 1.85 : 1;
      const maxSpeed = highwayBoost * (
        v.kind === 'carro_esportivo'
          ? 32
          : v.kind === 'policia'
          ? 28
          : v.kind === 'moto'
          ? 27
          : v.kind === 'bombeiro' || v.kind === 'caminhao_lixo'
          ? 20
          : v.kind === 'van_onibus'
          ? 21
          : 23);
      // Dano acumulado tira força: fumando anda menos, destruído mal anda
      const healthFactor = (v.health ?? 100) > 45 ? 1 : (v.health ?? 100) > 20 ? 0.72 : 0.45;
      const accel = (v.kind === 'carro_esportivo' ? 26 : v.kind === 'moto' ? 24 : 19) *
        (highwayBoost > 1 ? 1.35 : 1) * healthFactor;
      if (throttle < 0 && v.speed > 14 && this.elapsedSim - this.lastSkidAt > 2.5) {
        this.lastSkidAt = this.elapsedSim;
        audioEngine.playSample('freio', 0.6);
      }
      if (throttle !== 0) {
        v.speed = THREE.MathUtils.clamp(v.speed + throttle * accel * dt, -10, maxSpeed * healthFactor);
      } else {
        v.speed = THREE.MathUtils.damp(v.speed, 0, 3.2, dt);
      }

      if (Math.abs(v.speed) > 0.6) {
        const dirSign = v.speed >= 0 ? 1 : -1;
        v.yaw += steer * 2.2 * dirSign * Math.min(1, Math.abs(v.speed) / 8) * dt;
        if (node.flatTire) v.yaw += 0.32 * dirSign * Math.min(1, Math.abs(v.speed) / 12) * dt; // puxa pro lado
      }
      // Giro residual da batida (carro roda e vai parando)
      if (node.spinVel) {
        v.yaw += node.spinVel * dt;
        node.spinVel *= Math.max(0, 1 - dt * 2.6);
        if (Math.abs(node.spinVel) < 0.03) node.spinVel = 0;
      }

      v.fuel = v.fuel ?? 100;
      v.health = v.health ?? 100;
      if (Math.abs(v.speed) > 0.5) v.fuel = Math.max(0, v.fuel - dt * 0.55);
      if (v.fuel <= 0 && throttle !== 0) {
        v.speed = THREE.MathUtils.damp(v.speed, 0, 2.5, dt);
        if (Math.random() < dt * 0.5) this.showToast('⛽ Sem combustível! Vá ao posto');
      }
      const carWater = waterAt(v.x, v.z);
      const carInWater = carWater.surfaceY !== null && carWater.depth > 0.55;
      if (carInWater) {
        v.speed = THREE.MathUtils.damp(v.speed, 0, 1.5, dt);
        v.health = Math.max(0, v.health - dt * 2.2);
        if (Math.random() < dt * 3) this.splashBurst(v.x, (carWater.surfaceY ?? 0) + 0.15, v.z);
        if (Math.random() < dt * 0.4) this.showToast('🌊 Carro afundando! Saia da água!');
      }
      let nx = v.x + Math.sin(v.yaw) * v.speed * dt;
      let nz = v.z + Math.cos(v.yaw) * v.speed * dt;
      if (!canStepTo(v.y, nx, nz, 0.85)) { nx = v.x; nz = v.z; v.speed *= 0.4; }
      // Veículo NUNCA sobe laje/telhado/beco/escadaria de favela
      if (vehicleGroundHeightAt(nx, nz) === null) {
        if (vehicleGroundHeightAt(nx, v.z) !== null) nz = v.z;
        else if (vehicleGroundHeightAt(v.x, nz) !== null) nx = v.x;
        else { nx = v.x; nz = v.z; }
        v.speed *= 0.35;
      }
      // Meio-fio: carro/moto NÃO sobe na calçada (desliza na guia)
      if (isSidewalkAt(nx, nz) && !isSidewalkAt(v.x, v.z)) {
        if (!isSidewalkAt(nx, v.z)) nz = v.z;
        else if (!isSidewalkAt(v.x, nz)) nx = v.x;
        else { nx = v.x; nz = v.z; }
        v.speed *= 0.45;
      }
      const resolved = resolveBuildingCollisions(nx, nz, 1.45, undefined, undefined, v.y);
      const circ = resolveCircleColliders(resolved.x, resolved.z, 1.35, v.y, collidersNear(resolved.x, resolved.z));
      const hitSpeed = Math.abs(v.speed);
      if ((resolved.collided || circ.collided) && hitSpeed > 2.2) {
        // BATIDA REALISTA: dano pela velocidade E pelo ângulo.
        // Raspão (ângulo aberto) só risca; frontal amassa de verdade.
        const fwdX = Math.sin(v.yaw) * Math.sign(v.speed || 1);
        const fwdZ = Math.cos(v.yaw) * Math.sign(v.speed || 1);
        const nX = circ.collided ? circ.nx : -fwdX;
        const nZ = circ.collided ? circ.nz : -fwdZ;
        const headOn = Math.abs(fwdX * -nX + fwdZ * -nZ); // 1=frontal, 0=raspão
        const impact = hitSpeed * (0.25 + headOn * 0.95);
        const dmg = Math.round(Math.min(42, Math.max(0, (impact - 2.5) * 1.9)));
        if (dmg > 0) {
          v.health = Math.max(0, v.health - dmg);
          this.applyVehicleDamageVisual(node);
          const strength = Math.min(1, impact / 24);
          this.crashFxBurst(
            circ.x + fwdX * 1.8, v.y + 0.8, circ.z + fwdZ * 1.8, strength);
          this.trauma = Math.min(1, this.trauma + strength * 0.75);
          // Rebate e gira conforme o ângulo; raspão mantém andando
          node.spinVel = (node.spinVel ?? 0) +
            (fwdX * nZ - fwdZ * nX) * strength * 2.4;
          if (impact > 13) {
            this.hurtPlayer(Math.min(28, Math.round((impact - 10) * 1.15)),
              'Você morreu na batida de carro', circ.x + fwdX * 4, circ.z + fwdZ * 4);
          }
          if (impact > 19 && !node.flatTire && v.kind !== 'moto') {
            node.flatTire = true;
            if (this.elapsedSim - this.lastCrashToastAt > 4) {
              this.lastCrashToastAt = this.elapsedSim;
              this.showToast('🛞 Pneu furou na batida! Conserta na oficina');
            }
          } else if (v.kind === 'moto' && impact > 9) {
            v.roll = 1.25; // moto tomba e desliza
            this.hurtPlayer(14, 'Você morreu na queda da moto', v.x + 3, v.z);
            this.showToast('🏍️ Moto tombou na batida!');
          } else if (dmg > 5 && this.elapsedSim - this.lastCrashToastAt > 4) {
            this.lastCrashToastAt = this.elapsedSim;
            this.showToast(`💥 Batida${headOn > 0.75 ? ' frontal' : ''}${circ.kind === 'arvore' || circ.kind === 'palmeira' ? ' na árvore' : ''}! Carro ${Math.round(v.health)}%`);
          }
        }
        v.speed *= headOn > 0.7 && hitSpeed > 8 ? -0.2 : headOn > 0.4 ? 0.3 : 0.72;
      }
      v.x = circ.x;
      v.z = circ.z;
      // Carro x carro: empurra o outro, dano nos dois, desliza
      for (const other of this.vehicles) {
        if (other === node || other.state.occupiedByPlayer) continue;
        if (['aviao', 'helicoptero', 'lancha'].includes(other.state.kind)) continue;
        const dx = v.x - other.state.x;
        const dz = v.z - other.state.z;
        const d = Math.hypot(dx, dz);
        const minD = 3.1;
        if (d > 0.01 && d < minD && Math.abs(v.y - other.state.y) < 2.5) {
          const push = (minD - d) / 2;
          v.x += (dx / d) * push;
          v.z += (dz / d) * push;
          other.state.x -= (dx / d) * push * 1.15;
          other.state.z -= (dz / d) * push * 1.15;
          other.state.y = groundHeightAt(other.state.x, other.state.z);
          other.group.position.set(other.state.x, other.state.y, other.state.z);
          if (hitSpeed > 3.2) {
            const dmg = Math.round(Math.min(34, (hitSpeed - 2.5) * 1.7));
            v.health = Math.max(0, v.health - dmg);
            other.state.health = Math.max(0, (other.state.health ?? 100) - Math.round(dmg * 0.9));
            this.applyVehicleDamageVisual(node);
            this.applyVehicleDamageVisual(other);
            // O outro carro rebate e gira também
            other.state.yaw += (dx / d) * Math.min(0.9, hitSpeed / 26);
            other.group.rotation.y = other.state.yaw;
            this.crashFxBurst((v.x + other.state.x) / 2, v.y + 0.8, (v.z + other.state.z) / 2,
              Math.min(1, hitSpeed / 24));
            this.trauma = Math.min(1, this.trauma + Math.min(0.65, hitSpeed / 30));
            if (hitSpeed > 14) {
              this.hurtPlayer(Math.min(24, Math.round((hitSpeed - 11) * 1.05)),
                'Você morreu na batida de carro', other.state.x, other.state.z);
            }
            // Motorista/NPC perto reage: buzina e foge do meio
            audioEngine.playSample('buzina', 0.75);
            for (const n of this.npcs) {
              if (n.jobTag || n.state.inVehicleId) continue;
              const nd = Math.hypot(n.state.x - v.x, n.state.z - v.z);
              if (nd < 13) {
                n.state.fleeing = true;
                n.pushX = (n.pushX ?? 0) + ((n.state.x - v.x) / (nd || 1)) * 3.2;
                n.pushZ = (n.pushZ ?? 0) + ((n.state.z - v.z) / (nd || 1)) * 3.2;
              }
            }
            this.showToast(`💥 Bateu em ${other.state.name}!`);
            v.speed *= 0.35;
          }
        }
      }
      // Atropelamento: empurra NPC (sem gore), crime sobe estrela
      if (Math.abs(v.speed) > 2.5) {
        for (const n of this.npcs) {
          if (n.jobTag || n.state.inVehicleId) continue;
          const dx = n.state.x - v.x;
          const dz = n.state.z - v.z;
          const d = Math.hypot(dx, dz);
          if (d < 2.1) {
            if (this.runOverCooldown <= 0) {
              this.runOverCooldown = 1.2;
              const died = this.damageNpc(
                n, Math.min(95, 18 + Math.abs(v.speed) * 3.2), v.x, v.z,
                { byPlayer: true, runOver: true });
              if (!died) this.addCrime(1, '🚔 Atropelou! Polícia atrás de você');
            }
          }
        }
      }
      const groundCarY = groundHeightAt(v.x, v.z);
      v.y = carInWater
        ? Math.max(groundCarY, (carWater.surfaceY ?? groundCarY) - 0.85)
        : groundCarY;
      const slope = terrainSlope(v.x, v.z);
      v.pitch = THREE.MathUtils.damp(v.pitch,
        THREE.MathUtils.clamp(-(slope.pitch * Math.cos(v.yaw) - slope.roll * Math.sin(v.yaw)), -0.45, 0.45), 7, dt);
      if (v.kind !== 'moto' || Math.abs(v.speed) > 1) {
        const targetRoll = v.kind === 'moto'
          ? steer * Math.min(1, Math.abs(v.speed) / 14) * 0.38
          : THREE.MathUtils.clamp(slope.roll * Math.cos(v.yaw) + slope.pitch * Math.sin(v.yaw), -0.4, 0.4) * 0.8;
        v.roll = THREE.MathUtils.damp(v.roll, targetRoll, 7, dt);
      }
      v.wheelAngle += v.speed * 1.6 * dt;
      for (const w of node.wheels) {
        w.rotation.x = v.wheelAngle;
        if (w.name.includes('front')) w.rotation.y = steer * 0.42;
      }

      // Ambulance heals player slowly while inside
      if (v.kind === 'ambulancia' && this.profile.hp < this.profile.maxHp) {
        this.profile.hp = Math.min(this.profile.maxHp, this.profile.hp + dt * 6);
      }
    }

    node.group.position.set(v.x, v.y, v.z);
    node.group.rotation.set(v.pitch, v.yaw, v.roll, 'YXZ');
    this.lastPlayerSpeed = Math.abs(v.speed);

    // Sync player position to vehicle
    this.playerX = v.x;
    this.playerY = v.y;
    this.playerZ = v.z;
    this.playerYaw = v.yaw;
  }

  private updatePassiveVehicles(dt: number): void {
    // Despacho SAMU: dirige até a rua do jogador, socorrista desce,
    // atende e a ambulância volta pro hospital.
    if (this.samuDispatch) {
      const amb = this.vehicles.find((n) => n.state.id === 'veh_samu_1');
      const ana = this.npcs.find((n) => n.state.name.includes('Socorrista Ana'));
      if (amb && !amb.state.occupiedByPlayer) {
        const v = amb.state;
        v.sirenActive = true;
        if (this.samuDispatch.phase === 'vindo') {
          const stop = nearestRoadStop(this.playerX, this.playerZ, 11);
          const dx = stop.x - v.x;
          const dz = stop.z - v.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 2.2) {
            v.speed = 0;
            this.samuDispatch = { phase: 'atendendo', timer: 4.5 };
            if (ana?.state.inVehicleId) this.ejectNpcFromVehicle(ana, amb);
            this.healPlayer(60);
            this.showToast('🚑 SAMU parou na rua, socorrista desceu e te atendeu: +60 de vida');
            this.voiceSubtitle = { speaker: 'Socorrista Ana (SAMU)', text: 'Calma, já vou te atender. Respira fundo.' };
            this.voiceTimer = 3.6;
            this.emitHud();
          } else {
            const targetYaw = Math.atan2(dx, dz);
            let diff = targetYaw - v.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            v.yaw += diff * Math.min(1, dt * 3);
            const spd = Math.min(13, 4 + dist * 0.35);
            const nx = v.x + Math.sin(v.yaw) * spd * dt;
            const nz = v.z + Math.cos(v.yaw) * spd * dt;
            if (vehicleGroundHeightAt(nx, nz) !== null && !isSidewalkAt(nx, nz)) {
              const res = resolveBuildingCollisions(nx, nz, 1.45, undefined, undefined, v.y);
              v.x = res.x;
              v.z = res.z;
            }
            v.y = vehicleGroundHeightAt(v.x, v.z) ?? v.y;
            amb.group.position.set(v.x, v.y, v.z);
            amb.group.rotation.y = v.yaw;
          }
        } else if (this.samuDispatch.phase === 'atendendo') {
          this.samuDispatch.timer -= dt;
          if (this.samuDispatch.timer <= 0) {
            if (ana && !ana.state.inVehicleId) ana.state.inVehicleId = 'veh_samu_1';
            this.samuDispatch = { phase: 'voltando', timer: 0 };
          }
        } else {
          const dx = -68.3 - v.x;
          const dz = 19.5 - v.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 3) {
            v.x = -68.3; v.z = 19.5; v.yaw = Math.PI / 2;
            v.y = groundHeightAt(v.x, v.z);
            v.sirenActive = false;
            amb.group.position.set(v.x, v.y, v.z);
            amb.group.rotation.y = v.yaw;
            this.samuDispatch = null;
          } else {
            const targetYaw = Math.atan2(dx, dz);
            let diff = targetYaw - v.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            v.yaw += diff * Math.min(1, dt * 3);
            const nx = v.x + Math.sin(v.yaw) * 10 * dt;
            const nz = v.z + Math.cos(v.yaw) * 10 * dt;
            if (vehicleGroundHeightAt(nx, nz) !== null) { v.x = nx; v.z = nz; }
            v.y = vehicleGroundHeightAt(v.x, v.z) ?? v.y;
            amb.group.position.set(v.x, v.y, v.z);
            amb.group.rotation.y = v.yaw;
          }
        }
      } else {
        this.samuDispatch = null;
      }
    }
    for (const node of this.vehicles) {
      if (node.doorPivot) {
        node.doorOpenTimer = Math.max(0, (node.doorOpenTimer ?? 0) - dt);
        const open = (node.doorOpenTimer ?? 0) > 0 ? -1.15 : 0;
        node.doorPivot.rotation.y +=
          (open - node.doorPivot.rotation.y) * Math.min(1, dt * 7);
      }
      if (node.state.occupiedByPlayer) continue;
      if (this.arrest?.vehicle === node) continue;
      const v = node.state;

      // Police AI chase when player has wanted stars!
      if (v.kind === 'policia' && this.screen === 'playing' && this.profile.wantedStars > 0 && !this.arrest && this.deathPhase === 'none' && !this.interiorLocation) {
        v.sirenActive = true;
        const dx = this.playerX - v.x;
        const dz = this.playerZ - v.z;
        const dist = Math.hypot(dx, dz);
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - v.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        v.yaw += diff * Math.min(1, dt * 3.5);

        const playerInFavelaChase = Boolean(favelaAt(this.playerX, this.playerZ));
        const chaseSpeed = dist > 13 && !playerInFavelaChase
          ? 13 + this.profile.wantedStars * 2 : 0;
        const nx = v.x + Math.sin(v.yaw) * chaseSpeed * dt;
        const nz = v.z + Math.cos(v.yaw) * chaseSpeed * dt;
        const resolved = resolveBuildingCollisions(nx, nz, 1.45, undefined, undefined, v.y);
        const circ = resolveCircleColliders(
          resolved.x, resolved.z, 1.35, v.y, collidersNear(resolved.x, resolved.z));
        v.x = circ.x;
        v.z = circ.z;
        // Viatura não atravessa o carro do jogador nem outros carros
        for (const other of this.vehicles) {
          if (other === node) continue;
          const odx = v.x - other.state.x;
          const odz = v.z - other.state.z;
          const od = Math.hypot(odx, odz);
          if (od > 0.01 && od < 3.1 && Math.abs(v.y - other.state.y) < 2.5) {
            v.x += (odx / od) * (3.1 - od);
            v.z += (odz / od) * (3.1 - od);
          }
        }
        // Viatura fica na rua: nunca sobe teto/laje/beco de favela.
        // Se o jogador está na favela/laje, ela para e o policial
        // desce pra perseguir a pé (updatePoliceCrew).
        const vg = vehicleGroundHeightAt(v.x, v.z);
        if (vg === null) {
          v.x -= Math.sin(v.yaw) * chaseSpeed * dt;
          v.z -= Math.cos(v.yaw) * chaseSpeed * dt;
          v.y = vehicleGroundHeightAt(v.x, v.z) ?? v.y;
        } else {
          v.y = vg;
        }
        node.group.position.set(v.x, v.y, v.z);
        node.group.rotation.y = v.yaw;

        if (!this.currentVehicle && dist < 4.2 && chaseSpeed > 4 && Math.random() < dt * 1.4) {
          this.hurtPlayer(13, 'Você foi atropelado pela viatura', v.x, v.z);
          this.showToast('🚔 Viatura te encurralou!');
        }
      } else {
        v.sirenActive = false;
      }

      // Flashing police/SAMU lights
      if (node.sirenLeft && node.sirenRight && node.group.visible) {
        const flashOn = v.sirenActive || (this.profile.wantedStars > 0 && v.kind === 'policia');
        const phase = Math.sin(this.elapsedSim * 14) > 0;
        (node.sirenLeft.material as THREE.MeshStandardMaterial).emissiveIntensity = flashOn
          ? phase
            ? 2.2
            : 0.15
          : 0.3;
        (node.sirenRight.material as THREE.MeshStandardMaterial).emissiveIntensity = flashOn
          ? phase
            ? 0.15
            : 2.2
          : 0.3;
      }
    }
  }

  private updateNpcs(dt: number, activePlay: boolean): void {
    // Voz de aproximacao: NPC perto fala (legenda + voz do aparelho)
    if (activePlay && this.screen === 'playing') {
      this.proximityVoiceCd -= dt;
      if (this.proximityVoiceCd <= 0) {
        this.proximityVoiceCd = 11;
        let best: NpcRenderNode | null = null; let bestD = 8;
        for (const node of this.npcs) {
          if (node.gangGroup || node.state.hp <= 0 || node.state.inVehicleId) continue;
          const d = distance2D(node.state.x, node.state.z, this.playerX, this.playerZ);
          if (d < bestD) { bestD = d; best = node; }
        }
        if (best && best.state.voiceLines.length) {
          const line = best.state.voiceLines[Math.floor(Math.random() * best.state.voiceLines.length)];
          this.voiceSubtitle = { speaker: best.state.name, text: line };
          this.voiceTimer = 3.6;
          audioEngine.speakNpcLine(line, best.state.role === 'policial' ? 'policial' : 'cidadao');
        }
      }
    }
    for (const v of this.vehicles) {
      v.group.visible =
        v === this.currentVehicle ||
        v.state.kind === 'policia' ||
        distance2D(this.playerX, this.playerZ, v.state.x, v.state.z) <
          240 * this.drawRangeScale() + 40;
    }
    for (const node of this.npcs) {
      if (node.arrestControlled) continue;
      if (node.jobTag) continue; // controlado pelo sistema de trabalhos
      if (node.gangGroup) continue; // gangue tem IA própria (updateGang)
      if (this.updateNpcDamageState(node, dt)) continue;
      const n = node.state;
      node.wanderTimer -= dt;

      // Police officer riding inside patrol car
      if (n.inVehicleId) {
        const patrolCar = this.vehicles.find((v) => v.state.id === n.inVehicleId);
        if (!patrolCar || patrolCar.state.occupiedByPlayer) {
          n.inVehicleId = null;
          node.rig.group.visible = true;
        } else {
          n.x = patrolCar.state.x;
          n.z = patrolCar.state.z;
          n.yaw = patrolCar.state.yaw;
          // Motorista VISÍVEL sentado no banco (policial/socorrista)
          const cy = Math.cos(patrolCar.state.yaw);
          const sy = Math.sin(patrolCar.state.yaw);
          node.rig.group.visible = true;
          node.rig.group.position.set(
            patrolCar.state.x - 0.42 * cy + 0.25 * sy,
            patrolCar.state.y + 0.42,
            patrolCar.state.z + 0.42 * sy + 0.25 * cy);
          node.rig.group.rotation.y = patrolCar.state.yaw;
          n.actionState = 'sentado';
          const distToCar = distance2D(patrolCar.state.x, patrolCar.state.z, this.playerX, this.playerZ);
          const playerInFavela = Boolean(favelaAt(this.playerX, this.playerZ));
          const playerHigh = this.playerY - groundHeightAt(this.playerX, this.playerZ) > 2.4 ||
            this.playerY - patrolCar.state.y > 3;
          if (
            activePlay && n.role === 'policial' &&
            (shouldPoliceExitVehicle(
              this.profile.wantedStars,
              distToCar,
              false,
              Boolean(this.interiorLocation)
            ) || (this.profile.wantedStars > 0 && (playerInFavela || playerHigh) && distToCar < 48))
          ) {
            this.ejectNpcFromVehicle(node, patrolCar);
            this.showToast(`🚔 ${n.name} abriu a porta, desceu da viatura e vem a pé!`);
            const line = 'Parado! Polícia! Mãos na cabeça!';
            this.voiceSubtitle = { speaker: n.name, text: line };
            this.voiceTimer = 3.6;
          }
          continue;
        }
      }

      // Police / NPC Vehicle Exit Animation
      if (n.exitAnimTimer && n.exitAnimTimer > 0) {
        n.exitAnimTimer = Math.max(0, n.exitAnimTimer - dt);
        const p = 1 - n.exitAnimTimer / 0.75;
        n.x = THREE.MathUtils.lerp(n.x, n.targetX, Math.min(1, dt * 4.5));
        n.z = THREE.MathUtils.lerp(n.z, n.targetZ, Math.min(1, dt * 4.5));
        n.actionState = 'sair_veiculo';
        n.behavior = 'saindo_carro';
        const pose = computeCharacterPose('sair_veiculo', 0, p, false);
        node.rig.group.visible = true;
        node.rig.group.position.set(n.x, groundHeightAt(n.x, n.z), n.z);
        node.rig.group.rotation.y = n.yaw;
        node.rig.bodyGroup.position.y = pose.bodyOffsetY;
        node.rig.bodyGroup.rotation.x = pose.bodyPitch;
        node.rig.bodyGroup.rotation.z = pose.bodyRoll ?? 0;
        node.rig.group.rotation.x = 0;
        node.rig.group.rotation.z = 0;
        node.rig.leftLeg.rotation.x = pose.leftLegX;
        node.rig.rightLeg.rotation.x = pose.rightLegX;
        node.rig.leftArm.rotation.set(pose.leftArmX, 0, 0);
        node.rig.rightArm.rotation.set(pose.rightArmX, 0, 0);
        if (node.rig.leftForeArm !== node.rig.leftArm) node.rig.leftForeArm.rotation.set(0, 0, 0);
        if (node.rig.rightForeArm !== node.rig.rightArm) node.rig.rightForeArm.rotation.set(0, 0, 0);
        node.rig.weaponMesh.visible = false;
        continue;
      }

      const distToPlayer = distance2D(n.x, n.z, this.playerX, this.playerZ);
      if (distToPlayer > 210 * this.drawRangeScale() && n.role !== 'policial') {
        node.rig.group.visible = false;
        continue; // longe some e não gasta física (leve G9)
      }
      // Empurrão (pessoa/carro) com deslize e colisão
      if (node.pushX || node.pushZ) {
        const px = n.x + (node.pushX ?? 0) * dt;
        const pz = n.z + (node.pushZ ?? 0) * dt;
        const resP = resolveBuildingCollisions(px, pz, 0.45);
        const circP = resolveCircleColliders(resP.x, resP.z, 0.45, groundHeightAt(resP.x, resP.z), collidersNear(resP.x, resP.z, 10));
        n.x = circP.x;
        n.z = circP.z;
        node.pushX = (node.pushX ?? 0) * Math.max(0, 1 - dt * 4.5);
        node.pushZ = (node.pushZ ?? 0) * Math.max(0, 1 - dt * 4.5);
        if (Math.abs(node.pushX) < 0.05) node.pushX = 0;
        if (Math.abs(node.pushZ) < 0.05) node.pushZ = 0;
      }
      const cycleVal = (Math.sin(this.elapsedSim * 0.18 + parseInt(n.id.replace('npc_', ''), 10) * 1.7) + 1) * 0.5;
      n.behavior = computeNpcRoutine(n.role, this.profile.wantedStars, distToPlayer, n.fleeing, cycleVal);
      let npcMoving = false;
      const curNpcY = n.y ?? groundHeightAt(n.x, n.z);

      if (node.mode === 'visitante') {
        // Desconhecido no checkpoint do Morro: abordado pela gangue armada
        node.visitorTimer = (node.visitorTimer ?? 0) - dt;
        const phase = node.visitorPhase ?? 0;
        const moveTo = (tx: number, tz: number, spd: number) => {
          const d = distance2D(n.x, n.z, tx, tz);
          if (d < 0.8) return true;
          n.yaw = Math.atan2(tx - n.x, tz - n.z);
          n.x += Math.sin(n.yaw) * spd * dt;
          n.z += Math.cos(n.yaw) * spd * dt;
          n.walkPhase += spd * dt * 2.2;
          npcMoving = true;
          n.actionState = spd > 3 ? 'correr' : 'andar';
          return false;
        };
        if (phase === 0) {
          if (moveTo(190, -7.5, 3.0)) {
            node.visitorPhase = 1; node.visitorTimer = 3.2;
            if (distToPlayer < 42) {
              this.voiceSubtitle = { speaker: 'Rafa do Morro (gangue)', text: 'Para ai! Quem e voce? Veio fazer o que no morro?' };
              this.voiceTimer = 3.4;
            }
          }
        } else if (phase === 1) {
          n.actionState = 'idle'; n.yaw = Math.PI;
          if ((node.visitorTimer ?? 0) <= 0) {
            node.visitorPhase = 2;
            if (distToPlayer < 42) {
              this.voiceSubtitle = { speaker: 'Rafa do Morro (gangue)', text:
                node.visitorKind === 'liberado' ? 'Ta liberado. Passa reto e respeita o morro.'
                : node.visitorKind === 'volta' ? 'Hoje nao. Volta por onde voce veio.'
                : 'Eu falei pra parar! Ninguem entra sem permissao!' };
              this.voiceTimer = 3.4;
            }
          }
        } else if (phase === 2) {
          if (node.visitorKind === 'liberado') {
            if (moveTo(222, -11, 1.8)) { node.visitorPhase = 3; node.visitorTimer = 26; }
          } else if (node.visitorKind === 'volta') {
            if (moveTo(196, 14, 2.6)) { node.visitorPhase = 3; node.visitorTimer = 30; }
          } else {
            // Forca a entrada: gangue atira, ele cai e depois some/respawn
            if (moveTo(190, -30, 5.2) || n.z < -24) {
              node.visitorPhase = 3; node.visitorTimer = 34;
              n.hp = 1;
              this.voiceSubtitle = { speaker: 'Gangue', text: 'Avisado foi! Sem permissao nao entra!' };
              this.voiceTimer = 3.4;
              audioEngine.playShot();
              const guard = this.npcs.find((g) => g.gangGroup === 'morro' && g.state.hp > 0);
              if (guard) {
                guard.rig.weaponMesh.visible = true;
                guard.rig.muzzleFlash.visible = true;
                guard.gangFlash = 0.12;
                const fy = groundHeightAt(guard.state.x, guard.state.z) + 1.35;
                const ty = groundHeightAt(n.x, n.z) + 1.1;
                const len = Math.max(0.5, Math.hypot(n.x - guard.state.x, ty - fy, n.z - guard.state.z));
                const tracer = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, len),
                  new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.95 }));
                tracer.position.set((guard.state.x + n.x) / 2, (fy + ty) / 2, (guard.state.z + n.z) / 2);
                tracer.lookAt(n.x, ty, n.z);
                this.scene.add(tracer);
                this.tracers.push({ mesh: tracer, life: 0.14 });
              }
            }
          }
        } else {
          n.actionState = node.visitorKind === 'forca' ? 'caido' : 'idle';
          if (node.visitorKind === 'forca') node.rig.bodyGroup.rotation.x = -Math.PI / 2.2;
          if ((node.visitorTimer ?? 0) <= 0) {
            node.visitorPhase = 0; n.hp = 60;
            node.rig.bodyGroup.rotation.x = 0;
            n.x = node.homeX ?? 190; n.z = node.homeZ ?? 4;
          }
        }
      } else       if (!n.fleeing && (node.mode === 'sentado' || node.mode === 'celular')) {
        n.walkPhase = 0;
        n.actionState = node.mode === 'sentado' ? 'sentado' : 'celular';
      } else if (!n.fleeing && node.mode === 'conversando' && n.role === 'cidadao') {
        n.walkPhase = 0;
        n.actionState = 'idle';
        n.behavior = 'conversando';
      } else if (activePlay && n.behavior === 'perseguindo' && !this.arrest && this.deathPhase === 'none') {
        // Polícia cerca, manda parar, algema se render e revida se atirar.
        const dx = this.playerX - n.x;
        const dz = this.playerZ - n.z;
        const d = Math.hypot(dx, dz);
        if (this.policeOrderCooldown <= 0 && d < 26) {
          this.policeOrderCooldown = 7;
          const line = 'Parado! Polícia! Mãos na cabeça!';
          this.voiceSubtitle = { speaker: n.name, text: line };
          this.voiceTimer = 3.8;
          audioEngine.speakNpcLine(line, 'policial');
        }
        const officerIndex = Math.abs([...n.id].reduce((a, c) => a + c.charCodeAt(0), 0)) % 4;
        const surroundAngle = this.playerYaw + Math.PI + (officerIndex - 1.5) * 0.72;
        const stopped = !this.currentVehicle && this.lastPlayerSpeed <= 1.15 && !this.isAiming;
        // Cauã dentro de prédio: PM não atravessa parede — cerca a
        // porta e espera ele sair (prisão/algema seguem iguais).
        const doorWait = this.interiorLocation ? doorwayFor(this.interiorLocation) : null;
        const tx = doorWait
          ? doorWait.doorX + doorWait.outX * 3.2
          : stopped ? this.playerX + Math.sin(surroundAngle) * 5.2 : this.playerX;
        const tz = doorWait
          ? doorWait.doorZ + doorWait.outZ * 3.2
          : stopped ? this.playerZ + Math.cos(surroundAngle) * 5.2 : this.playerZ;
        const td = distance2D(n.x, n.z, tx, tz);
        n.yaw = Math.atan2(dx, dz);
        if (td > (stopped ? 0.7 : 2.0)) {
          const spd = this.currentVehicle ? 7.0 : this.profile.wantedStars >= 3 ? 6.9 : 6.25;
          const moveYaw = Math.atan2(tx - n.x, tz - n.z);
          const res = resolveBuildingCollisions(
            n.x + Math.sin(moveYaw) * spd * dt,
            n.z + Math.cos(moveYaw) * spd * dt,
            0.5
          );
          const circ = resolveCircleColliders(res.x, res.z, 0.5, groundHeightAt(res.x, res.z), collidersNear(res.x, res.z, 12));
          n.x = circ.x;
          n.z = circ.z;
          n.walkPhase += spd * dt * 2.15;
          npcMoving = true;
          n.actionState = 'correr';
        } else {
          n.actionState = 'mirar';
        }
        node.policeShootCd = (node.policeShootCd ?? 1.2) - dt;
        const playerThreat = this.isAiming ||
          (this.punchAnimTimer > 0 && !['punho', 'faca'].includes(this.profile.currentWeapon ?? 'pistola'));
        const shouldShoot = d < 34 && !stopped && !this.interiorLocation &&
          (playerThreat || this.profile.wantedStars >= 3);
        if (shouldShoot && node.policeShootCd <= 0) {
          node.policeShootCd = 1.55 + Math.random() * 0.9;
          this.policeShoot(node, d);
        } else if (node.gangFlash && node.gangFlash > 0) {
          node.gangFlash -= dt;
          if (node.gangFlash <= 0) node.rig.muzzleFlash.visible = false;
        }
        if (!this.currentVehicle && d < 2.25 && this.lastPlayerSpeed > 2.2 && node.policeShootCd <= -0.8) {
          node.policeShootCd = 0.7;
          this.hurtPlayer(8, 'Você foi derrubado pela polícia', n.x, n.z);
          this.showToast('🚔 Policial te derrubou! Para e rende-se [X]');
        }
      } else if (!n.fleeing && node.mode === 'rotina' && node.routine?.length) {
        // ROTINA VIVA: calçada → porta (abre) → dentro (espera) →
        // sai pela mesma porta → ponto de ônibus. Colisão igual à
        // do jogador: parede não atravessa, só o vão da porta aberta.
        const wp = node.routine[(node.routineIdx ?? 0) % node.routine.length];
        node.routineDoorId = wp[3];
        const wd = distance2D(n.x, n.z, wp[0], wp[1]);
        if ((node.routineWait ?? 0) > 0) {
          node.routineWait = (node.routineWait ?? 0) - dt;
          n.actionState = wp[4] === 'sentado' ? 'sentado'
            : wp[4] === 'celular' ? 'celular' : 'idle';
          n.behavior = 'conversando';
          if ((node.routineWait ?? 0) <= 0) {
            node.routineIdx = ((node.routineIdx ?? 0) + 1) % node.routine.length;
          }
        } else if (wd < (wp[2] > 0 ? 1.7 : 0.85)) { // ponto de espera: chega perto basta
          if (wp[2] > 0) {
            node.routineWait = wp[2];
            // Espera olhando pra rua/balcão, não pra parede
            n.yaw = Math.atan2(this.playerX - n.x, this.playerZ - n.z);
          } else {
            node.routineIdx = ((node.routineIdx ?? 0) + 1) % node.routine.length;
          }
          n.actionState = 'idle';
        } else {
          const spd = 1.75;
          const moveYaw = Math.atan2(wp[0] - n.x, wp[1] - n.z);
          n.yaw = moveYaw;
          const res = resolveBuildingCollisions(
            n.x + Math.sin(moveYaw) * spd * dt,
            n.z + Math.cos(moveYaw) * spd * dt,
            0.45, undefined, this.openDoorIds, groundHeightAt(n.x, n.z));
          const circ = resolveCircleColliders(res.x, res.z, 0.45,
            groundHeightAt(res.x, res.z), collidersNear(res.x, res.z, 10));
          n.x = circ.x;
          n.z = circ.z;
          n.walkPhase += spd * dt * 2.2;
          npcMoving = true;
          n.actionState = 'andar';
          n.behavior = 'passeando';
          // Encostou em poste/árvore e não anda: desvia e segue a rotina
          const moved = distance2D(n.x, n.z, node.routineLastX ?? n.x, node.routineLastZ ?? n.z);
          node.routineStuck = moved < 0.02 ? (node.routineStuck ?? 0) + dt : 0;
          node.routineLastX = n.x;
          node.routineLastZ = n.z;
          if ((node.routineStuck ?? 0) > 1.6) {
            node.routineStuck = 0;
            n.x += Math.cos(moveYaw) * 1.1;
            n.z -= Math.sin(moveYaw) * 1.1;
          }
        }
      } else if (!n.fleeing && node.mode === 'favela_andando' && node.gangPatrol?.length) {
        // Morador andando pela favela (beco/escadaria/rua), pés no
        // chão e sem atravessar parede (colisão igual jogador).
        if (node.talkCd && node.talkCd > 0) node.talkCd -= dt;
        const playerFavela = favelaAt(this.playerX, this.playerZ);
        const sameFavela = Boolean(playerFavela) && distToPlayer < 60;
        const weaponOut = !['punho', undefined].includes(this.profile.currentWeapon) &&
          (this.isAiming || this.punchAnimTimer > 0);
        const suspicious = sameFavela && distToPlayer < 10 &&
          (weaponOut || this.profile.wantedStars > 0 ||
           (this.lastPlayerSpeed > 4.5 && distToPlayer < 6));
        if (suspicious) {
          n.yaw = Math.atan2(this.playerX - n.x, this.playerZ - n.z);
          n.actionState = 'idle';
          n.behavior = 'conversando';
          if ((node.talkCd ?? 0) <= 0 && activePlay) {
            node.talkCd = 18;
            const line = weaponOut
              ? 'Guarda essa arma aí, mano. Aqui é comunidade.'
              : this.profile.wantedStars > 0
              ? 'E aí, tá procurando quem? Não arruma problema aqui.'
              : 'Ôpa, devagar aí. Tá procurando quem?';
            this.voiceSubtitle = { speaker: n.name, text: line };
            this.voiceTimer = 3.6;
            audioEngine.speakNpcLine(line, 'cidadao');
          }
        } else {
          if (sameFavela && distToPlayer < 5 && (node.talkCd ?? 0) <= 0 && activePlay &&
              !weaponOut && this.profile.wantedStars === 0) {
            node.talkCd = 22;
            const line = 'E aí, morador? Tá tranquilo aqui na comunidade.';
            this.voiceSubtitle = { speaker: n.name, text: line };
            this.voiceTimer = 3.2;
          }
          const wp = node.gangPatrol[(node.gangPatrolIdx ?? 0) % node.gangPatrol.length];
          const wd = distance2D(n.x, n.z, wp[0], wp[1]);
          if (wd < 1.1) {
            node.gangPatrolIdx = ((node.gangPatrolIdx ?? 0) + 1) % node.gangPatrol.length;
            n.actionState = 'idle';
          } else {
            const spd = 1.65;
            const moveYaw = Math.atan2(wp[0] - n.x, wp[1] - n.z);
            n.yaw = moveYaw;
            const nx2 = n.x + Math.sin(moveYaw) * spd * dt;
            const nz2 = n.z + Math.cos(moveYaw) * spd * dt;
            if (canStepTo(groundHeightAt(n.x, n.z), nx2, nz2, 0.62)) {
              const res = resolveBuildingCollisions(nx2, nz2, 0.45, undefined, undefined,
                groundHeightAt(nx2, nz2));
              const circ = resolveCircleColliders(res.x, res.z, 0.45,
                groundHeightAt(res.x, res.z), collidersNear(res.x, res.z, 10));
              n.x = circ.x;
              n.z = circ.z;
            } else {
              node.gangPatrolIdx = ((node.gangPatrolIdx ?? 0) + 1) % node.gangPatrol.length;
            }
            n.walkPhase += spd * dt * 2.2;
            npcMoving = true;
            n.actionState = 'andar';
          }
        }
      } else if (n.role === 'comerciante') {
        n.walkPhase = 0;
        n.actionState = 'idle';
      } else if (n.behavior === 'conversando') {
        n.walkPhase = 0;
        n.actionState = 'idle';
      } else {
        if (node.wanderTimer <= 0) {
          node.wanderTimer = 2.5 + Math.random() * 3.5;
          if (n.behavior === 'comprando') {
            const shops = WORLD_LOCATIONS.filter((l) => l.shopType);
            const targetShop = shops[Math.floor(Math.random() * shops.length)];
            n.targetX = targetShop.interactX;
            n.targetZ = targetShop.interactZ;
            n.yaw = Math.atan2(n.targetX - n.x, n.targetZ - n.z);
          } else if (n.behavior === 'patrulhando') {
            n.targetX = (Math.random() - 0.5) * 110;
            n.targetZ = (Math.random() - 0.5) * 90;
            n.yaw = Math.atan2(n.targetX - n.x, n.targetZ - n.z);
          } else {
            n.yaw += (Math.random() - 0.5) * 2.2;
          }
          if (n.fleeing && distToPlayer > 35) {
            n.fleeing = false;
          }
        }
        const spd = n.behavior === 'assustado' ? 6.2 : n.behavior === 'patrulhando' ? 2.3 : 1.7;
        // Rotina: volta pra perto de casa (calçada/bairro), não some no mapa
        if (node.homeX !== undefined && distance2D(n.x, n.z, node.homeX, node.homeZ ?? n.z) > 55) {
          n.yaw = Math.atan2(node.homeX - n.x, (node.homeZ ?? n.z) - n.z);
        }
        const res = resolveBuildingCollisions(
          n.x + Math.sin(n.yaw) * spd * dt,
          n.z + Math.cos(n.yaw) * spd * dt,
          0.45
        );
        const circ = resolveCircleColliders(res.x, res.z, 0.45, groundHeightAt(res.x, res.z), collidersNear(res.x, res.z, 12));
        if (res.collided || circ.collided) n.yaw += Math.PI * 0.7;
        n.x = circ.x;
        n.z = circ.z;
        n.walkPhase += spd * dt * 2.2;
        npcMoving = true;
        n.actionState = n.behavior === 'assustado' ? 'correr' : 'andar';

      }

      const targetGround = groundHeightAt(n.x, n.z);
      n.y = curNpcY > targetGround ? Math.max(targetGround, curNpcY - 9.5 * dt) : targetGround;

      setRigAction(node.rig.animator, n.actionState, npcMoving ? 1.15 : 1);
      const pose = computeCharacterPose(n.actionState, n.walkPhase, this.elapsedSim, npcMoving);
      node.rig.group.visible = true;
      node.rig.group.position.set(n.x, n.y, n.z);
      node.rig.group.rotation.y = n.yaw;
      node.rig.group.rotation.x = 0;
      node.rig.group.rotation.z = 0;
      node.rig.bodyGroup.position.y = pose.bodyOffsetY;
      // Caido (visitante forcou o checkpoint): deitado de verdade
      node.rig.bodyGroup.rotation.x =
        n.actionState === 'caido' ? -Math.PI / 2.2 : pose.bodyPitch;
      node.rig.bodyGroup.rotation.z = pose.bodyRoll ?? 0;
      node.rig.leftLeg.rotation.x = pose.leftLegX;
      node.rig.rightLeg.rotation.x = pose.rightLegX;
      node.rig.leftArm.rotation.set(
        n.behavior === 'conversando' ? Math.sin(this.elapsedSim * 4) * 0.25 : pose.leftArmX,
        0, pose.leftArmZ ?? 0);
      node.rig.rightArm.rotation.set(
        n.behavior === 'conversando' ? -Math.sin(this.elapsedSim * 4) * 0.25 : pose.rightArmX,
        0, pose.rightArmZ ?? 0);
      if (node.rig.leftForeArm !== node.rig.leftArm) {
        node.rig.leftForeArm.rotation.set(pose.leftForeArmX ?? 0, 0, pose.leftForeArmZ ?? 0);
      }
      if (node.rig.rightForeArm !== node.rig.rightArm) {
        node.rig.rightForeArm.rotation.set(pose.rightForeArmX ?? 0, 0, pose.rightForeArmZ ?? 0);
      }
      // Policia perseguindo: pistola visivel numa mao so, mesmo correndo
      node.rig.weaponMesh.visible =
        pose.showWeapon || (n.role === 'policial' && n.behavior === 'perseguindo');
      if (node.rig.weaponMesh.visible) {
        poseWeaponGrip(
          node.rig,
          n.actionState === 'mirar' || n.actionState === 'atirar' ? 'mirar' : 'carregar',
          n.walkPhase
        );
      }
    }
  }

  /** Provoca um grupo da gangue: todos reagem juntos, moradores fogem. */
  private provokeGang(group: string): void {
    const wasAggro = (this.gangAggro[group] ?? 0) > 0;
    this.gangAggro[group] = 16;
    if (!wasAggro) {
      this.showToast(group === 'morro'
        ? '🔫 A gangue do Morro reagiu!'
        : '🔫 A gangue da Feira reagiu!');
      this.voiceSubtitle = { speaker: 'Gangue', text: 'Atirou na gente?! Pega ele!' };
      this.voiceTimer = 3.5;
      for (const n of this.npcs) {
        if (!n.gangGroup && n.state.role === 'cidadao' &&
            distance2D(n.state.x, n.state.z, this.playerX, this.playerZ) < 32) {
          n.state.fleeing = true;
        }
      }
    }
  }

  private damageGangMember(node: NpcRenderNode, dmg: number): void {
    if (node.state.hp <= 0) return;
    node.hitFlash = 0.22;
    this.bloodBurst(node.state.x, groundHeightAt(node.state.x, node.state.z) + 1.15, node.state.z,
      Math.min(1, dmg / 45));
    node.state.hp -= dmg;
    node.state.fleeing = false;
    if (node.gangGroup) this.provokeGang(node.gangGroup);
    if (node.state.hp <= 0) {
      node.gangDeadTimer = 0;
      node.rig.weaponMesh.visible = false;
      node.rig.muzzleFlash.visible = false;
      // Drop: dinheiro + munição no chão pra pegar andando por cima
      const y = groundHeightAt(node.state.x, node.state.z);
      const dropGroup = new THREE.Group();
      const cashMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.55, 0.16, 0.36),
        new THREE.MeshStandardMaterial({ color: '#22c55e', emissive: '#14532d', emissiveIntensity: 0.7 })
      );
      const ammoMesh = new THREE.Mesh(
        new THREE.BoxGeometry(0.4, 0.22, 0.28),
        new THREE.MeshStandardMaterial({ color: '#b45309', emissive: '#78350f', emissiveIntensity: 0.6 })
      );
      ammoMesh.position.set(0.55, 0, 0.2);
      dropGroup.add(cashMesh, ammoMesh);
      // A arma dele cai no chao, reconhecivel (pegar = ganha a arma)
      const dropWeapon = node.state.weaponKind ?? 'pistola';
      const weaponDisp = createWeaponDisplay(dropWeapon, 1.15);
      weaponDisp.position.set(-0.15, 0.18, -0.35);
      dropGroup.add(weaponDisp);
      dropGroup.position.set(node.state.x, y + 0.55, node.state.z);
      this.scene.add(dropGroup);
      this.drops.push({
        group: dropGroup, x: node.state.x, y, z: node.state.z,
        cash: 80 + Math.round(Math.random() * 140),
        ammo: 12 + Math.round(Math.random() * 12),
        phase: Math.random() * 6,
        weapon: dropWeapon,
      });
      this.addCrime(2, '🚔 Matou! A PM foi acionada!');
      this.showToast(`💀 ${node.state.name} caiu! Pegue o dinheiro e a munição`);
      this.emitHud();
    }
  }

  private gangShoot(node: NpcRenderNode, dist: number): void {
    const n = node.state;
    const fromY = groundHeightAt(n.x, n.z) + 1.35;
    const fromX = n.x + Math.sin(n.yaw) * 0.55;
    const fromZ = n.z + Math.cos(n.yaw) * 0.55;
    // Traçante até perto do jogador (ou até a parede que bloqueia)
    const blocked = bulletBlocked(fromX, fromZ, this.playerX, this.playerZ, (fromY + this.playerY) / 2 + 0.7);
    const spread = blocked ? 0 : (Math.random() - 0.5) * 1.6;
    const toX = blocked ? (fromX + this.playerX) / 2 : this.playerX + spread;
    const toZ = blocked ? (fromZ + this.playerZ) / 2 : this.playerZ + spread * 0.6;
    const toY = this.playerY + 1.25 + (Math.random() - 0.5) * 0.5;
    const len = Math.max(0.5, Math.hypot(toX - fromX, toY - fromY, toZ - fromZ));
    const tracer = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.05, len),
      new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.95 })
    );
    tracer.position.set((fromX + toX) / 2, (fromY + toY) / 2, (fromZ + toZ) / 2);
    tracer.lookAt(toX, toY, toZ);
    this.scene.add(tracer);
    this.tracers.push({ mesh: tracer, life: 0.09 });
    node.rig.muzzleFlash.visible = true;
    node.gangFlash = 0.06;
    if (!audioEngine.playSample('tiro', Math.max(0.15, 0.9 - dist / 70))) {
      audioEngine.playShot();
    }
    if (blocked || this.currentVehicle?.state.kind === 'helicoptero' || this.currentVehicle?.state.kind === 'aviao') return;
    const movingFast = this.isSprintingToggle || (this.currentVehicle && Math.abs(this.currentVehicle.state.speed) > 9);
    const hitChance = THREE.MathUtils.clamp(
      0.52 - dist * 0.011 - (movingFast ? 0.18 : 0) - (this.isCrouching ? 0.14 : 0),
      0.08, 0.52
    );
    if (Math.random() < hitChance) {
      const dmg = isLongWeapon(n.weaponKind) ? 4 : 3;
      if (this.currentVehicle) {
        this.currentVehicle.state.health = Math.max(0, (this.currentVehicle.state.health ?? 100) - dmg * 1.6);
        this.hurtPlayer(Math.ceil(dmg / 2), 'Você foi baleado pela gangue', n.x, n.z);
      } else {
        this.hurtPlayer(dmg, 'Você foi baleado pela gangue', n.x, n.z);
      }
      this.trauma = Math.min(1, this.trauma + 0.24);
      this.emitHud();
    }
  }

  /**
   * Gangues armadas: guarda/patrulha tranquila (jogador desarmado só
   * recebe aviso), combate justo quando provocado. Só perto do jogador.
   */
  /**
   * Confronto gangue × polícia (v2.7): gangue atira em policial que
   * entra na favela, policial revida buscando posição, morador
   * desarmado foge. Teto de atiradores (3 gangue + 2 polícia),
   * sem loop infinito: acalma quando a polícia sai/morre.
   */
  private updateGangPoliceCombat(dt: number): void {
    this.gangPoliceCd -= dt;
    const officers = this.npcs.filter((n) =>
      n.state.role === 'policial' && n.state.hp > 0 && !n.state.inVehicleId);
    if (!officers.length) return;
    const shoot = (from: NpcRenderNode, to: NpcRenderNode, dmg: number) => {
      const a = from.state;
      const b = to.state;
      a.yaw = Math.atan2(b.x - a.x, b.z - a.z);
      a.actionState = 'atirar';
      from.rig.weaponMesh.visible = true;
      from.rig.muzzleFlash.visible = true;
      from.gangFlash = 0.09;
      const fy = groundHeightAt(a.x, a.z) + 1.38;
      const ty = groundHeightAt(b.x, b.z) + 1.15;
      const len = Math.max(0.5, Math.hypot(b.x - a.x, ty - fy, b.z - a.z));
      const tracer = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, len),
        new THREE.MeshBasicMaterial({ color: '#fde047', transparent: true, opacity: 0.95 }));
      tracer.position.set((a.x + b.x) / 2, (fy + ty) / 2, (a.z + b.z) / 2);
      tracer.lookAt(b.x, ty, b.z);
      this.scene.add(tracer);
      this.tracers.push({ mesh: tracer, life: 0.11 });
      audioEngine.playShot();
      if (Math.random() < 0.55) this.damageNpc(to, dmg, a.x, a.z);
    };
    let gangShooters = 0;
    for (const node of this.npcs) {
      if (!node.gangGroup || node.state.hp <= 0 || gangShooters >= 3) continue;
      const officer = officers
        .map((o) => ({ o, d: distance2D(o.state.x, o.state.z, node.state.x, node.state.z) }))
        .filter(({ o, d }) => d < 42 && (favelaAt(o.state.x, o.state.z) ||
          (this.gangAggro[node.gangGroup!] ?? 0) > 0))
        .sort((a, b) => a.d - b.d)[0];
      if (!officer) continue;
      this.gangAggro[node.gangGroup] = Math.max(this.gangAggro[node.gangGroup] ?? 0, 10);
      node.gangShootCd = (node.gangShootCd ?? 1) - dt;
      if (node.gangShootCd <= 0) {
        node.gangShootCd = 1.3 + Math.random() * 1.1;
        gangShooters += 1;
        shoot(node, officer.o, 6 + Math.random() * 6);
        // Morador comum perto foge/se abaixa (não atira)
        for (const r of this.npcs) {
          if (r.gangGroup || r.state.role === 'policial' || r.state.hp <= 0) continue;
          if (distance2D(r.state.x, r.state.z, node.state.x, node.state.z) < 26) {
            r.state.fleeing = true;
          }
        }
        if (this.gangPoliceCd <= 0 &&
            distance2D(this.playerX, this.playerZ, node.state.x, node.state.z) < 70) {
          this.gangPoliceCd = 14;
          this.voiceSubtitle = { speaker: node.state.name, text: 'Polícia na favela! Sai daqui, polícia!' };
          this.voiceTimer = 3.4;
          this.showToast('🔫 Confronto na favela: gangue × polícia!');
        }
      }
    }
    let policeShooters = 0;
    for (const officer of officers) {
      if (policeShooters >= 2) break;
      const target = this.npcs
        .filter((n) => n.gangGroup && n.state.hp > 0 &&
          (this.gangAggro[n.gangGroup] ?? 0) > 0)
        .map((n) => ({ n, d: distance2D(n.state.x, n.state.z, officer.state.x, officer.state.z) }))
        .filter(({ d }) => d < 42)
        .sort((a, b) => a.d - b.d)[0];
      if (!target) continue;
      officer.policeShootCd = (officer.policeShootCd ?? 1) - dt;
      if (officer.policeShootCd <= 0) {
        officer.policeShootCd = 1.5 + Math.random();
        policeShooters += 1;
        shoot(officer, target.n, 11 + Math.random() * 9);
      }
    }
  }

  private updateGang(dt: number, activePlay: boolean): void {
    // Mirar num membro de perto provoca depois de um aviso
    let aimingAtGang: string | null = null;
    for (const group of Object.keys(this.gangAggro)) {
      if (this.gangAggro[group] > 0) this.gangAggro[group] -= dt;
    }
    const shooters = new Set(
      this.npcs.filter((n) => n.gangGroup && n.state.hp > 0)
        .sort((a, b) => distance2D(a.state.x, a.state.z, this.playerX, this.playerZ) -
          distance2D(b.state.x, b.state.z, this.playerX, this.playerZ))
        .slice(0, 3)
    );
    for (const node of this.npcs) {
      if (!node.gangGroup) continue;
      const n = node.state;
      const dist = distance2D(n.x, n.z, this.playerX, this.playerZ);
      if (node.gangFlash && node.gangFlash > 0) {
        node.gangFlash -= dt;
        if (node.gangFlash <= 0) node.rig.muzzleFlash.visible = false;
      }
      if (node.gangWarnCd && node.gangWarnCd > 0) node.gangWarnCd -= dt;

      // Morto: caído no chão, respawn depois ou quando o jogador sai da área
      if (node.hitFlash && node.hitFlash > 0) {
        node.hitFlash -= dt;
        node.rig.group.scale.setScalar((node.scale ?? 1) * 1.035);
      } else node.rig.group.scale.setScalar(node.scale ?? 1);
      if (n.hp <= 0) {
        n.behavior = 'morto';
        n.actionState = 'morto';
        node.gangDeadTimer = (node.gangDeadTimer ?? 0) + dt;
        node.rig.group.visible = dist < 200;
        node.rig.group.position.set(n.x, groundHeightAt(n.x, n.z) + 0.25, n.z);
        node.rig.bodyGroup.rotation.x = Math.max(-Math.PI / 2, node.rig.bodyGroup.rotation.x - dt * 5);
        setRigAction(node.rig.animator, 'caido');
        if (node.gangDeadTimer > 45 || (dist > 155 && node.gangDeadTimer > 8)) {
          n.hp = isLongWeapon(n.weaponKind) ? 115 : 90;
          n.x = node.gangPostX ?? n.x;
          n.z = node.gangPostZ ?? n.z;
          node.gangDeadTimer = 0;
          node.rig.bodyGroup.rotation.x = 0;
          node.rig.weaponMesh.visible = true;
        }
        continue;
      }
      if (dist > 190 * this.drawRangeScale()) {
        node.rig.group.visible = false;
        continue; // longe não gasta IA nem mixer (leve no Moto G9)
      }
      node.rig.group.visible = true;
      const aggro = activePlay && (this.gangAggro[node.gangGroup] ?? 0) > 0;
      let moving = false;
      let speed = 0;

      if (aggro && dist < 70) {
        const dx = this.playerX - n.x;
        const dz = this.playerZ - n.z;
        n.yaw = Math.atan2(dx, dz);
        const wantRange = isLongWeapon(n.weaponKind) ? 19 : 13;
        node.gangReposition = (node.gangReposition ?? 0) - dt;
        if (node.gangReposition <= 0) {
          node.gangReposition = 1.6 + Math.random() * 1.8;
          node.gangStrafe = Math.random() < 0.5 ? -1 : 1;
        }
        let mx = 0;
        let mz = 0;
        if (dist > wantRange + 3) { mx = dx / dist; mz = dz / dist; }
        else if (dist < wantRange - 5) { mx = -dx / dist; mz = -dz / dist; }
        // Reposiciona de lado (busca posição, não fica parado de alvo)
        mx += (-dz / Math.max(1, dist)) * (node.gangStrafe ?? 1) * 0.55;
        mz += (dx / Math.max(1, dist)) * (node.gangStrafe ?? 1) * 0.55;
        const mLen = Math.hypot(mx, mz);
        if (mLen > 0.25) {
          speed = dist > wantRange + 8 ? 5.2 : 3.4;
          const nx = n.x + (mx / mLen) * speed * dt;
          const nz = n.z + (mz / mLen) * speed * dt;
          const res = resolveBuildingCollisions(nx, nz, 0.45, undefined, undefined, groundHeightAt(nx, nz));
          const circ = resolveCircleColliders(res.x, res.z, 0.45, groundHeightAt(res.x, res.z), collidersNear(res.x, res.z, 10));
          n.x = circ.x;
          n.z = circ.z;
          moving = true;
        }
        n.actionState = moving && speed > 4 ? 'correr' : 'mirar';
        // Tiro com cadência justa (pistola espaçado, fuzil em rajada curta)
        node.gangShootCd = (node.gangShootCd ?? 1) - dt;
        if (shooters.has(node) && dist < 40 && node.gangShootCd <= 0 && this.screen === 'playing') {
          this.gangShoot(node, dist);
          if (n.weaponKind === 'rifle' || n.weaponKind === 'smg') {
            node.gangBurst = (node.gangBurst ?? 0) + 1;
            if (node.gangBurst >= 3) {
              node.gangBurst = 0;
              node.gangShootCd = 2.2 + Math.random() * 1.2;
            } else {
              node.gangShootCd = 0.14;
            }
          } else {
            node.gangShootCd = 1.9 + Math.random() * 1.1;
          }
        }
      } else {
        // Tranquilo: patrulha entre pontos ou guarda o posto olhando em volta
        if (node.gangPatrol && node.gangPatrol.length > 1 && dist < 120) {
          const [tx, tz] = node.gangPatrol[node.gangPatrolIdx ?? 0];
          const d = distance2D(n.x, n.z, tx, tz);
          if (d < 1.4) {
            node.gangPatrolIdx = ((node.gangPatrolIdx ?? 0) + 1) % node.gangPatrol.length;
            node.wanderTimer = 2 + Math.random() * 2.5;
          } else if (node.wanderTimer <= 0) {
            n.yaw = Math.atan2(tx - n.x, tz - n.z);
            speed = 1.7;
            const nx = n.x + Math.sin(n.yaw) * speed * dt;
            const nz = n.z + Math.cos(n.yaw) * speed * dt;
            const res = resolveBuildingCollisions(nx, nz, 0.45, undefined, undefined, groundHeightAt(nx, nz));
            const circ = resolveCircleColliders(res.x, res.z, 0.45, groundHeightAt(res.x, res.z), collidersNear(res.x, res.z, 10));
            n.x = circ.x;
            n.z = circ.z;
            moving = true;
          } else {
            node.wanderTimer -= dt;
          }
        }
        n.actionState = moving ? 'andar' : 'idle';
        if (dist < 11 && activePlay) {
          // Jogador perto desarmado: encara e avisa, não mata na hora
          n.yaw = Math.atan2(this.playerX - n.x, this.playerZ - n.z);
          if ((node.gangWarnCd ?? 0) <= 0 && !this.isAiming) {
            node.gangWarnCd = 45;
            const line = n.voiceLines[Math.floor(Math.random() * n.voiceLines.length)];
            this.voiceSubtitle = { speaker: n.name, text: line };
            this.voiceTimer = 3.6;
          }
        } else if (!moving) {
          n.yaw += Math.sin(this.elapsedSim * 0.35 + (node.gangPostX ?? 0)) * dt * 0.35;
        }
        if (this.isAiming && dist < 23 && activePlay) {
          const fx = Math.sin(this.playerYaw);
          const fz = Math.cos(this.playerYaw);
          const dot = ((n.x - this.playerX) * fx + (n.z - this.playerZ) * fz) / Math.max(1, dist);
          if (dot > 0.86) aimingAtGang = node.gangGroup;
        }
      }

      if (moving) n.walkPhase += speed * dt * 2.2;
      const groundY = groundHeightAt(n.x, n.z);
      n.y = groundY;
      setRigAction(node.rig.animator, n.actionState, moving ? 1.1 : 1);
      const pose = computeCharacterPose(n.actionState, n.walkPhase, this.elapsedSim, moving);
      node.rig.group.position.set(n.x, groundY, n.z);
      node.rig.group.rotation.y = n.yaw;
      node.rig.group.rotation.x = 0;
      node.rig.group.rotation.z = 0;
      node.rig.bodyGroup.position.y = pose.bodyOffsetY;
      node.rig.bodyGroup.rotation.x = pose.bodyPitch;
      node.rig.bodyGroup.rotation.z = pose.bodyRoll ?? 0;
      node.rig.leftLeg.rotation.x = pose.leftLegX;
      node.rig.rightLeg.rotation.x = pose.rightLegX;
      node.rig.leftArm.rotation.set(pose.leftArmX, 0, pose.leftArmZ ?? 0);
      node.rig.rightArm.rotation.set(pose.rightArmX, 0, pose.rightArmZ ?? 0);
      node.rig.leftForeArm.rotation.set(0, 0, 0);
      node.rig.rightForeArm.rotation.set(0, 0, 0);
      node.rig.weaponMesh.visible = true; // arma sempre visível na mão
      // Arma longa nas DUAS mãos (parado/patrulha/combate); pistola numa só
      poseWeaponGrip(
        node.rig,
        n.actionState === 'mirar' ? ((node.gangFlash ?? 0) > 0 ? 'atirar' : 'mirar') : 'carregar',
        n.walkPhase
      );
    }

    if (aimingAtGang) {
      this.gangAimTimer += dt;
      if (this.gangAimTimer > 0.35 && this.gangAimTimer - dt <= 0.35) {
        this.voiceSubtitle = { speaker: 'Gangue', text: 'Abaixa essa arma, morador!' };
        this.voiceTimer = 2.5;
      }
      if (this.gangAimTimer > 1.25) {
        this.gangAimTimer = 0;
        this.provokeGang(aimingAtGang);
      }
    } else {
      this.gangAimTimer = Math.max(0, this.gangAimTimer - dt * 2);
    }

    // Traçantes somem rápido
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i];
      t.life -= dt;
      (t.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, t.life / 0.09) * 0.95;
      if (t.life <= 0) {
        this.scene.remove(t.mesh);
        t.mesh.geometry.dispose();
        (t.mesh.material as THREE.Material).dispose();
        this.tracers.splice(i, 1);
      }
    }
    // Drops: flutuam e são pegos andando por cima
    for (let i = this.drops.length - 1; i >= 0; i--) {
      const d = this.drops[i];
      d.group.position.y = d.y + 0.55 + Math.sin(this.elapsedSim * 3.2 + d.phase) * 0.14;
      d.group.rotation.y += dt * 2.4;
      if (!this.currentVehicle &&
          distance2D(d.x, d.z, this.playerX, this.playerZ) < 1.7 &&
          Math.abs(this.playerY - d.y) < 2.6) {
        this.profile.cash += d.cash;
        this.profile.ammo += d.ammo;
        this.profile.totalEarned = (this.profile.totalEarned ?? 0) + d.cash;
        let weaponMsg = '';
        if (d.weapon && !(this.profile.weapons ?? ['pistola']).includes(d.weapon)) {
          this.profile.weapons = [...(this.profile.weapons ?? ['pistola']), d.weapon];
          weaponMsg = ` · 🔫 pegou ${weaponDef(d.weapon).name}!`;
        }
        this.saveProfile();
        audioEngine.playCash();
        this.showToast(`💰 +R$ ${d.cash} · +${d.ammo} munição${weaponMsg}`);
        this.scene.remove(d.group);
        this.drops.splice(i, 1);
        this.emitHud();
      }
    }
  }

  private updateBullets(dt: number): void {
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const dmg = this.bullets[i].dmg;
      const b = this.bullets[i];
      b.life -= dt;
      const prevX = b.mesh.position.x;
      const prevZ = b.mesh.position.z;
      b.mesh.position.x += b.vx * dt;
      b.mesh.position.z += b.vz * dt;

      // Tiro bate em parede/árvore/prédio e para (não atravessa)
      let hit = bulletBlocked(prevX, prevZ, b.mesh.position.x, b.mesh.position.z, b.mesh.position.y);
      if (!hit) {
        for (const v of this.vehicles) {
          if (v === this.currentVehicle) continue;
          if (distance2D(b.mesh.position.x, b.mesh.position.z, v.state.x, v.state.z) < 1.7 &&
              Math.abs(b.mesh.position.y - v.state.y) < 2.2) {
            hit = true;
            v.state.health = Math.max(0, (v.state.health ?? 100) - dmg * 0.6);
            this.applyVehicleDamageVisual(v);
            if (v.state.kind === 'policia') this.addCrime(3, '🚔 Atirou na viatura!');
            if ((v.state.health ?? 100) <= 0) this.explodeVehicle(v);
            this.crashFxBurst(b.mesh.position.x, b.mesh.position.y, b.mesh.position.z, 0.25);
            break;
          }
        }
      }
      if (!hit) {
        for (const n of this.npcs) {
          if (
            n.state.hp > 0 &&
            distance2D(b.mesh.position.x, b.mesh.position.z, n.state.x, n.state.z) < 0.85 &&
            Math.abs(b.mesh.position.y - (groundHeightAt(n.state.x, n.state.z) + 1.1)) < 1.6
          ) {
            hit = true;
            this.damageNpc(n, dmg, this.playerX, this.playerZ, { byPlayer: true });
            break;
          }
        }
      }

      // Tiro na água: respingo onde acerta a superfície
      if (!hit) {
        const w = waterAt(b.mesh.position.x, b.mesh.position.z);
        if (w.surfaceY !== null && b.mesh.position.y <= w.surfaceY + 0.25) {
          hit = true;
          this.splashBurst(b.mesh.position.x, w.surfaceY + 0.12, b.mesh.position.z);
        }
      }
      if (hit || b.life <= 0) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        (b.mesh.material as THREE.Material).dispose();
        this.bullets.splice(i, 1);
      }
    }
  }

  private updateBeacons(dt: number): void {
    if (this.activeMission && this.activeMission.steps[this.activeMissionStepIndex]) {
      const step = this.activeMission.steps[this.activeMissionStepIndex];
      this.missionBeacon.visible = true;
      this.missionBeacon.position.set(step.targetX, groundHeightAt(step.targetX, step.targetZ), step.targetZ);
      this.missionBeacon.rotation.y += dt * 1.4;
    } else {
      this.missionBeacon.visible = false;
    }

    if (this.gpsTarget && this.gpsBeacon.visible) {
      this.gpsBeacon.rotation.y -= dt * 1.6;
    }
  }

  private updateCamera(dt: number): void {
    const isVeh = Boolean(this.currentVehicle);
    const isAir =
      this.currentVehicle?.state.kind === 'helicoptero' ||
      this.currentVehicle?.state.kind === 'aviao';
    const isInt = Boolean(this.interiorLocation);

    const dist = this.deathPhase !== 'none' ? 6.9 + Math.min(7.5, this.deathTimer * 2.2) : this.arrest?.phase === 'drive' ? 8.4 : isInt ? (this.arrest?.phase === 'cell' || this.arrest?.phase === 'release_gate' ? 2.9 : 4.2) : this.arrest ? 7.8 : isAir ? 16.5 : isVeh ? 11 : this.isAiming ? 4.4 : 6.9;
    const height = this.deathPhase !== 'none' ? 3.2 + Math.min(4.5, this.deathTimer * 1.25) : isInt ? 2.3 : this.arrest ? 3.4 : isAir ? 5.8 : isVeh ? 4.0 : this.isCrouching ? 2.3 : this.isAiming ? 2.4 : 2.95;

    // Prisão é cena visível: câmera de lado mostra mãos, policial atrás,
    // algema, escolta e banco de trás sem esconder um atrás do outro.
    if (this.arrest) {
      const phase = this.arrest.phase;
      const desiredYaw = phase === 'drive' || phase === 'enter_car' || phase === 'escort_car'
        ? this.arrest.vehicle.state.yaw + Math.PI * 0.82
        : phase === 'cell'
          ? this.playerYaw + 0.35
          : this.playerYaw + Math.PI * 0.72;
      let diff = desiredYaw - this.camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.camYaw += diff * Math.min(1, dt * 2.4);
      this.camPitch += (0.24 - this.camPitch) * Math.min(1, dt * 2.4);
    }

    // Visão fixa atrás do personagem/veículo; o jogador move arrastando.
    // Ao andar/dirigir (e sem arrastar), a câmera volta suave pra trás.
    const behindYaw = this.playerYaw + Math.PI;
    const movingNow = isVeh
      ? Math.abs(this.currentVehicle!.state.speed) > 1.2
      : Math.hypot(this.virtualMoveX, this.virtualMoveZ) > 0.12 ||
        Math.hypot(this.gamepadMoveX, this.gamepadMoveZ) > 0.12 ||
        this.keys.has('KeyW') ||
        this.keys.has('KeyA') ||
        this.keys.has('KeyS') ||
        this.keys.has('KeyD') ||
        this.keys.has('ArrowUp') ||
        this.keys.has('ArrowDown') ||
        this.keys.has('ArrowLeft') ||
        this.keys.has('ArrowRight');
    const recentlyDragged = this.elapsedSim - this.lastCamDragAt < 1.1;
    if (this.camCentering || (movingNow && !recentlyDragged && !this.camDrag)) {
      let diff = behindYaw - this.camYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const rate = this.camCentering ? 7 : isVeh ? 2.4 : 1.7;
      this.camYaw += diff * Math.min(1, dt * rate);
      this.camPitch += (0.28 - this.camPitch) * Math.min(1, dt * (this.camCentering ? 7 : 1.2));
      if (Math.abs(diff) < 0.01) this.camCentering = false;
    }

    _forward.set(Math.sin(this.camYaw), 0, Math.cos(this.camYaw));

    const shoulderOffset = !isVeh && !isInt && this.isAiming ? 0.72 : 0;
    const rightX = Math.cos(this.camYaw);
    const rightZ = -Math.sin(this.camYaw);

    // Colisao da camera: encurta se for entrar em predio/casinha/muro
    // (video: camera dentro de parede/telhado da favela)
    let camDist = dist;
    if (!isInt) {
      const camYAt = (d: number) => this.playerY + height + this.camPitch * 3.4;
      for (let d = dist; d >= 1.6; d -= 0.45) {
        const cx = this.playerX + _forward.x * d + rightX * shoulderOffset;
        const cz = this.playerZ + _forward.z * d + rightZ * shoulderOffset;
        const cy = camYAt(d);
        const inTower = Math.abs(cx - 96) < 2.85 && Math.abs(cz + 60) < 2.85 && cy < 11.4;
        const inBuilding = inTower || WORLD_LOCATIONS.some(
          (loc) =>
            loc.id !== 'aeroporto' && loc.id !== 'morro_esperanca' &&
            Math.abs(cx - loc.x) < loc.width / 2 + 0.35 &&
            Math.abs(cz - loc.z) < loc.depth / 2 + 0.35 &&
            cy < groundHeightAt(loc.x, loc.z) + loc.height + 0.4
        );
        const inHouse = cx > 100 && cx < 280 && cz > -140 && cz < 0 && FAVELA_HOUSES.some(
          (h) => Math.abs(cx - h.x) < h.w / 2 + 0.35 && Math.abs(cz - h.z) < h.d / 2 + 0.35 &&
            cy < h.baseY + h.h + 0.45
        );
        const underGround = cy < groundHeightAt(cx, cz) + 0.45;
        camDist = d;
        if (!inBuilding && !inHouse && !underGround) break;
      }
    }
    _camDesired.set(
      this.playerX + _forward.x * camDist + rightX * shoulderOffset,
      this.playerY + height + (isInt ? 0 : this.camPitch * 3.4),
      this.playerZ + _forward.z * camDist + rightZ * shoulderOffset
    );

    if (isInt && this.interiorLocation) {
      const loc = this.interiorLocation;
      _camDesired.x = Math.max(loc.x - loc.width / 2 + 0.5, Math.min(loc.x + loc.width / 2 - 0.5, _camDesired.x));
      _camDesired.z = Math.max(loc.z - loc.depth / 2 + 0.5, Math.min(loc.z + loc.depth / 2 - 0.5, _camDesired.z));
      _camDesired.y = Math.min(3.3, _camDesired.y);
    }

    _camLook.set(
      this.playerX - _forward.x * (isInt ? 1.5 : 2.2) + rightX * shoulderOffset * 0.6,
      this.playerY + (isVeh ? 1.5 : 1.5),
      this.playerZ - _forward.z * (isInt ? 1.5 : 2.2) + rightZ * shoulderOffset * 0.6
    );

    const smooth = 1 - Math.exp(-8.5 * dt);
    this.camPosCurrent.lerp(_camDesired, smooth);
    this.camLookCurrent.lerp(_camLook, smooth);
    if (isInt && this.interiorLocation) {
      // Parede do interior nunca corta a tela: câmera presa dentro
      // da sala também depois da suavização (print do hospital).
      const loc = this.interiorLocation;
      this.camPosCurrent.x = Math.max(loc.x - loc.width / 2 + 0.85,
        Math.min(loc.x + loc.width / 2 - 0.85, this.camPosCurrent.x));
      this.camPosCurrent.z = Math.max(loc.z - loc.depth / 2 + 0.85,
        Math.min(loc.z + loc.depth / 2 - 0.85, this.camPosCurrent.z));
      this.camPosCurrent.y = Math.max(0.75, Math.min(3.25, this.camPosCurrent.y));
    }

    const shake = this.trauma * this.trauma * 0.45;
    this.camera.position.set(
      this.camPosCurrent.x + (Math.random() - 0.5) * shake,
      this.camPosCurrent.y + (Math.random() - 0.5) * shake,
      this.camPosCurrent.z + (Math.random() - 0.5) * shake
    );
    this.camera.lookAt(this.camLookCurrent);
  }

  /** Controle Bluetooth (gamepad): analógico direito move a visão,
   *  esquerdo anda/dirige, A pula, X ação/interagir, Y veículo. */
  private pollGamepad(dt: number): void {
    this.gamepadMoveX = 0;
    this.gamepadMoveZ = 0;
    try {
      const pads = navigator.getGamepads ? navigator.getGamepads() : [];
      const pad = pads && Array.from(pads).find((g) => g && g.connected);
      if (!pad) return;
      const dead = (v: number) => (Math.abs(v) < 0.18 ? 0 : v);
      const lx = dead(pad.axes[0] ?? 0);
      const ly = dead(pad.axes[1] ?? 0);
      const rx = dead(pad.axes[2] ?? 0);
      const ry = dead(pad.axes[3] ?? 0);
      this.gamepadMoveX = lx;
      this.gamepadMoveZ = ly;
      if (rx !== 0 || ry !== 0) {
        this.camYaw -= rx * dt * 2.7;
        this.camPitch = Math.max(-0.18, Math.min(1.0, this.camPitch + ry * dt * 1.9));
        this.lastCamDragAt = this.elapsedSim;
        this.camCentering = false;
      }
      const pressed = (i: number) => Boolean(pad.buttons[i]?.pressed);
      const edge = (i: number) => pressed(i) && !this.gamepadPrevButtons[i];
      if (edge(0) && !this.currentVehicle) this.triggerJump();
      if (edge(2)) {
        if (this.activeJob && this.activeJob.actionLabel) this.triggerJobAction();
        else this.triggerInteract();
      }
      if (edge(3) && !this.interiorLocation) this.toggleVehicle();
      if (edge(1)) this.camCentering = true;
      this.gamepadPrevButtons = pad.buttons.map((b) => b.pressed);
    } catch {
      // sem gamepad
    }
  }

  private buildMinimapBlips(): MinimapBlip[] {
    const blips: MinimapBlip[] = [];
    for (const loc of WORLD_LOCATIONS) {
      blips.push({
        id: loc.id,
        x: loc.x,
        z: loc.z,
        kind: 'location',
        color:
          loc.id === 'morro_esperanca'
            ? '#f97316'
            : loc.category === 'moradia' && (this.profile.ownedHouses ?? []).includes(loc.id)
            ? '#f59e0b'
            : loc.category === 'banco'
            ? '#facc15'
            : loc.category === 'saude'
            ? '#ef4444'
            : loc.category === 'policia'
            ? '#3b82f6'
            : loc.category === 'estilo'
            ? '#ec4899'
            : '#22c55e',
        label: loc.shortName,
      });
    }

    for (const f of MINI_FAVELAS) {
      blips.push({
        id: f.id, x: f.x, z: f.z + 23, kind: 'location',
        color: '#f97316', label: f.name,
      });
    }
    for (const v of this.vehicles) {
      if (v.state.occupiedByPlayer) continue;
      blips.push({
        id: v.state.id,
        x: v.state.x,
        z: v.state.z,
        kind:
          v.state.kind === 'policia'
            ? 'police'
            : v.state.kind === 'ambulancia' || v.state.kind === 'bombeiro'
            ? 'ambulance'
            : 'vehicle',
        color:
          v.state.kind === 'policia'
            ? '#60a5fa'
            : v.state.kind === 'ambulancia'
            ? '#f87171'
            : v.state.kind === 'bombeiro'
            ? '#ef4444'
            : '#e2e8f0',
      });
    }

    for (const n of this.npcs) {
      if (n.gangGroup && n.state.hp <= 0) continue;
      blips.push({
        id: n.state.id,
        x: n.state.x,
        z: n.state.z,
        kind: n.state.role === 'policial' ? 'police' : n.state.role === 'paramedico' ? 'ambulance' : 'npc',
        color: n.gangGroup === 'morro'
          ? '#ef4444'
          : n.gangGroup === 'feira'
          ? '#3b82f6'
          : n.state.role === 'policial' ? '#3b82f6' : n.state.role === 'paramedico' ? '#f87171' : '#a3e635',
        label: n.gangGroup ? 'Gangue' : undefined,
      });
    }

    if (this.activeMission?.steps[this.activeMissionStepIndex]) {
      const s = this.activeMission.steps[this.activeMissionStepIndex];
      blips.push({
        id: 'mission_target',
        x: s.targetX,
        z: s.targetZ,
        kind: 'mission',
        color: '#c2a95c',
      });
    }

    if (this.activeJob && !this.interiorLocation) {
      blips.push({
        id: 'job_target',
        x: this.activeJob.targetX,
        z: this.activeJob.targetZ,
        kind: this.fire && !this.fire.out ? 'fire' : 'job',
        color: this.fire && !this.fire.out ? '#ef4444' : '#f97316',
        label: this.activeJob.def.name,
      });
    }

    if (this.gpsTarget) {
      blips.push({
        id: 'gps_target',
        x: this.gpsTarget.x,
        z: this.gpsTarget.z,
        kind: 'gps',
        color: '#06b6d4',
      });
    }

    return blips;
  }

  private buildJobHudState(mapX: number, mapZ: number): JobHudState | null {
    if (!this.activeJob) return null;
    const job = this.activeJob;
    const prog = this.profile.jobs?.[job.def.id];
    return {
      jobId: job.def.id,
      jobName: job.def.name,
      icon: job.def.icon,
      level: prog?.level ?? 1,
      xp: prog?.xp ?? 0,
      stageLabel: job.stageLabel,
      targetName: job.targetName,
      distanceM: this.interiorLocation
        ? null
        : Math.round(distance2D(mapX, mapZ, job.targetX, job.targetZ)),
      progress: job.progress,
      progressLabel: job.progressLabel,
      actionLabel: job.actionLabel,
      callsDone: prog?.done ?? 0,
    };
  }

  private emitHud(): void {
    const mapX = this.playerX;
    const mapZ = this.playerZ;
    const nearLoc = this.interiorLocation ? null : findNearestLocation(this.playerX, this.playerZ, 8.5);
    const nearVeh =
      this.currentVehicle || this.interiorLocation ? null : this.findNearestVehicle(5.6)?.state ?? null;
    const nearNpc =
      this.currentVehicle || this.interiorLocation ? null : this.findNearestNpc(6.0)?.state ?? null;
    const gpsDist = this.gpsTarget
      ? Math.round(distance2D(mapX, mapZ, this.gpsTarget.x, this.gpsTarget.z))
      : null;

    const interiorCtx: InteriorContext | null = this.interiorLocation
      ? (() => {
          const d = doorwayFor(this.interiorLocation);
          const nearCounter =
            distance2D(this.playerX, this.playerZ, d.counterX, d.counterZ) <= 4.2;
          return {
            location: this.interiorLocation,
            nearCounter,
            nearExit: distance2D(this.playerX, this.playerZ, d.doorX, d.doorZ) <= 2.6,
            nearCofre: this.interiorLocation.robbable && nearCounter,
          };
        })()
      : null;

    const cutsceneState: CutsceneState | null = this.cutscene
      ? {
          active: true,
          title: this.cutscene.title,
          speaker: this.cutscene.speaker,
          dialogue: this.cutscene.dialogue,
          progress: Math.min(1, this.cutscene.timer / this.cutscene.duration),
        }
      : null;

    this.onHudUpdate({
      screen: this.screen,
      hp: Math.round(this.profile.hp),
      maxHp: this.profile.maxHp,
      armor: Math.round(this.profile.armor),
      stamina: Math.round(this.profile.stamina),
      cash: Math.round(this.profile.cash),
      bankBalance: Math.round(this.profile.bankBalance),
      ammo: this.profile.ammo,
      wantedStars: this.profile.wantedStars,
      medkits: this.profile.medkits,
      waterBottles: this.profile.waterBottles,
      gasCanisters: this.profile.gasCanisters,
      currentVehicleName: this.currentVehicle?.state.name ?? null,
      currentVehicleKind: this.currentVehicle?.state.kind ?? null,
      speedKmh: this.currentVehicle ? Math.round(Math.abs(this.currentVehicle.state.speed) * 4.2) : 0,
      altitudeM: Math.round(Math.max(0, this.playerY)),
      nearbyLocation: nearLoc,
      nearbyVehicle: nearVeh,
      nearbyNpc: nearNpc,
      activeMission: this.activeMission,
      activeMissionStepIndex: this.activeMissionStepIndex,
      gpsTarget: this.gpsTarget,
      gpsDistance: gpsDist,
      voiceSubtitle: this.voiceSubtitle,
      toastMessage: this.toastMessage,
      playerX: mapX,
      playerZ: mapZ,
      playerYaw: this.playerYaw,
      minimapBlips: this.buildMinimapBlips(),
      totalRobberies: this.profile.totalRobberies,
      totalEarned: Math.round(this.profile.totalEarned ?? 0),
      totalSpent: Math.round(this.profile.totalSpent ?? 0),
      completedMissionCount: this.profile.completedMissions.length,
      robCooldowns: { ...this.robCooldowns },
      gameOverReason: this.gameOverReason,
      muted: audioEngine.isMuted(),
      interior: interiorCtx,
      cutscene: cutsceneState,
      playerActionState: this.playerActionState,
      job: this.buildJobHudState(mapX, mapZ),
      jobProgress: structuredClone(this.profile.jobs ?? {}),
      activeJobId: this.activeJob?.def.id ?? null,
      versionMark: VERSION_MARK,
      regionName: this.currentRegion,
      sirenOn: Boolean(this.currentVehicle?.state.sirenActive),
      isEmergencyVehicle: Boolean(
        this.currentVehicle &&
          ['policia', 'ambulancia', 'bombeiro'].includes(this.currentVehicle.state.kind)
      ),
      isCrouching: this.isCrouching,
      isAiming: this.isAiming,
      isSprinting: this.isSprintingToggle,
      radio: audioEngine.getRadioHudState(Boolean(this.currentVehicle) && this.currentVehicle?.state.kind !== 'bicicleta'),
      clock: this.clockLabel(),
      weather: this.weather,
      weaponName: weaponDef(this.profile.currentWeapon ?? 'pistola').name,
      weaponId: this.profile.currentWeapon ?? 'pistola',
      weaponMag: this.magAmmo,
      respect: this.profile.respect ?? 0,
      fuel: this.currentVehicle && this.currentVehicle.state.kind !== 'bicicleta' ? Math.round(this.currentVehicle.state.fuel ?? 100) : null,
      vehicleHealth: this.currentVehicle && this.currentVehicle.state.kind !== 'bicicleta' ? Math.round(this.currentVehicle.state.health ?? 100) : null,
      swimming: this.swimming,
      breath: Math.round(this.breath),
      houseAction: this.currentVehicle?.state.kind === 'bicicleta' ? null : this.houseActionInfo(),
      ownedHouses: [...(this.profile.ownedHouses ?? [])],
      qualityMode: this.qualityMode,
      damageFlash: this.damageFlash,
      damageAngle: this.damageAngle,
      lowHp: this.profile.hp <= 30 && this.deathPhase === 'none',
      deathPhase: this.deathPhase,
      deathCause: this.deathCause,
      deathCashLost: this.deathCashLost,
      hospitalBill: this.hospitalBill,
      arrestPhase: this.arrest?.phase ?? '',
      arrestLabel: this.arrest?.label ?? null,
      canSurrender: this.canSurrenderNow(),
      prisonRemaining: this.profile.prisonRemaining ?? 0,
      prisonBail: this.profile.prisonBail ?? 0,
      prisonCanPay: (this.profile.cash + this.profile.bankBalance) >= (this.profile.prisonBail ?? 0),
      prisonMessage: this.prisonMessage,
      arrests: this.profile.arrests ?? 0,
      deaths: this.profile.deaths ?? 0,
      protagonistName: PROTAGONISTA.nome,
      bairroName: bairroAt(mapX, mapZ)?.nome,
      storyChoice: (() => {
        const step = this.activeMission?.steps[this.activeMissionStepIndex];
        if (!this.activeMission?.branch || step?.kind !== 'escolha') return null;
        if (distance2D(mapX, mapZ, step.targetX, step.targetZ) > step.radius + 2) return null;
        return {
          prompt: this.activeMission.branch.prompt,
          options: this.activeMission.branch.options.map((o) => ({ id: o.id, label: o.label })),
        };
      })(),
    });
  }

  private remoteRig: ReturnType<typeof createCharacterMesh> | null = null;
  private remoteNick = '';
  /** Jogador online (P2P): personagem + nick sincronizados. */
  public setRemotePlayer(nick: string, x: number, z: number, yaw: number): void {
    if (!this.remoteRig || this.remoteNick !== nick) {
      if (this.remoteRig) this.scene.remove(this.remoteRig.group);
      this.remoteNick = nick;
      this.remoteRig = createCharacterMesh(
        { ...this.profile.customization, outfit: 'camisa_floral', accessory: 'bone_vermelho', tattoo: 'none' },
        undefined, { playerStyle: true });
      const c = document.createElement('canvas'); c.width = 256; c.height = 64;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = 'rgba(0,0,0,0.55)'; ctx.fillRect(28, 8, 200, 44);
      ctx.fillStyle = '#facc15'; ctx.font = 'bold 30px sans-serif'; ctx.textAlign = 'center';
      ctx.fillText(nick.slice(0, 14), 128, 42);
      const label = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true }));
      label.scale.set(2.6, 0.65, 1); label.position.y = 2.45;
      this.remoteRig.group.add(label);
      this.scene.add(this.remoteRig.group);
    }
    const moving = Math.hypot(x - this.remoteRig.group.position.x, z - this.remoteRig.group.position.z) > 0.05;
    this.remoteRig.group.position.set(x, groundHeightAt(x, z), z);
    this.remoteRig.group.rotation.y = yaw;
    setRigAction(this.remoteRig.animator, moving ? 'andar' : 'idle', 1.1);
  }
  public removeRemotePlayer(): void {
    if (this.remoteRig) { this.scene.remove(this.remoteRig.group); this.remoteRig = null; this.remoteNick = ''; }
  }
  public getPlayerPose(): { x: number; z: number; yaw: number } {
    return { x: this.playerX, z: this.playerZ, yaw: this.playerYaw };
  }
  public onlineChatToast(nick: string, text: string): void {
    this.voiceSubtitle = { speaker: `🌐 ${nick}`, text };
    this.voiceTimer = 4.5;
  }

  /** Foto real da cena pro celular: frontal=selfie, traseira=frente do jogador. */
  public capturePhoto(front: boolean): string | null {
    try {
      const cam = this.camera;
      const savedPos = cam.position.clone();
      const savedQuat = cam.quaternion.clone();
      const fx = Math.sin(this.playerYaw), fz = Math.cos(this.playerYaw);
      const dist = front ? 5.6 : 0.4;
      const dir = front ? 1 : -1;
      cam.position.set(this.playerX + fx * dist * dir, this.playerY + (front ? 1.9 : 1.7), this.playerZ + fz * dist * dir);
      cam.lookAt(this.playerX + fx * (front ? 0 : 12), this.playerY + 1.35, this.playerZ + fz * (front ? 0 : 12));
      this.renderer.render(this.scene, cam);
      const src = this.renderer.domElement;
      const out = document.createElement('canvas');
      out.width = 480; out.height = Math.max(200, Math.round(480 * src.height / Math.max(1, src.width)));
      out.getContext('2d')!.drawImage(src, 0, 0, out.width, out.height);
      cam.position.copy(savedPos); cam.quaternion.copy(savedQuat);
      return out.toDataURL('image/jpeg', 0.72);
    } catch { return null; }
  }

  /** Efeito real da ligacao do celular dentro do jogo (NPCs, offline). */
  public phoneCallEffect(contactId: string): void {
    // Serviço chamado pelo celular para NA RUA perto do jogador,
    // na faixa certa — nunca sobe na calçada onde ele está.
    const bringToRoad = (id: string) => {
      const v = this.vehicles.find((n) => n.state.id === id);
      if (!v || v === this.currentVehicle) return false;
      const stop = nearestRoadStop(this.playerX, this.playerZ, 11);
      v.state.x = stop.x;
      v.state.z = stop.z;
      v.state.y = groundHeightAt(stop.x, stop.z);
      v.state.yaw = stop.yaw;
      v.state.speed = 0;
      v.group.position.set(stop.x, v.state.y, stop.z);
      v.group.rotation.y = stop.yaw;
      v.group.visible = true;
      return true;
    };
    if (contactId === 'taxi') {
      if (bringToRoad('veh_taxi_1')) {
        this.showToast('🚕 O táxi chegou e parou na rua do seu lado!');
      }
    } else if (contactId === 'samu') {
      // SAMU despachado: sai dirigindo com sirene até a rua do
      // jogador, socorrista desce e atende (+60), depois volta.
      const v = this.vehicles.find((n) => n.state.id === 'veh_samu_1');
      if (v && v !== this.currentVehicle) {
        const stop = nearestRoadStop(this.playerX, this.playerZ, 62);
        v.state.x = stop.x;
        v.state.z = stop.z;
        v.state.y = groundHeightAt(stop.x, stop.z);
        v.state.yaw = stop.yaw;
        v.state.sirenActive = true;
        v.group.visible = true;
        v.group.position.set(stop.x, v.state.y, stop.z);
        v.group.rotation.y = stop.yaw;
        const ana = this.npcs.find((n) => n.state.name.includes('Socorrista Ana'));
        if (ana && !ana.state.inVehicleId) ana.state.inVehicleId = 'veh_samu_1';
        this.samuDispatch = { phase: 'vindo', timer: 0 };
        this.showToast('🚑 SAMU a caminho com sirene! Fica na rua que ela para do seu lado');
      }
    } else if (contactId === 'prefeito') {
      const next = MISSIONS.find((m) => !this.profile.completedMissions.includes(m.id));
      if (next) this.selectMission(next.id);
      this.showToast('🏛️ Prefeito te passou uma missão (GPS marcado)');
    } else if (contactId === 'mecanico') {
      this.showToast('🔧 Tonho: traz o carro na oficina que conserto por R$150');
    } else if (contactId === 'gangue') {
      this.showToast('🧢 Rafa: entra de boa no morro, sem confusão');
    } else if (contactId === 'bombeiros') {
      bringToRoad('veh_bombeiro_1');
      this.showToast('🚒 Bombeiros chegaram e pararam na rua!');
    }
  }

  public getProfileSnapshot(): PlayerProfile {
    return structuredClone(this.profile);
  }

  public toggleMute(): void {
    audioEngine.toggleMute();
    this.emitHud();
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.domElement.removeEventListener('mousedown', this.handleCanvasMouseDown);
    this.renderer.domElement.removeEventListener('mouseup', this.handleCanvasMouseUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointermove', this.handlePointerMove);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('pointercancel', this.handlePointerUp);
    this.renderer.domElement.removeEventListener('contextmenu', this.handleContextMenu);
    this.resizeObserver?.disconnect();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
