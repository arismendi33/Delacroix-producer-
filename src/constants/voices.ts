export type GeminiPrebuiltVoice = 'Kore' | 'Zephyr' | 'Puck' | 'Charon' | 'Fenrir';

export interface VoicePreset {
  id: string;
  name: string;
  shortLabel: string;
  engineLabel: string;
  genderLabel: string;
  description: string;
  geminiVoiceName: GeminiPrebuiltVoice;
  engine: 'gemini' | 'local';
  styleBase: string;
  localPitch: number;
  localRate: number;
  preferMaleLocal?: boolean;
  samplePhrase: string;
  isDefault?: boolean;
}

export const DEFAULT_VOICE_ID = 'kore_nina';
export const VOICE_STORAGE_KEY = 'gd_selected_voice_id_v2';

export const VOICE_CATALOG: VoicePreset[] = [
  {
    id: 'kore_nina',
    name: 'Niña Dulce Venezolana',
    shortLabel: 'Kore · Infantil',
    engineLabel: 'Gemini TTS · Kore',
    genderLabel: 'Infantil Femenina',
    description: 'Tu primera voz favorita: voz dulce de niña venezolana, tierna y natural.',
    geminiVoiceName: 'Kore',
    engine: 'gemini',
    styleBase: 'Sweet, bright, tender childlike young girl voice with a warm friendly tone speaking clear natural Venezuelan Spanish',
    localPitch: 1.44,
    localRate: 1.02,
    samplePhrase: '¡Hola corazón! Soy tu voz de niña de Go Delivery, lista para acompañarte para toda Ciudad Guayana.',
    isDefault: true
  },
  {
    id: 'zephyr_juvenil',
    name: 'Chica Fresca y Amigable',
    shortLabel: 'Zephyr · Juvenil',
    engineLabel: 'Gemini TTS · Zephyr',
    genderLabel: 'Femenina Juvenil',
    description: 'Voz femenina suave, fresca y relajada para rutas diarias.',
    geminiVoiceName: 'Zephyr',
    engine: 'gemini',
    styleBase: 'Warm, smooth, friendly young Venezuelan woman voice, natural, clear and relaxed for GPS navigation',
    localPitch: 1.16,
    localRate: 1.03,
    samplePhrase: '¡Hola! Soy Zephyr. Te guío con voz suave y clara para que llegues rápido a la casa del cliente.'
  },
  {
    id: 'kore_calida',
    name: 'Copiloto Femenina Natural',
    shortLabel: 'Kore · Adulta Cálida',
    engineLabel: 'Gemini TTS · Kore',
    genderLabel: 'Femenina Adulta',
    description: 'Misma claridad de Kore pero con tono femenino adulto más sereno y cercano.',
    geminiVoiceName: 'Kore',
    engine: 'gemini',
    styleBase: 'Warm, sweet, natural adult Venezuelan female co-pilot voice with clear conversational diction',
    localPitch: 1.06,
    localRate: 1.0,
    samplePhrase: '¡Qué alegría rodar contigo hoy! Ya tenemos el pedido listo para salir hacia el destino.'
  },
  {
    id: 'puck_dinamica',
    name: 'Dinámica y Entusiasta',
    shortLabel: 'Puck · Enérgica',
    engineLabel: 'Gemini TTS · Puck',
    genderLabel: 'Juvenil Enérgica',
    description: 'Voz pícara y motivadora, con mucha chispa para arrancar cada carrera.',
    geminiVoiceName: 'Puck',
    engine: 'gemini',
    styleBase: 'Upbeat, bright, energetic Venezuelan Spanish narrator voice with cheerful enthusiasm',
    localPitch: 1.02,
    localRate: 1.06,
    samplePhrase: '¡En sus marcas, listos, GO! Tenemos nueva carrera disponible para Alta Vista.'
  },
  {
    id: 'charon_serena',
    name: 'Serena y Pausada',
    shortLabel: 'Charon · Profunda',
    engineLabel: 'Gemini TTS · Charon',
    genderLabel: 'Masculina Serena',
    description: 'Tono profundo, calmado y fácil de escuchar incluso con ruido de calle.',
    geminiVoiceName: 'Charon',
    engine: 'gemini',
    styleBase: 'Calm, deep, reassuring Venezuelan Spanish guide voice with steady clear articulation',
    localPitch: 0.9,
    localRate: 0.96,
    preferMaleLocal: true,
    samplePhrase: 'Ruta confirmada. Maneja tranquilo para el establecimiento y valida el código al llegar.'
  },
  {
    id: 'fenrir_firme',
    name: 'Firme y Directa',
    shortLabel: 'Fenrir · Locutor',
    engineLabel: 'Gemini TTS · Fenrir',
    genderLabel: 'Masculina Firme',
    description: 'Voz masculina grave, directa y enérgica estilo locutor.',
    geminiVoiceName: 'Fenrir',
    engine: 'gemini',
    styleBase: 'Confident, clear, resonant Venezuelan male voice speaking natural Spanish',
    localPitch: 0.84,
    localRate: 1.0,
    preferMaleLocal: true,
    samplePhrase: 'Pedido asignado en Ciudad Guayana. Sigue las indicaciones para completar tu entrega.'
  },
  {
    id: 'local_instantanea',
    name: 'Voz Local Instantánea',
    shortLabel: 'Dispositivo · Sin Límite',
    engineLabel: 'Sistema del Teléfono',
    genderLabel: 'Femenina Local',
    description: 'Usa la voz integrada de tu teléfono al instante, sin consumir cuota ni internet.',
    geminiVoiceName: 'Kore',
    engine: 'local',
    styleBase: 'Local browser speech synthesis',
    localPitch: 1.32,
    localRate: 1.02,
    samplePhrase: '¡Hola! Esta es la voz instantánea de tu teléfono, siempre activa para todas tus rutas.'
  }
];

export function getVoicePresetById(id?: string | null): VoicePreset {
  return VOICE_CATALOG.find((v) => v.id === id) || VOICE_CATALOG[0];
}
