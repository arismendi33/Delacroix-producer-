// Web Audio API, Haptic Feedback & Multi-Voice Venezuelan Synthesis Engine (Gemini TTS + Instant Device Voice)
import {
  DEFAULT_VOICE_ID,
  VOICE_STORAGE_KEY,
  VoicePreset,
  getVoicePresetById
} from '../constants/voices';

type VoiceMood = 'normal' | 'race' | 'celebration';
type TrafficPhase = 'red' | 'yellow' | 'green';

const VOICE_MEMORY_CACHE_LIMIT = 80;
const VOICE_PERSISTENT_CACHE_NAME = 'gd-venezuelan-tts-v4';
const CLIENT_TTS_WINDOW_MS = 65_000;
const CLIENT_TTS_MAX_PER_WINDOW = 3;

const VENEZUELAN_VOCABULARY = {
  voiceSample: [
    '¡Hola! Soy tu copiloto de Go Delivery desde Ciudad Guayana. Qué alegría saludarte, ¡estamos listas para rodar!',
    '¡Hola, corazón! Aquí tu guía de Go Delivery en Puerto Ordaz y San Félix. ¡Vamos con toda la alegría hoy!',
    '¡Buenas! Tu asistente de Go Delivery está activa y lista para acompañarte. ¡Que tengas una jornada muy linda y productiva!',
    '¡Hola! Qué bueno escucharte. Estoy lista para ayudarte en cada entrega para toda Ciudad Guayana.',
    '¡Hola cielo! Todo activo por aquí en Go Delivery. Cuando quieras nos conectamos y salimos para las entregas.',
    '¡Qué alegría tenerte en la vía! Conduce con calma y vamos juntos para esas entregas de hoy.'
  ],
  welcomeNamed: [
    '¡Bienvenido a Go Delivery, {name}! Qué alegría tenerte rodando con nosotros en Ciudad Guayana.',
    '¡Hola, {name}! Ya estás dentro de Go Delivery. ¡Lista para acompañarte en la vía!',
    '¡Hola {name}, corazón! Qué lindo verte por aquí. Tu consola de repartidor ya está lista para rodar.',
    '¡Bienvenido {name}! Qué bueno tenerte en el equipo de Go Delivery. ¡Mucho éxito para tus entregas de hoy!',
    '¡Hola de nuevo, {name}! Todo preparado en tu perfil. ¡Cuando quieras arrancamos para las carreras!'
  ],
  welcomeAnon: [
    '¡Hola corazón! Bienvenido a Go Delivery. Todo está listo para comenzar a rodar.',
    '¡Hola! Qué alegría recibirte en Go Delivery. Ya puedes empezar tu jornada de entregas.',
    '¡Bienvenido! Tu consola de repartidor está lista en Ciudad Guayana para empezar.',
    '¡Hola cielo! Ya tienes la aplicación activa para recibir tus próximas carreras.'
  ],
  smsSent: [
    '¡Listo! Ya te enviamos el código por mensaje. Revísalo e ingrésalo para entrar.',
    '¡Ahí va el código, corazón! Revisa tus mensajes para confirmar tu número.',
    '¡Perfecto! Código enviado al teléfono. Apenas lo veas, escríbelo aquí para arrancar.',
    '¡Pendiente del teléfono! Ya te mandamos la clave de seguridad por mensaje para continuar.'
  ],
  online: [
    '¡Conectado! Ya estamos en línea listos para recibir pedidos.',
    '¡Activos en la vía! Pendiente que apenas salga una carrera te aviso de una vez.',
    '¡En línea y con toda la energía! Vamos a esperar ese primer despacho en Guayana.',
    '¡Todo listo! Ya estás visible para todos los comercios cercanos.',
    '¡Modo activo encendido! Que sea una excelente jornada para ti hoy.'
  ],
  offline: [
    'Turno en pausa por ahora. Tómate un respiro tranquilo.',
    'Listo, quedaste desconectado. Descansa un poquito y cuando quieras volvemos.',
    'Modo pausa activado. Aprovecha para recargar energías.',
    'Desconectado por los momentos. ¡Aquí te espero cuando vayas a rodar de nuevo!'
  ],
  lowBattery: [
    '¡Pendiente! Tu batería está por debajo del diez por ciento. Carga el teléfono por encima de diez para recibir pedidos.',
    '¡Ojo con la carga! Con menos de diez por ciento pausamos los pedidos. Conecta el cargador un momentito para seguir rodando.',
    '¡Cuidado con la batería! Súbela por encima del diez por ciento y enseguida volvemos a estar listos para recibir corridas.'
  ],
  phase1: [
    '¡Hola corazón! Arranca para el establecimiento a retirar el paquete. ¡Maneja con mucho cuidado!',
    '¡Vamos para el punto de retiro! Muestra el número en pantalla para que te entreguen el pedido.',
    '¡Primera parada, el establecimiento! Revisa la ruta en Google Maps y maneja tranquilo.',
    '¡Vamos para el local por ese paquete! Llega al establecimiento, enseña el código y seguimos para la entrega.',
    '¡A buscar el pedido en el establecimiento! Pendiente de la vía y con mucha precaución.',
    '¡Listo el despacho! Dirígete para el comercio emisor para retirar el encargo.'
  ],
  phase2: [
    '¡Muy bien! Ya tienes los datos del cliente. Verifica bien el paquete y dale salida para la entrega.',
    '¡Excelente! Revisa la dirección exacta, confirma el sellado del paquete y arrancamos para el destino.',
    '¡Paquete en mano! Chequea los detalles del destinatario y confirma para iniciar la ruta.',
    '¡Todo al día! Ahí tienes el contacto y la dirección del cliente. Confirma cuando estés listo para salir.',
    '¡Perfecto! Asegura bien el paquete en el bolso y toca confirmar para salir hacia el destino.',
    '¡Buenísimo! Ya desbloqueaste los datos de entrega. Revisa si hay notas y salimos para allá.'
  ],
  phase3: [
    '¡Vamos en ruta! Vas directo para la casa del cliente. Puedes abrir Google Maps para guiarte mejor.',
    '¡En camino para la entrega! Mantén la ruta abierta y maneja con calma por la avenida.',
    '¡Ya rodamos para la dirección del destino! Si quieres ver el tráfico en vivo, toca el botón de Google Maps.',
    '¡En ruta! Ya falta poco para entregar el pedido en la casa del cliente. Conduce seguro y avisa cuando llegues.',
    '¡Vamos directo para el domicilio del cliente! Tienes la ruta marcada y acceso directo a Google Maps.',
    '¡Ya vamos rumbo para el sector! Sigue las indicaciones y al llegar presiona He llegado al destino.'
  ],
  phase4: [
    '¡Llegaste! Pídele al cliente su código PIN de cuatro dígitos para cerrar la entrega.',
    '¡Excelente, ya estás en la casa del cliente! Confirma el PIN de seguridad de cuatro números.',
    '¡Listo, llegamos al destino! Que el cliente te dicte su PIN de cuatro dígitos para finalizar.',
    '¡En el punto exacto! Solicita el código PIN en la puerta para validar y cobrar tu ruta.',
    '¡Llegada confirmada! Anota aquí los cuatro numeritos del PIN que tiene el cliente.',
    '¡Último paso! Pide el PIN de verificación al destinatario para cerrar esta entrega con éxito.'
  ],
  orderSuccess: [
    '¡Buenísimo! Entrega completada con éxito. ¡Hiciste un excelente trabajo!',
    '¡Qué éxito! Carrera cerrada y ganancia sumada para tu billetera.',
    '¡Así se hace! Paquete entregado perfectamente. ¡Vamos para la próxima!',
    '¡Excelente trabajo! Otra ruta completada en Ciudad Guayana.',
    '¡Genial! PIN confirmado y entrega lista. ¡Seguimos sumando!',
    '¡Todo entregado a tiempo! Ganancia acreditada para tu cuenta.'
  ],
  trafficRed: [
    '¡En sus marcas!',
    '¡Atentos, en sus marcas!',
    '¡Pendientes, en sus marcas!',
    '¡En sus marcas, listos para salir!'
  ],
  trafficYellow: [
    '¿Listos?',
    '¿Listo? ¡Ya salimos!',
    '¿Preparados?',
    '¿Todo listo?'
  ],
  trafficGreen: [
    '¡Go! ¡Vámonos!',
    '¡Go! ¡Con todo el éxito!',
    '¡Go! ¡Arranca con cuidado!',
    '¡Go! ¡Vamos para la ruta!'
  ]
} as const;

class SoundEngine {
  private ctx: AudioContext | null = null;
  private cachedVoices: SpeechSynthesisVoice[] = [];
  private activeUtterances: SpeechSynthesisUtterance[] = [];
  private pendingSpeakTimer: ReturnType<typeof setTimeout> | null = null;
  private watchdogTimer: ReturnType<typeof setTimeout> | null = null;
  private activeSourceNode: AudioBufferSourceNode | null = null;
  private activeAudioElement: HTMLAudioElement | null = null;
  private activeAbortController: AbortController | null = null;
  private audioBufferCache = new Map<string, AudioBuffer>();
  private lastPickedByCategory = new Map<string, number>();
  private recentTtsTimestamps: number[] = [];
  private clientTtsCooldownUntil = 0;
  private speechGenerationId = 0;
  private unlocked = false;
  private selectedVoiceId: string = DEFAULT_VOICE_ID;
  private trafficSet: { red: string; yellow: string; green: string } = {
    red: VENEZUELAN_VOCABULARY.trafficRed[0],
    yellow: VENEZUELAN_VOCABULARY.trafficYellow[0],
    green: VENEZUELAN_VOCABULARY.trafficGreen[0]
  };

  constructor() {
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem('gd_selected_voice_id_v1');
        const saved = localStorage.getItem(VOICE_STORAGE_KEY);
        if (saved) {
          this.selectedVoiceId = getVoicePresetById(saved).id;
        } else {
          this.selectedVoiceId = DEFAULT_VOICE_ID;
        }
      } catch {
        // ignore storage restrictions
      }

      if ('speechSynthesis' in window) {
        this.initVoices();
        window.speechSynthesis.onvoiceschanged = () => {
          this.initVoices();
        };
      }

      const unlockOnce = () => {
        this.unlock();
      };
      window.addEventListener('pointerdown', unlockOnce, { passive: true, once: true });
      window.addEventListener('touchstart', unlockOnce, { passive: true, once: true });
      window.addEventListener('keydown', unlockOnce, { passive: true, once: true });
    }
  }

  getSelectedVoiceId(): string {
    return this.selectedVoiceId;
  }

  getSelectedVoice(): VoicePreset {
    return getVoicePresetById(this.selectedVoiceId);
  }

  setSelectedVoiceId(voiceId: string): VoicePreset {
    const preset = getVoicePresetById(voiceId);
    this.selectedVoiceId = preset.id;
    try {
      if (typeof window !== 'undefined') {
        localStorage.setItem(VOICE_STORAGE_KEY, preset.id);
      }
    } catch {
      // ignore
    }
    return preset;
  }

  getRemainingCooldownSeconds(): number {
    const now = Date.now();
    if (now >= this.clientTtsCooldownUntil) return 0;
    return Math.ceil((this.clientTtsCooldownUntil - now) / 1000);
  }

  private pickVaried(category: keyof typeof VENEZUELAN_VOCABULARY): string {
    const options: readonly string[] = VENEZUELAN_VOCABULARY[category];
    if (!options || options.length === 0) return '';
    if (options.length === 1) return options[0];

    const lastIdx = this.lastPickedByCategory.get(category);
    let nextIdx = Math.floor(Math.random() * options.length);
    if (nextIdx === lastIdx) {
      nextIdx = (nextIdx + 1 + Math.floor(Math.random() * (options.length - 1))) % options.length;
    }
    this.lastPickedByCategory.set(category, nextIdx);
    return options[nextIdx];
  }

  private initVoices(): SpeechSynthesisVoice[] {
    try {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        const list = window.speechSynthesis.getVoices() || [];
        if (list.length > 0) {
          this.cachedVoices = list;
        }
        return this.cachedVoices;
      }
    } catch {
      // ignore
    }
    return this.cachedVoices;
  }

  private getContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  /**
   * Desbloquea Web Audio API y carga voces sin ensuciar la cola de speechSynthesis con silencios falsos.
   */
  unlock() {
    try {
      const ctx = this.getContext();
      if (ctx) {
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        // Play a tiny silent Web Audio buffer once to permanently unlock iOS/Android WebView audio
        if (!this.unlocked) {
          try {
            const buffer = ctx.createBuffer(1, 1, 22050);
            const src = ctx.createBufferSource();
            src.buffer = buffer;
            src.connect(ctx.destination);
            src.start(0);
          } catch {
            // ignore
          }
        }
      }

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        this.initVoices();
        if (window.speechSynthesis.paused) {
          window.speechSynthesis.resume();
        }
      }

      if (!this.unlocked) {
        this.unlocked = true;
      }
    } catch {
      // ignore
    }
  }

  // Trigger gentle haptic vibration
  vibrate(pattern: number | number[] = 50) {
    if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
      try {
        navigator.vibrate(pattern);
      } catch {
        // Ignored if unsupported
      }
    }
  }

  // Positive state advancement chime (e.g. Llegado, Paquete recibido)
  playAdvanceChime() {
    this.vibrate([40, 50, 40]);
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(523.25, now); // C5
      osc.frequency.exponentialRampToValueAtTime(783.99, now + 0.18); // G5

      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.36);
    } catch {
      // Audio may be blocked until user interaction
    }
  }

  // Race-style subtle beep synced with Traffic Light phases
  playTrafficBeep(phase: TrafficPhase) {
    this.vibrate(phase === 'green' ? [45, 30, 80] : 30);
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      if (phase === 'green') {
        [659.25, 987.77].forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now + idx * 0.05);
          gain.gain.setValueAtTime(0.14, now + idx * 0.05);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + idx * 0.05);
          osc.stop(now + 0.38);
        });
        return;
      }

      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(phase === 'red' ? 440 : 554.37, now);
      gain.gain.setValueAtTime(0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.18);
    } catch {
      // ignore
    }
  }

  // Triumphant delivery completion sound
  playCompleteDelivery() {
    this.vibrate([80, 50, 120]);
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const notes = [523.25, 659.25, 783.99, 1046.5];

      notes.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const noteStart = now + idx * 0.1;

        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, noteStart);

        gain.gain.setValueAtTime(0.18, noteStart);
        gain.gain.exponentialRampToValueAtTime(0.001, noteStart + 0.4);

        osc.connect(gain);
        gain.connect(ctx.destination);

        osc.start(noteStart);
        osc.stop(noteStart + 0.42);
      });
    } catch {
      // Handled
    }
  }

  // Incoming order alert chime with vibration
  playNewOrderAlert() {
    try {
      this.vibrate([100, 50, 100, 50, 150]);
      const ctx = this.getContext();
      if (!ctx || ctx.state === 'closed') return;

      const now = ctx.currentTime;
      const freqs = [587.33, 880, 1174.66];
      freqs.forEach((freq, idx) => {
        try {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          const start = Math.max(now, 0.01) + idx * 0.12;

          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, start);

          gain.gain.setValueAtTime(0.18, start);
          gain.gain.linearRampToValueAtTime(0.0001, start + 0.3);

          osc.connect(gain);
          gain.connect(ctx.destination);

          osc.start(start);
          osc.stop(start + 0.32);
        } catch {
          // Ignore individual oscillator error
        }
      });
    } catch (e) {
      console.warn('Silent audio fallback for alert chime:', e);
    }
  }

  // Soft notification / click sound
  playNotification() {
    this.vibrate(35);
    const ctx = this.getContext();
    if (!ctx) return;

    try {
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(659.25, now);
      osc.frequency.setValueAtTime(880, now + 0.08);

      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);

      osc.connect(gain);
      gain.connect(ctx.destination);

      osc.start(now);
      osc.stop(now + 0.22);
    } catch {
      // Handled
    }
  }

  private selectVoiceForPreset(preset: VoicePreset): SpeechSynthesisVoice | undefined {
    const voices = this.initVoices();
    if (!voices || voices.length === 0) return undefined;

    const isMaleVoiceName = (name: string) =>
      /\b(jorge|diego|carlos|miguel|pablo|raul|raúl|enrique|alvaro|álvaro|tomas|tomás|mateo|juan|pedro|male|hombre|enrico)\b/i.test(
        name
      );

    const isFemaleHint = (name: string) =>
      /\b(female|mujer|paola|salome|salomé|camila|sofia|sofía|paulina|sabina|monica|mónica|helena|laura|lucia|lucía|mia|rosa|paloma|penelope|penélope|elena|valeria|isabela|andrea|mariana|carolina|natural|neural)\b/i.test(
        name
      );

    if (preset.preferMaleLocal) {
      const spanishMale = voices.find((v) => {
        const lang = (v.lang || '').toLowerCase();
        const name = (v.name || '').toLowerCase();
        return lang.startsWith('es') && isMaleVoiceName(name);
      });
      if (spanishMale) return spanishMale;
    }

    // 1. Español de Venezuela femenino
    const veFemale = voices.find((v) => {
      const lang = (v.lang || '').toLowerCase();
      const name = (v.name || '').toLowerCase();
      return (
        (lang === 'es-ve' || lang.startsWith('es-ve') || name.includes('venezuela')) &&
        !isMaleVoiceName(name)
      );
    });
    if (veFemale) return veFemale;

    // 2. Voces femeninas latinoamericanas cercanas al acento venezolano
    const latinFemale = voices.find((v) => {
      const lang = (v.lang || '').toLowerCase();
      const name = (v.name || '').toLowerCase();
      const isSpanish = lang.startsWith('es');
      const isWarmLatam =
        lang.includes('co') ||
        lang.includes('pa') ||
        lang.includes('pr') ||
        lang.includes('do') ||
        lang.includes('419') ||
        lang.includes('us') ||
        lang.includes('mx');
      return isSpanish && isWarmLatam && !isMaleVoiceName(name) && (isFemaleHint(name) || !name.includes('male'));
    });
    if (latinFemale) return latinFemale;

    // 3. Cualquier voz femenina en español
    const anySpanishFemale = voices.find((v) => {
      const lang = (v.lang || '').toLowerCase();
      const name = (v.name || '').toLowerCase();
      return lang.startsWith('es') && !isMaleVoiceName(name);
    });
    if (anySpanishFemale) return anySpanishFemale;

    // 4. Fallback a cualquier voz en español
    return voices.find((v) => (v.lang || '').toLowerCase().startsWith('es'));
  }

  private stopCurrentVoice() {
    if (this.pendingSpeakTimer) {
      clearTimeout(this.pendingSpeakTimer);
      this.pendingSpeakTimer = null;
    }
    if (this.watchdogTimer) {
      clearTimeout(this.watchdogTimer);
      this.watchdogTimer = null;
    }
    if (this.activeAbortController) {
      try {
        this.activeAbortController.abort();
      } catch {
        // ignore
      }
      this.activeAbortController = null;
    }
    if (this.activeSourceNode) {
      try {
        this.activeSourceNode.onended = null;
        this.activeSourceNode.stop();
      } catch {
        // ignore
      }
      this.activeSourceNode = null;
    }
    if (this.activeAudioElement) {
      try {
        this.activeAudioElement.pause();
        this.activeAudioElement.src = '';
      } catch {
        // ignore
      }
      this.activeAudioElement = null;
    }
  }

  private base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes.buffer;
  }

  private getPersistentCacheUrl(cacheKey: string): string {
    return `https://tts-cache.local/${encodeURIComponent(cacheKey)}`;
  }

  private async getFromPersistentCache(cacheKey: string): Promise<ArrayBuffer | null> {
    if (typeof window === 'undefined' || !('caches' in window)) return null;
    try {
      const cache = await window.caches.open(VOICE_PERSISTENT_CACHE_NAME);
      const match = await cache.match(this.getPersistentCacheUrl(cacheKey));
      if (!match) return null;
      return await match.arrayBuffer();
    } catch {
      return null;
    }
  }

  private async saveToPersistentCache(cacheKey: string, wavBuffer: ArrayBuffer): Promise<void> {
    if (typeof window === 'undefined' || !('caches' in window)) return;
    try {
      const cache = await window.caches.open(VOICE_PERSISTENT_CACHE_NAME);
      const response = new Response(wavBuffer.slice(0), {
        headers: { 'Content-Type': 'audio/wav' }
      });
      await cache.put(this.getPersistentCacheUrl(cacheKey), response);
    } catch {
      // Ignore storage quota or sandbox cache errors
    }
  }

  private canAttemptRemoteTts(): boolean {
    const now = Date.now();
    if (now < this.clientTtsCooldownUntil) return false;
    this.recentTtsTimestamps = this.recentTtsTimestamps.filter(
      (ts) => now - ts < CLIENT_TTS_WINDOW_MS
    );
    return this.recentTtsTimestamps.length < CLIENT_TTS_MAX_PER_WINDOW;
  }

  private recordRemoteTtsAttempt() {
    const now = Date.now();
    this.recentTtsTimestamps = this.recentTtsTimestamps.filter(
      (ts) => now - ts < CLIENT_TTS_WINDOW_MS
    );
    this.recentTtsTimestamps.push(now);
  }

  private storeMemoryAudioBuffer(cacheKey: string, decoded: AudioBuffer) {
    if (this.audioBufferCache.size >= VOICE_MEMORY_CACHE_LIMIT) {
      const oldestKey = this.audioBufferCache.keys().next().value;
      if (oldestKey) this.audioBufferCache.delete(oldestKey);
    }
    this.audioBufferCache.set(cacheKey, decoded);
  }

  private async hydrateCacheBufferFromStorage(cacheKey: string): Promise<void> {
    if (this.audioBufferCache.has(cacheKey)) return;
    const ctx = this.getContext();
    if (!ctx) return;
    const stored = await this.getFromPersistentCache(cacheKey);
    if (!stored) return;
    try {
      const decoded = await ctx.decodeAudioData(stored.slice(0));
      this.storeMemoryAudioBuffer(cacheKey, decoded);
    } catch {
      // ignore corrupted cache entry
    }
  }

  private buildVoiceCacheKey(preset: VoicePreset, mood: VoiceMood, text: string): string {
    return `${preset.id}::${preset.geminiVoiceName}::${mood}::${text}`;
  }

  private async fetchAndDecodeVoice(
    text: string,
    mood: VoiceMood,
    preset: VoicePreset,
    signal?: AbortSignal
  ): Promise<{ buffer: AudioBuffer | null; base64?: string }> {
    const cacheKey = this.buildVoiceCacheKey(preset, mood, text);
    const memCached = this.audioBufferCache.get(cacheKey);
    if (memCached) {
      return { buffer: memCached };
    }

    const ctx = this.getContext();
    const persistedRaw = await this.getFromPersistentCache(cacheKey);
    if (persistedRaw && ctx) {
      try {
        const decoded = await ctx.decodeAudioData(persistedRaw.slice(0));
        this.storeMemoryAudioBuffer(cacheKey, decoded);
        return { buffer: decoded };
      } catch {
        // Fallback to network/WebSpeech below
      }
    }

    if (preset.engine === 'local') {
      throw new Error('Local voice preset selected');
    }

    if (!this.canAttemptRemoteTts()) {
      throw new Error('TTS client budget or cooldown active');
    }

    this.recordRemoteTtsAttempt();

    const resp = await fetch('/api/voice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text,
        mood,
        voiceId: preset.id,
        voiceName: preset.geminiVoiceName
      }),
      signal
    });

    if (resp.status === 429) {
      let retrySec = Number(resp.headers.get('Retry-After')) || 60;
      try {
        const errBody = (await resp.json()) as { retryAfterSeconds?: number };
        if (typeof errBody?.retryAfterSeconds === 'number' && errBody.retryAfterSeconds > 0) {
          retrySec = errBody.retryAfterSeconds;
        }
      } catch {
        // use header/default
      }
      this.clientTtsCooldownUntil = Date.now() + Math.min(120, Math.max(15, retrySec)) * 1000;
      throw new Error('TTS rate limited');
    }

    if (resp.status === 503) {
      this.clientTtsCooldownUntil = Date.now() + 300_000;
      throw new Error('TTS unavailable');
    }

    if (!resp.ok) {
      throw new Error(`TTS HTTP ${resp.status}`);
    }

    const data = (await resp.json()) as { audioBase64?: string };
    if (!data?.audioBase64) {
      throw new Error('Missing audioBase64');
    }

    const raw = this.base64ToArrayBuffer(data.audioBase64);
    void this.saveToPersistentCache(cacheKey, raw);

    if (!ctx) {
      return { buffer: null, base64: data.audioBase64 };
    }

    const decoded = await ctx.decodeAudioData(raw.slice(0));
    this.storeMemoryAudioBuffer(cacheKey, decoded);
    return { buffer: decoded, base64: data.audioBase64 };
  }

  private playDecodedAudioBuffer(buffer: AudioBuffer, myGenId: number, onEnd?: () => void): boolean {
    const ctx = this.getContext();
    if (!ctx) return false;
    if (myGenId !== this.speechGenerationId) return false;

    try {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(1.22, ctx.currentTime);

      source.connect(gain);
      gain.connect(ctx.destination);

      this.activeSourceNode = source;
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        if (this.activeSourceNode === source) {
          this.activeSourceNode = null;
        }
        if (onEnd) onEnd();
      };

      source.onended = done;
      this.watchdogTimer = setTimeout(done, Math.ceil(buffer.duration * 1000) + 600);
      source.start(0);
      return true;
    } catch {
      return false;
    }
  }

  private speakWithWebSpeech(
    text: string,
    myGenId: number,
    preset: VoicePreset,
    onEnd?: () => void
  ) {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      if (onEnd) onEnd();
      return;
    }

    let completed = false;
    const finish = () => {
      if (completed) return;
      completed = true;
      if (this.watchdogTimer) {
        clearTimeout(this.watchdogTimer);
        this.watchdogTimer = null;
      }
      if (onEnd) onEnd();
    };

    const runSpeak = () => {
      if (myGenId !== this.speechGenerationId) {
        finish();
        return;
      }
      try {
        const synth = window.speechSynthesis;
        if (synth.paused) {
          synth.resume();
        }

        const utterance = new SpeechSynthesisUtterance(text);
        utterance.rate = preset.localRate;
        utterance.pitch = preset.localPitch;
        utterance.volume = 1.0;

        const selectedVoice = this.selectVoiceForPreset(preset);
        if (selectedVoice) {
          utterance.voice = selectedVoice;
          utterance.lang = selectedVoice.lang || 'es-VE';
        } else {
          utterance.lang = 'es-VE';
        }

        utterance.onend = () => {
          this.activeUtterances = this.activeUtterances.filter((u) => u !== utterance);
          finish();
        };
        utterance.onerror = () => {
          this.activeUtterances = this.activeUtterances.filter((u) => u !== utterance);
          finish();
        };

        this.activeUtterances.push(utterance);
        this.watchdogTimer = setTimeout(finish, 7500);
        synth.speak(utterance);
      } catch {
        finish();
      }
    };

    try {
      const synth = window.speechSynthesis;
      if (synth.speaking || synth.pending) {
        synth.cancel();
        this.pendingSpeakTimer = setTimeout(runSpeak, 85);
      } else {
        runSpeak();
      }
    } catch {
      runSpeak();
    }
  }

  /**
   * Voz seleccionada por el usuario (por defecto Kore · Niña Dulce Venezolana):
   * 1. Reproduce desde caché RAM o CacheStorage persistente (0ms, sin consumo de cuota) si ya fue sintetizado.
   * 2. Si no está en caché y el presupuesto cliente (máx 2 req / 65s) lo permite, solicita `/api/voice`.
   * 3. Si está en cooldown 429, offline, es modo local o es cuenta regresiva rápida, usa Web Speech API al instante.
   */
  private normalizePara(text: string): string {
    return text
      .replace(/\bpa['’]?\s+/gi, 'para ')
      .replace(/\bpal\b/gi, 'para el')
      .replace(/\s+/g, ' ')
      .trim();
  }

  speakVenezuelanSweetVoice(
    text: string,
    onEnd?: () => void,
    options?: { mood?: VoiceMood; immediateFallbackIfUncached?: boolean; presetOverride?: VoicePreset }
  ) {
    const cleanText = this.normalizePara(text);
    if (!cleanText) {
      if (onEnd) onEnd();
      return;
    }

    const mood: VoiceMood = options?.mood || 'normal';
    const preset = options?.presetOverride || this.getSelectedVoice();
    const myGenId = ++this.speechGenerationId;
    this.stopCurrentVoice();

    if (preset.engine === 'local') {
      this.speakWithWebSpeech(cleanText, myGenId, preset, onEnd);
      return;
    }

    const cacheKey = this.buildVoiceCacheKey(preset, mood, cleanText);
    const cachedBuffer = this.audioBufferCache.get(cacheKey);
    if (cachedBuffer) {
      const played = this.playDecodedAudioBuffer(cachedBuffer, myGenId, onEnd);
      if (played) return;
    }

    // For tight traffic-light countdown cues if not already cached in RAM/storage:
    // speak immediately with local voice WITHOUT bursting 3 simultaneous /api/voice calls.
    if (options?.immediateFallbackIfUncached) {
      this.speakWithWebSpeech(cleanText, myGenId, preset, onEnd);
      return;
    }

    const controller = new AbortController();
    this.activeAbortController = controller;
    const timeoutId = setTimeout(() => controller.abort(), 9500);

    void this.fetchAndDecodeVoice(cleanText, mood, preset, controller.signal)
      .then((res) => {
        clearTimeout(timeoutId);
        if (myGenId !== this.speechGenerationId) return;

        if (res.buffer && this.playDecodedAudioBuffer(res.buffer, myGenId, onEnd)) {
          return;
        }
        if (res.base64) {
          const audio = new Audio(`data:audio/wav;base64,${res.base64}`);
          this.activeAudioElement = audio;
          audio.onended = () => {
            if (this.activeAudioElement === audio) this.activeAudioElement = null;
            if (onEnd) onEnd();
          };
          audio.onerror = () => {
            if (this.activeAudioElement === audio) this.activeAudioElement = null;
            this.speakWithWebSpeech(cleanText, myGenId, preset, onEnd);
          };
          audio.play().catch(() => {
            this.speakWithWebSpeech(cleanText, myGenId, preset, onEnd);
          });
          return;
        }
        this.speakWithWebSpeech(cleanText, myGenId, preset, onEnd);
      })
      .catch(() => {
        clearTimeout(timeoutId);
        if (myGenId !== this.speechGenerationId) return;
        this.speakWithWebSpeech(cleanText, myGenId, preset, onEnd);
      });
  }

  /**
   * Reproduce la muestra de cualquier voz del catálogo para que el usuario compare y elija.
   */
  previewVoicePreset(
    presetId: string,
    onEnd?: (result: { engineUsed: 'gemini' | 'local'; cooldownSec: number }) => void
  ) {
    this.unlock();
    const preset = getVoicePresetById(presetId);
    const willUseLocal =
      preset.engine === 'local' ||
      (!this.audioBufferCache.has(this.buildVoiceCacheKey(preset, 'normal', this.normalizePara(preset.samplePhrase))) &&
        !this.canAttemptRemoteTts());
    const engineUsed: 'gemini' | 'local' = willUseLocal ? 'local' : 'gemini';
    const cooldownSec = this.getRemainingCooldownSeconds();

    this.speakVenezuelanSweetVoice(
      preset.samplePhrase,
      () => {
        if (onEnd) onEnd({ engineUsed, cooldownSec: this.getRemainingCooldownSeconds() });
      },
      { presetOverride: preset }
    );
    return { engineUsed, cooldownSec };
  }

  /**
   * Prepara un trío fresco en venezolano para el semáforo ("en sus marcas", "listo", "GO")
   * hidratando solo desde almacenamiento local persistente para no disparar ráfagas de cuota TTS.
   */
  prepareTrafficLightSet(): { red: string; yellow: string; green: string } {
    this.trafficSet = {
      red: this.pickVaried('trafficRed'),
      yellow: this.pickVaried('trafficYellow'),
      green: this.pickVaried('trafficGreen')
    };

    const preset = this.getSelectedVoice();
    void this.hydrateCacheBufferFromStorage(this.buildVoiceCacheKey(preset, 'race', this.trafficSet.red));
    void this.hydrateCacheBufferFromStorage(this.buildVoiceCacheKey(preset, 'race', this.trafficSet.yellow));
    void this.hydrateCacheBufferFromStorage(this.buildVoiceCacheKey(preset, 'race', this.trafficSet.green));

    return this.trafficSet;
  }

  playTrafficLightCue(phase: TrafficPhase): string {
    this.playTrafficBeep(phase);
    const phrase = this.trafficSet[phase];
    this.speakVenezuelanSweetVoice(phrase, undefined, {
      mood: 'race',
      immediateFallbackIfUncached: true
    });
    return phrase;
  }

  // Alias compatible
  speakFemaleVoice(text: string, onEnd?: () => void) {
    this.speakVenezuelanSweetVoice(text, onEnd);
  }

  // Prueba directa de la voz femenina venezolana (variada cada vez)
  speakVoiceSample(onEnd?: () => void) {
    this.speakVenezuelanSweetVoice(this.pickVaried('voiceSample'), onEnd);
  }

  // Bienvenida al abrir o completar registro
  speakWelcomeGreeting(name?: string) {
    const firstName = name?.trim().split(' ')[0];
    if (firstName) {
      const template = this.pickVaried('welcomeNamed');
      this.speakVenezuelanSweetVoice(template.replace('{name}', firstName));
      return;
    }
    this.speakVenezuelanSweetVoice(this.pickVaried('welcomeAnon'));
  }

  // Aviso cuando se envía el código SMS
  speakSmsCodeSent() {
    this.speakVenezuelanSweetVoice(this.pickVaried('smsSent'));
  }

  // Indicaciones variadas con toque venezolano por fase
  speakPhase1() {
    this.speakVenezuelanSweetVoice(this.pickVaried('phase1'));
  }

  speakPhase2() {
    this.speakVenezuelanSweetVoice(this.pickVaried('phase2'));
  }

  speakPhase3() {
    this.speakVenezuelanSweetVoice(this.pickVaried('phase3'));
  }

  speakPhase4() {
    this.speakVenezuelanSweetVoice(this.pickVaried('phase4'));
  }

  speakOrderSuccess() {
    this.speakVenezuelanSweetVoice(this.pickVaried('orderSuccess'), undefined, {
      mood: 'celebration'
    });
  }

  speakOnlineStatus(isOnline: boolean) {
    if (isOnline) {
      this.speakVenezuelanSweetVoice(this.pickVaried('online'));
    } else {
      this.speakVenezuelanSweetVoice(this.pickVaried('offline'));
    }
  }

  speakLowBatteryWarning() {
    this.speakVenezuelanSweetVoice(this.pickVaried('lowBattery'));
  }
}

export const soundEngine = new SoundEngine();
