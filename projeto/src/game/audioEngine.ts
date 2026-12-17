import { RadioHudState, VehicleKind } from './types';
import { RADIO_STATIONS } from './worldData';
import { SOUND_B64 } from './soundsData';

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private ambientGain: GainNode | null = null;
  private engineOsc: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private sirenTimer = 0;
  // Sons realistas CC0 embutidos
  private sampleBuffers = new Map<string, AudioBuffer>();
  private sampleLoading = new Set<string>();
  private loops = new Map<string, { src: AudioBufferSourceNode; gain: GainNode }>();
  public lastSamplePlayed = '';
  private sirenHigh = false;
  private muted = false;
  private initialized = false;

  // Vehicle Radio State
  private radioStationId = 'samba_fm';
  private radioTrackIndex = 0;
  private radioLocucaoIndex = 0;
  private radioStepAccum = 0;
  private radioStepIndex = 0;
  private radioLocucaoCooldown = 6;
  private radioActiveLocucao: string | null = null;
  private radioLocucaoDisplayTimer = 0;
  private wasInVehicle = false;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(mute: boolean): void {
    this.muted = mute;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(mute ? 0 : 0.45, this.ctx.currentTime, 0.05);
    }
    if (mute && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  public unlock(): void {
    if (this.initialized || typeof window === 'undefined') return;
    if (
      typeof navigator !== 'undefined' &&
      'userActivation' in navigator &&
      navigator.userActivation &&
      !navigator.userActivation.hasBeenActive
    ) {
      return;
    }
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    try {
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 0.45;
      this.masterGain.connect(this.ctx.destination);

      this.startAmbientLoop();
      for (const name of Object.keys(SOUND_B64)) void this.loadSample(name);
      this.startEngineOsc();
      this.initialized = true;
    } catch {
      // Headless or blocked audio context
    }
  }

  private startAmbientLoop(): void {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      // Brown/pinkish gentle city breeze
      const prev = i > 0 ? data[i - 1] : 0;
      data[i] = Math.max(-1, Math.min(1, prev * 0.96 + (Math.random() * 2 - 1) * 0.08));
    }

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    this.ambientGain = this.ctx.createGain();
    this.ambientGain.gain.value = 0.12;

    noise.connect(filter);
    filter.connect(this.ambientGain);
    this.ambientGain.connect(this.masterGain);
    noise.start();
  }

  private startEngineOsc(): void {
    if (!this.ctx || !this.masterGain) return;
    this.engineOsc = this.ctx.createOscillator();
    this.engineOsc.type = 'sawtooth';
    this.engineOsc.frequency.value = 55;

    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 210;

    this.engineGain = this.ctx.createGain();
    this.engineGain.gain.value = 0;

    this.engineOsc.connect(filter);
    filter.connect(this.engineGain);
    this.engineGain.connect(this.masterGain);
    this.engineOsc.start();
  }

  public updateContinuous(
    dt: number,
    playing: boolean,
    vehicleKind: VehicleKind | null,
    speedNorm: number,
    sirenActive: boolean,
    sirenVolume = 1,
    sirenKind: string | null = null
  ): void {
    if (!this.ctx || !this.engineGain || !this.engineOsc) return;
    if (this.ctx.state === 'suspended' && playing) {
      void this.ctx.resume();
    }

    if (!playing || this.muted) {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      if (this.ambientGain) {
        this.ambientGain.gain.setTargetAtTime(playing ? 0.12 : 0.03, this.ctx.currentTime, 0.1);
      }
      return;
    }

    if (this.ambientGain) {
      this.ambientGain.gain.setTargetAtTime(0.12, this.ctx.currentTime, 0.1);
    }

    if (vehicleKind) {
      const isAir = vehicleKind === 'helicoptero' || vehicleKind === 'aviao';
      const baseFreq = vehicleKind === 'helicoptero' ? 32 : vehicleKind === 'aviao' ? 75 : 54;
      const targetFreq = baseFreq + Math.min(1.5, Math.abs(speedNorm)) * (isAir ? 68 : 95);
      this.engineOsc.type = vehicleKind === 'helicoptero' ? 'triangle' : 'sawtooth';
      this.engineOsc.frequency.setTargetAtTime(targetFreq, this.ctx.currentTime, 0.06);
      this.engineGain.gain.setTargetAtTime(isAir ? 0.1 : 0.065, this.ctx.currentTime, 0.06);
    } else {
      this.engineGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
    }

    // Sirene realista em loop (volume cai com a distância); reserva dois tons
    const sirenSample =
      sirenKind === 'ambulancia' ? 'sirene_ambulancia'
      : sirenKind === 'bombeiro' ? 'sirene_bombeiros'
      : 'sirene_viatura';
    for (const name of ['sirene_viatura', 'sirene_ambulancia', 'sirene_bombeiros']) {
      this.setLoop(name, sirenActive && name === sirenSample ? 0.85 * sirenVolume : 0);
    }
    if (sirenActive && !this.sampleBuffers.has(sirenSample)) {
      this.sirenTimer += dt;
      if (this.sirenTimer > 0.42) {
        this.sirenTimer = 0;
        this.sirenHigh = !this.sirenHigh;
        this.playTone(this.sirenHigh ? 860 : 620, 0.36, 'square', 0.045 * Math.max(0, Math.min(1, sirenVolume)));
      }
    }
    // Motor realista: marcha lenta com pitch pela velocidade / moto / helicóptero
    const engineSample =
      vehicleKind === 'helicoptero' ? 'helicoptero'
      : vehicleKind === 'moto' ? 'moto'
      : vehicleKind && vehicleKind !== 'aviao' ? 'marcha_lenta'
      : null;
    for (const name of ['marcha_lenta', 'moto', 'helicoptero']) {
      this.setLoop(
        name,
        engineSample === name ? 0.5 : 0,
        0.85 + Math.min(1.2, Math.abs(speedNorm)) * 0.9
      );
    }

    this.updateRadio(dt, Boolean(vehicleKind));
  }

  public getRadioHudState(inVehicle: boolean): RadioHudState | null {
    if (!inVehicle) return null;
    const station = RADIO_STATIONS.find((s) => s.id === this.radioStationId) ?? RADIO_STATIONS[0];
    const trackName = station.tracks[this.radioTrackIndex % station.tracks.length] ?? 'Ao Vivo';
    return {
      stationId: station.id,
      stationName: station.name,
      frequency: station.frequency,
      trackName,
      djName: station.djName,
      locucaoText: this.radioActiveLocucao,
      active: station.genre !== 'off',
    };
  }

  private async loadSample(name: string): Promise<void> {
    if (!this.ctx || this.sampleBuffers.has(name) || this.sampleLoading.has(name)) return;
    this.sampleLoading.add(name);
    try {
      const bin = atob(SOUND_B64[name]);
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      const buf = await this.ctx.decodeAudioData(bytes.buffer as ArrayBuffer);
      this.sampleBuffers.set(name, buf);
    } catch { /* mantém som sintetizado */ }
    this.sampleLoading.delete(name);
  }

  public playSample(name: string, volume = 0.8, rate = 1): boolean {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return false;
    const buf = this.sampleBuffers.get(name);
    if (!buf) { void this.loadSample(name); return false; }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(this.masterGain);
    src.start();
    this.lastSamplePlayed = name;
    return true;
  }

  /** Loop com volume ajustável (sirene, motor, helicóptero). */
  public setLoop(name: string, volume: number, rate = 1): void {
    if (!this.ctx || !this.masterGain) return;
    const existing = this.loops.get(name);
    if (volume <= 0.01 || this.muted) {
      if (existing) {
        try { existing.src.stop(); } catch { /* já parou */ }
        this.loops.delete(name);
      }
      return;
    }
    if (existing) {
      existing.gain.gain.setTargetAtTime(volume, this.ctx.currentTime, 0.15);
      existing.src.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.2);
      return;
    }
    const buf = this.sampleBuffers.get(name);
    if (!buf) { void this.loadSample(name); return; }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.playbackRate.value = rate;
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain);
    gain.connect(this.masterGain);
    src.start();
    this.loops.set(name, { src, gain });
    this.lastSamplePlayed = name;
  }

  public cycleRadioStation(dir: 1 | -1 = 1): RadioHudState {
    this.unlock();
    const idx = RADIO_STATIONS.findIndex((s) => s.id === this.radioStationId);
    const nextIdx = (Math.max(0, idx) + dir + RADIO_STATIONS.length) % RADIO_STATIONS.length;
    const next = RADIO_STATIONS[nextIdx];
    this.radioStationId = next.id;
    this.radioStepIndex = 0;
    this.radioStepAccum = 0;
    this.radioTrackIndex = (this.radioTrackIndex + 1) % Math.max(1, next.tracks.length);
    this.playTone(1180, 0.06, 'sawtooth', 0.07, 420);

    if (next.genre !== 'off' && next.locucoes.length > 0) {
      const line = next.locucoes[this.radioLocucaoIndex % next.locucoes.length];
      this.radioLocucaoIndex += 1;
      this.triggerRadioDj(line);
      this.radioLocucaoCooldown = 18;
    } else {
      this.radioActiveLocucao = null;
      this.radioLocucaoDisplayTimer = 0;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    }

    return this.getRadioHudState(true)!;
  }

  private triggerRadioDj(line: string): void {
    this.radioActiveLocucao = line;
    this.radioLocucaoDisplayTimer = 5.5;
    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (
      typeof navigator !== 'undefined' &&
      'userActivation' in navigator &&
      navigator.userActivation &&
      !navigator.userActivation.hasBeenActive
    ) {
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(line);
      utter.lang = 'pt-BR';
      const voices = window.speechSynthesis.getVoices();
      const ptVoice = voices.find((v) => v.lang.toLowerCase().startsWith('pt'));
      if (ptVoice) utter.voice = ptVoice;
      utter.rate = 1.08;
      utter.pitch = 1.04;
      utter.volume = 0.85;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore restricted speech synthesis errors
    }
  }

  private updateRadio(dt: number, inVehicle: boolean): void {
    if (!inVehicle) {
      this.wasInVehicle = false;
      this.radioActiveLocucao = null;
      return;
    }

    const station = RADIO_STATIONS.find((s) => s.id === this.radioStationId) ?? RADIO_STATIONS[0];
    if (!this.wasInVehicle) {
      this.wasInVehicle = true;
      if (station.genre !== 'off' && station.locucoes.length > 0) {
        this.radioLocucaoCooldown = 2.0;
      }
    }

    if (this.radioLocucaoDisplayTimer > 0) {
      this.radioLocucaoDisplayTimer -= dt;
      if (this.radioLocucaoDisplayTimer <= 0) {
        this.radioActiveLocucao = null;
      }
    }

    if (station.genre === 'off' || station.bpm <= 0) return;

    this.radioLocucaoCooldown -= dt;
    if (this.radioLocucaoCooldown <= 0 && station.locucoes.length > 0) {
      this.radioLocucaoCooldown = 20;
      this.radioTrackIndex = (this.radioTrackIndex + 1) % station.tracks.length;
      const line = station.locucoes[this.radioLocucaoIndex % station.locucoes.length];
      this.radioLocucaoIndex += 1;
      this.triggerRadioDj(line);
    }

    // 16th-note groove step sequencer
    const stepDur = 60 / station.bpm / 2;
    this.radioStepAccum += dt;
    if (this.radioStepAccum >= stepDur) {
      this.radioStepAccum -= stepDur;
      const step = this.radioStepIndex % 16;
      this.radioStepIndex += 1;
      this.playRadioStep(station.genre, step);
    }
  }

  private playRadioStep(genre: 'samba' | 'funk' | 'forro' | 'mpb' | 'off', step: number): void {
    if (genre === 'samba') {
      // Surdo beat on 0,4,8,12 + syncopated cavaquinho chords
      if (step % 4 === 0) this.playTone(step % 8 === 0 ? 78 : 96, 0.14, 'triangle', 0.08, 52);
      const cavaco = [392, 0, 493.88, 587.33, 0, 440, 523.25, 0, 392, 493.88, 0, 659.25, 587.33, 0, 493.88, 440];
      if (cavaco[step] > 0) this.playTone(cavaco[step], 0.09, 'triangle', 0.045);
    } else if (genre === 'funk') {
      // Tamborzão pattern: heavy kick + rimshot syncopation
      if ([0, 3, 6, 8, 10, 14].includes(step)) {
        this.playTone(105, 0.13, 'sine', 0.1, 42);
      }
      if ([4, 12, 15].includes(step)) {
        this.playTone(260, 0.07, 'square', 0.045, 110);
      }
      const bass = [55, 0, 0, 65.4, 0, 0, 73.4, 0, 55, 0, 82.4, 0, 65.4, 0, 0, 0];
      if (bass[step] > 0) this.playTone(bass[step], 0.18, 'sawtooth', 0.04);
    } else if (genre === 'forro') {
      // Zabumba + Sanfona melody
      if (step % 4 === 0) this.playTone(86, 0.15, 'triangle', 0.085, 48);
      if (step % 4 === 2) this.playTone(620, 0.04, 'square', 0.025, 320);
      const sanfona = [329.6, 392, 440, 0, 523.3, 440, 392, 329.6, 293.7, 349.2, 440, 0, 392, 349.2, 329.6, 293.7];
      if (sanfona[step] > 0) this.playTone(sanfona[step], 0.13, 'sawtooth', 0.04);
    }
  }

  public playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume: number = 0.12,
    slideTo?: number
  ): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration);
  }

  /** Batida de carro: estrondo grave + lata amassando (sintetizado). */
  public playCrash(strength = 0.5): void {
    this.unlock();
    if (!this.ctx || !this.masterGain || this.muted) return;
    const s = Math.max(0.15, Math.min(1, strength));
    const now = this.ctx.currentTime;
    // Ruído de impacto filtrado (lata/vidro)
    const dur = 0.18 + s * 0.3;
    const buffer = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * dur), this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 1.6);
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2600 - s * 1400, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.25 + s * 0.55, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(this.masterGain);
    src.start(now);
    // Pancada grave do chassi
    this.playTone(82, 0.28 + s * 0.22, 'sine', 0.22 + s * 0.3, 34);
    if (s > 0.55) {
      // Vidro trincando depois do impacto forte
      setTimeout(() => this.playTone(2400, 0.07, 'square', 0.05, 900), 90);
      setTimeout(() => this.playTone(3100, 0.05, 'square', 0.04, 1200), 170);
    }
    this.lastSamplePlayed = 'batida';
  }

  public playPunch(): void {
    this.unlock();
    this.playTone(170, 0.11, 'triangle', 0.16, 65);
  }

  public playShot(): void {
    if (this.playSample('tiro', 0.9)) return;
    this.unlock();
    this.playTone(520, 0.09, 'sawtooth', 0.18, 90);
    this.playTone(140, 0.16, 'square', 0.14, 45);
  }

  public playCash(): void {
    this.unlock();
    this.playTone(987, 0.08, 'sine', 0.15);
    setTimeout(() => this.playTone(1318, 0.18, 'sine', 0.16), 75);
  }

  public playAlarm(): void {
    this.unlock();
    this.playTone(740, 0.16, 'sawtooth', 0.12);
    setTimeout(() => this.playTone(560, 0.18, 'sawtooth', 0.12), 160);
  }

  public playMissionComplete(): void {
    this.unlock();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.playTone(n, 0.22, 'triangle', 0.16), idx * 90);
    });
  }

  public playStep(): void {
    if (!this.ctx || this.muted) return;
    const jitter = 0.92 + Math.random() * 0.16;
    this.playTone(95 * jitter, 0.045, 'triangle', 0.04, 55);
  }

  public speakNpcLine(text: string, role: 'cidadao' | 'comerciante' | 'policial' | 'paramedico' | 'medico' | 'enfermeiro' | 'bombeiro' | 'paciente' | 'trabalhador'): void {
    this.unlock();
    // Subtle audible cue
    this.playTone(role === 'policial' ? 440 : 540, 0.07, 'sine', 0.06);

    if (this.muted || typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'pt-BR';
      const voices = window.speechSynthesis.getVoices();
      const ptVoice = voices.find((v) => v.lang.toLowerCase().startsWith('pt'));
      if (ptVoice) utter.voice = ptVoice;
      utter.rate = role === 'policial' ? 1.08 : 1.02;
      utter.pitch =
        role === 'policial'
          ? 0.85
          : role === 'comerciante'
          ? 1.05
          : role === 'paramedico'
          ? 0.98
          : 0.95 + Math.random() * 0.2;
      utter.volume = 0.85;
      window.speechSynthesis.speak(utter);
    } catch {
      // Ignore speech synthesis errors in restricted containers
    }
  }
}

export const audioEngine = new GameAudioEngine();
