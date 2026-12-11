import Anthropic from '@anthropic-ai/sdk';

let client: Anthropic | null = null;

// No se valida al arrancar el server: es una funcionalidad opcional, no
// queremos tirar abajo el resto de la app si todavía no se cargó la key.
export const getClaudeClient = (): Anthropic => {
  if (!process.env.ANTHROPIC_API_KEY) {
    throw new Error('ANTHROPIC_API_KEY no configurada');
  }
  if (!client) {
    client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  }
  return client;
};

export const ASISTENTE_MODEL = 'claude-haiku-4-5-20251001';
