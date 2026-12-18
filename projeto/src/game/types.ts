export type GameScreenState = 'title' | 'playing' | 'paused' | 'gameover';

export type LocationCategory =
  | 'bairro'
  | 'loja'
  | 'banco'
  | 'saude'
  | 'policia'
  | 'estilo'
  | 'transporte'
  | 'trabalho'
  | 'moradia';

export type ShopType =
  | 'mercadinho'
  | 'shopping'
  | 'valegas'
  | 'loja_agua'
  | 'banco'
  | 'farmacia'
  | 'roupas'
  | 'acessorios'
  | 'barbearia'
  | 'tatuagens'
  | 'hospital'
  | 'delegacia'
  | 'armas';

export interface WorldLocation {
  id: string;
  name: string;
  shortName: string;
  category: LocationCategory;
  shopType?: ShopType;
  description: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
  interactX: number;
  interactZ: number;
  primaryColor: string;
  accentColor: string;
  robbable: boolean;
  robPayoutMin: number;
  robPayoutMax: number;
  robStars: number;
}

export type VehicleKind =
  | 'carro_gol'
  | 'carro_uno'
  | 'carro_esportivo'
  | 'carro_suv'
  | 'picape'
  | 'policia'
  | 'ambulancia'
  | 'bombeiro'
  | 'moto'
  | 'taxi'
  | 'van_onibus'
  | 'caminhao_lixo'
  | 'helicoptero'
  | 'aviao'
  | 'lancha'
  | 'bicicleta';

export interface VehicleState {
  id: string;
  kind: VehicleKind;
  name: string;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  roll: number;
  speed: number;
  vy: number;
  color: string;
  occupiedByPlayer: boolean;
  sirenActive: boolean;
  health?: number; // 0-100, dano de batida
  fuel?: number; // 0-100, posto abastece
  rotorAngle: number;
  wheelAngle: number;
  isPoliceSpawn?: boolean;
}

export type HairStyleId =
  | 'curto'
  | 'degrade'
  | 'nevou'
  | 'blackpower'
  | 'moicano'
  | 'trancas';

export type OutfitStyleId =
  | 'selecao'
  | 'regata_branca'
  | 'flamengo_street'
  | 'jaqueta_preta'
  | 'camisa_floral'
  | 'camisa_preta'
  | 'moletom_vermelho';

export type PantsStyleId =
  | 'jeans_azul'
  | 'bermuda_cargo'
  | 'calca_preta'
  | 'shorts_praia'
  | 'calca_cargo_verde'
  | 'bermuda_jeans';

export type AccessoryId =
  | 'none'
  | 'juliete'
  | 'bone_aba'
  | 'corrente_ouro'
  | 'mochila'
  | 'relogio_ouro'
  | 'bone_vermelho';

export type TattooId =
  | 'none'
  | 'tribal'
  | 'dragao'
  | 'coroa'
  | 'rosa'
  | 'ancora'
  | 'estrela'
  | 'brasil'
  | 'aguia'
  | 'morro';

export interface CharacterCustomization {
  skinTone: string;
  hairStyle: HairStyleId;
  hairColor: string;
  outfit: OutfitStyleId;
  pants: PantsStyleId;
  accessory: AccessoryId;
  tattoo: TattooId;
}

export interface ShopItem {
  id: string;
  name: string;
  description: string;
  price: number;
  shopType: ShopType;
  effectType:
    | 'heal'
    | 'stamina'
    | 'armor'
    | 'outfit'
    | 'pants'
    | 'hair'
    | 'accessory'
    | 'tattoo'
    | 'ammo'
    | 'gas_canister'
    | 'clear_wanted';
  effectValue?: number;
  styleValue?: string;
  colorValue?: string;
}

export interface MissionStep {
  id: string;
  label: string;
  targetX: number;
  targetZ: number;
  radius: number;
  kind: 'goto' | 'vehicle' | 'rob' | 'deliver' | 'fly' | 'interagir' | 'escolha';
  requiredVehicleKind?: VehicleKind;
  requiredLocationId?: string;
  targetY?: number;
}

export interface MissionBranchOption {
  id: string;
  label: string;
  steps: MissionStep[];
}

export interface MissionDef {
  id: string;
  title: string;
  giver: string;
  description: string;
  rewardCash: number;
  /** Respeito ganho ao concluir (história v3.0; missões antigas = 1). */
  rewardRespect?: number;
  /** Próxima missão encadeada (história v3.0). */
  nextMissionId?: string;
  steps: MissionStep[];
  /** Escolha no meio da missão (M1: aula ou baguncinha). */
  branch?: {
    stepId: string;
    prompt: string;
    options: MissionBranchOption[];
  };
}

export interface BankTransaction { label: string; amount: number; at: string }

export interface PlayerProfile {
  transactions?: BankTransaction[];
  cash: number;
  bankBalance: number;
  hp: number;
  maxHp: number;
  armor: number;
  stamina: number;
  ammo: number;
  gasCanisters: number;
  waterBottles: number;
  medkits: number;
  wantedStars: number;
  wantedDecayTimer: number;
  completedMissions: string[];
  ownedItems: string[];
  customization: CharacterCustomization;
  totalRobberies: number;
  totalEarned: number;
  totalSpent: number;
  /** Progresso salvo dos trabalhos do Brasil (XP/nível por profissão). */
  jobs: Record<string, JobProgress>;
  ownedHouses: string[];
  spawnHouseId: string | null;
  garageVehicle: { kind: VehicleKind; color: string; name: string } | null;
  weapons: string[];
  currentWeapon: string;
  respect: number;
  /** v2.6: histórico e estado persistente de prisão (save antigo ganha 0). */
  deaths?: number;
  arrests?: number;
  prisonRemaining?: number;
  prisonBail?: number;
  prisonStars?: number;
  /** v3.0 história do estudante SEJA: missão/etapa/escolha salvas. */
  story?: { missionId: string; stepIndex: number; choice: string | null };
}

export interface JobProgress {
  xp: number;
  level: number;
  done: number;
}

export type JobId =
  | 'medico'
  | 'bombeiro'
  | 'policial'
  | 'entregador'
  | 'mototaxi'
  | 'taxista'
  | 'motorista_onibus'
  | 'mecanico'
  | 'frentista'
  | 'carteiro'
  | 'gari'
  | 'ambulante'
  | 'pedreiro'
  | 'eletricista'
  | 'encanador'
  | 'professor'
  | 'garcom'
  | 'barbeiro';

export interface JobHudState {
  jobId: JobId;
  jobName: string;
  icon: string;
  level: number;
  xp: number;
  stageLabel: string;
  targetName: string;
  distanceM: number | null;
  /** 0..1 quando há ação em andamento ou incêndio sendo apagado. */
  progress: number | null;
  progressLabel: string | null;
  /** Rótulo do botão de ação contextual (E), quando dá pra agir agora. */
  actionLabel: string | null;
  callsDone: number;
}

export type NpcBehaviorState =
  | 'passeando'
  | 'comprando'
  | 'conversando'
  | 'assustado'
  | 'patrulhando'
  | 'perseguindo'
  | 'saindo_carro'
  | 'morto'
  | 'algemando'
  | 'escoltando';

export type CharacterActionState =
  | 'idle'
  | 'andar'
  | 'correr'
  | 'agachar'
  | 'mirar'
  | 'atirar'
  | 'roubar'
  | 'sair_veiculo'
  | 'pular'
  | 'salvar_pessoa'
  | 'apagar_fogo'
  | 'carregar_maca'
  | 'martelar'
  | 'mexer_motor'
  | 'entregar_caixa'
  | 'varrer'
  | 'ensinar'
  | 'trabalhar'
  | 'abordar'
  | 'caido'
  | 'levantando'
  | 'nadar'
  | 'sentado'
  | 'celular'
  | 'maos_cabeca'
  | 'algemado'
  | 'morto'
  | 'mancando'
  | 'sentado_preso'
  | 'pedalar';

export interface RadioStationDef {
  id: string;
  name: string;
  frequency: string;
  genre: 'samba' | 'funk' | 'forro' | 'mpb' | 'off';
  bpm: number;
  djName: string;
  tracks: string[];
  locucoes: string[];
}

export interface RadioHudState {
  stationId: string;
  stationName: string;
  frequency: string;
  trackName: string;
  djName: string;
  locucaoText: string | null;
  active: boolean;
}

export interface NPCEntityState {
  id: string;
  name: string;
  role: 'cidadao' | 'comerciante' | 'policial' | 'paramedico' | 'medico' | 'enfermeiro' | 'bombeiro' | 'paciente' | 'trabalhador';
  behavior: NpcBehaviorState;
  actionState: CharacterActionState;
  x: number;
  z: number;
  yaw: number;
  vx: number;
  vz: number;
  targetX: number;
  targetZ: number;
  shirtColor: string;
  pantsColor: string;
  skinTone: string;
  hp: number;
  fleeing: boolean;
  hostile: boolean;
  walkPhase: number;
  y?: number;
  vy?: number;
  inVehicleId?: string | null;
  exitAnimTimer?: number;
  voiceLines: string[];
  /** NPC de gangue armada (visual vermelho/azul, arma na mão, IA própria). */
  gang?: boolean;
  weaponKind?: string;
}

export interface CutsceneState {
  active: boolean;
  title: string;
  speaker: string;
  dialogue: string;
  progress: number;
}

export interface InteriorContext {
  location: WorldLocation;
  nearCounter: boolean;
  nearExit: boolean;
  nearCofre: boolean;
}

export interface MinimapBlip {
  id: string;
  x: number;
  z: number;
  kind:
    | 'location'
    | 'vehicle'
    | 'police'
    | 'ambulance'
    | 'mission'
    | 'gps'
    | 'npc'
    | 'job'
    | 'fire';
  color: string;
  label?: string;
}

export interface HUDStateSnapshot {
  screen: GameScreenState;
  hp: number;
  maxHp: number;
  armor: number;
  stamina: number;
  cash: number;
  bankBalance: number;
  ammo: number;
  wantedStars: number;
  medkits: number;
  waterBottles: number;
  gasCanisters: number;
  currentVehicleName: string | null;
  currentVehicleKind: VehicleKind | null;
  speedKmh: number;
  altitudeM: number;
  nearbyLocation: WorldLocation | null;
  nearbyVehicle: VehicleState | null;
  nearbyNpc: NPCEntityState | null;
  activeMission: MissionDef | null;
  activeMissionStepIndex: number;
  gpsTarget: { name: string; x: number; z: number } | null;
  gpsDistance: number | null;
  voiceSubtitle: { speaker: string; text: string } | null;
  toastMessage: string | null;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  minimapBlips: MinimapBlip[];
  totalRobberies: number;
  totalEarned: number;
  totalSpent: number;
  completedMissionCount: number;
  robCooldowns: Record<string, number>;
  gameOverReason: string;
  muted: boolean;
  interior: InteriorContext | null;
  cutscene: CutsceneState | null;
  playerActionState: CharacterActionState;
  job: JobHudState | null;
  jobProgress: Record<string, JobProgress>;
  activeJobId: JobId | null;
  versionMark: string;
  regionName: string;
  sirenOn: boolean;
  isEmergencyVehicle: boolean;
  isCrouching: boolean;
  isAiming: boolean;
  isSprinting: boolean;
  radio: RadioHudState | null;
  clock: string;
  weather: string;
  weaponName: string;
  weaponId: string;
  weaponMag: number;
  respect: number;
  fuel: number | null;
  vehicleHealth: number | null;
  swimming: boolean;
  breath: number;
  houseAction: { label: string; kind: string } | null;
  ownedHouses: string[];
  qualityMode: 'leve' | 'normal' | 'bonito';
  /** v2.6 dano/morte/prisão. */
  damageFlash?: number;
  damageAngle?: number | null;
  lowHp?: boolean;
  deathPhase?: 'none' | 'falling' | 'dead' | 'hospital';
  deathCause?: string;
  deathCashLost?: number;
  hospitalBill?: number;
  arrestPhase?: string;
  arrestLabel?: string | null;
  canSurrender?: boolean;
  prisonRemaining?: number;
  prisonBail?: number;
  prisonCanPay?: boolean;
  prisonMessage?: string | null;
  arrests?: number;
  deaths?: number;
  /** v3.0: escolha da história esperando decisão (botões no HUD). */
  storyChoice?: { prompt: string; options: { id: string; label: string }[] } | null;
  /** v3.0: nome do protagonista / bairro atual. */
  protagonistName?: string;
  bairroName?: string;
}
