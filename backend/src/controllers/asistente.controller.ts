import { Request, Response } from 'express';
import Anthropic from '@anthropic-ai/sdk';
import { getClaudeClient, ASISTENTE_MODEL } from '../lib/claude';
import { prisma } from '../lib/prisma';
import * as agenda from '../services/agenda.service';
import { ErrorDeAgenda } from '../services/agenda.service';

const TOOLS: Anthropic.Tool[] = [
  {
    name: 'buscar_pacientes',
    description: 'Busca pacientes existentes por nombre, apellido o DNI. Usalo antes de crear_turno si no tenés el pacienteId.',
    input_schema: {
      type: 'object',
      properties: { query: { type: 'string', description: 'Nombre, apellido o DNI a buscar' } },
      required: ['query']
    }
  },
  {
    name: 'crear_paciente',
    description: 'Da de alta un paciente nuevo que todavía no existe en el sistema.',
    input_schema: {
      type: 'object',
      properties: {
        nombre: { type: 'string' },
        apellido: { type: 'string' },
        dni: { type: 'string' },
        telefono: { type: 'string' },
        email: { type: 'string' },
        coberturaMedica: { type: 'string' }
      },
      required: ['nombre', 'apellido', 'dni']
    }
  },
  {
    name: 'listar_profesionales',
    description: 'Lista los profesionales del centro con su especialidad y disponibilidad horaria configurada (diaSemana: 0=domingo..6=sábado).',
    input_schema: { type: 'object', properties: {} }
  },
  {
    name: 'listar_turnos',
    description: 'Lista turnos existentes, para ver la agenda de un día, de un profesional o de un paciente. Las fechas son ISO 8601.',
    input_schema: {
      type: 'object',
      properties: {
        profesionalId: { type: 'string' },
        pacienteId: { type: 'string' },
        fechaInicio: { type: 'string', description: 'ISO 8601 con offset -03:00, inicio del rango' },
        fechaFin: { type: 'string', description: 'ISO 8601 con offset -03:00, fin del rango' }
      }
    }
  },
  {
    name: 'resumen_agenda_dia',
    description: 'Da un resumen de la agenda de un día puntual para un profesional: lista de turnos (hora, paciente, estado) y los huecos libres dentro de su horario de atención configurado. Usalo para pedidos como "¿cómo está mi agenda de mañana?" o "¿qué huecos libres tengo el jueves?".',
    input_schema: {
      type: 'object',
      properties: {
        fecha: { type: 'string', description: 'Fecha a resumir, formato AAAA-MM-DD' },
        profesionalId: { type: 'string', description: 'Opcional: si no se da, se usa el profesional que está hablando' }
      },
      required: ['fecha']
    }
  },
  {
    name: 'crear_turno',
    description: 'Agenda un turno nuevo para un paciente con un profesional. Respeta la disponibilidad horaria configurada y no permite solapamientos.',
    input_schema: {
      type: 'object',
      properties: {
        pacienteId: { type: 'string' },
        profesionalId: { type: 'string' },
        fechaHoraInicio: { type: 'string', description: 'ISO 8601 con offset -03:00 (hora de Argentina)' },
        fechaHoraFin: { type: 'string', description: 'ISO 8601 con offset -03:00 (hora de Argentina)' },
        motivoConsulta: { type: 'string' }
      },
      required: ['pacienteId', 'profesionalId', 'fechaHoraInicio', 'fechaHoraFin']
    }
  },
  {
    name: 'reprogramar_turno',
    description: 'Cambia la fecha/hora de un turno existente (no cancelado ni finalizado).',
    input_schema: {
      type: 'object',
      properties: {
        turnoId: { type: 'string' },
        fechaHoraInicio: { type: 'string', description: 'ISO 8601 con offset -03:00 (hora de Argentina)' },
        fechaHoraFin: { type: 'string', description: 'ISO 8601 con offset -03:00 (hora de Argentina)' }
      },
      required: ['turnoId', 'fechaHoraInicio', 'fechaHoraFin']
    }
  },
  {
    name: 'cancelar_turno',
    description: 'Cancela un turno (no lo elimina, queda con estado CANCELADO). No funciona sobre turnos ya finalizados.',
    input_schema: {
      type: 'object',
      properties: { turnoId: { type: 'string' } },
      required: ['turnoId']
    }
  }
];

const ejecutarHerramienta = async (
  nombre: string,
  input: any,
  ctx: { centroMedicoId: string; profesionalId?: string | null }
): Promise<any> => {
  switch (nombre) {
    case 'buscar_pacientes':
      return agenda.buscarPacientes(ctx.centroMedicoId, input.query);
    case 'crear_paciente':
      return agenda.crearPaciente(ctx.centroMedicoId, input);
    case 'listar_profesionales':
      return agenda.listarProfesionales(ctx.centroMedicoId);
    case 'listar_turnos':
      return agenda.listarTurnos(ctx.centroMedicoId, input);
    case 'resumen_agenda_dia': {
      const profesionalId = input.profesionalId || ctx.profesionalId;
      if (!profesionalId) throw new ErrorDeAgenda('Necesito saber de qué profesional querés el resumen (no tenés uno asociado a tu usuario) — consultá listar_profesionales y pasame el profesionalId.');
      return agenda.resumenAgendaDia(ctx.centroMedicoId, profesionalId, input.fecha);
    }
    case 'crear_turno':
      return agenda.crearTurno(ctx.centroMedicoId, input);
    case 'reprogramar_turno':
      return agenda.reprogramarTurno(ctx.centroMedicoId, input.turnoId, input);
    case 'cancelar_turno':
      return agenda.cancelarTurno(ctx.centroMedicoId, input.turnoId);
    default:
      throw new Error(`Herramienta desconocida: ${nombre}`);
  }
};

const MAX_IDAS_Y_VUELTAS = 6;

export const chat = async (req: Request, res: Response) => {
  try {
    const { mensajes } = req.body as { mensajes: Anthropic.MessageParam[] };
    if (!Array.isArray(mensajes) || mensajes.length === 0) {
      return res.status(400).json({ message: 'Falta el mensaje' });
    }

    // Los bloques "thinking" que devuelve el modelo vienen firmados contra
    // el system prompt exacto de ese pedido (que incluye la hora actual, y
    // cambia en cada mensaje). Si se reenvía tal cual en un pedido nuevo, la
    // API los rechaza por firma inválida. Como no traen contenido visible
    // (están vacíos), se pueden sacar sin perder nada antes de continuar
    // la conversación.
    const mensajesSinThinking: Anthropic.MessageParam[] = mensajes.map(m =>
      m.role === 'assistant' && Array.isArray(m.content)
        ? { ...m, content: m.content.filter((b: any) => b.type !== 'thinking') }
        : m
    );

    let client: Anthropic;
    try {
      client = getClaudeClient();
    } catch {
      return res.status(503).json({ message: 'El asistente todavía no está configurado (falta ANTHROPIC_API_KEY en el servidor).' });
    }

    const { centroMedicoId, profesionalId, rol, usuarioId } = req.user!;
    const usuario = await prisma.usuario.findUnique({
      where: { id: usuarioId },
      select: { nombre: true, apellido: true, profesional: { select: { nombre: true, apellido: true } } }
    });
    const nombreUsuario = usuario?.profesional
      ? `${usuario.profesional.nombre} ${usuario.profesional.apellido}`
      : `${usuario?.nombre || ''} ${usuario?.apellido || ''}`.trim() || 'el usuario';

    const ahora = new Date();
    // Argentina no tiene horario de verano desde 2009: el offset -03:00 es
    // fijo todo el año, así que no hace falta calcularlo dinámicamente.
    const ahoraArgentina = `${ahora.toLocaleString('sv-SE', { timeZone: 'America/Argentina/Buenos_Aires' }).replace(' ', 'T')}-03:00`;
    const systemPrompt = `Sos el asistente interno de agenda de EMUNÁ, un sistema de gestión para un centro de salud. Ayudás a ${nombreUsuario} (rol: ${rol}) a gestionar turnos y pacientes por chat, en español rioplatense, con respuestas breves y claras.

Fecha y hora actual en Argentina: ${ahoraArgentina} (${ahora.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' })}).
Todo el sistema opera en hora de Argentina (UTC-3). Cuando generes una fecha/hora para una herramienta (fechaHoraInicio, fechaHoraFin, fecha), escribila siempre con el offset explícito "-03:00" (ejemplo: 2026-12-21T14:00:00-03:00 son las 14:00 hora de Argentina) — nunca uses "Z" ni la dejes sin offset, para que no se interprete mal la hora.
${profesionalId ? `El profesionalId de quien te habla es "${profesionalId}" — usalo por defecto si no aclara de quién es el turno.` : ''}

Reglas:
- Nunca inventes un pacienteId, profesionalId o turnoId: conseguilo primero con buscar_pacientes, listar_profesionales o listar_turnos.
- Si falta un dato imprescindible (por ejemplo la hora exacta), preguntá antes de ejecutar una acción.
- Antes de crear, reprogramar o cancelar un turno, confirmá en una frase corta lo que vas a hacer si hay cualquier ambigüedad (paciente, profesional, fecha).
- No podés eliminar turnos ni pacientes de forma definitiva, ni tocar pagos o historias clínicas — eso se hace desde las pantallas del sistema, no por acá.
- Si una herramienta devuelve un error, explicáselo al usuario en criollo, no repitas el mensaje técnico tal cual.`;

    const historial: Anthropic.MessageParam[] = [...mensajesSinThinking];

    for (let i = 0; i < MAX_IDAS_Y_VUELTAS; i++) {
      const respuesta = await client.messages.create({
        model: ASISTENTE_MODEL,
        max_tokens: 1024,
        system: systemPrompt,
        tools: TOOLS,
        messages: historial
      });

      historial.push({ role: 'assistant', content: respuesta.content });

      if (respuesta.stop_reason !== 'tool_use') {
        const textoFinal = respuesta.content
          .filter((b): b is Anthropic.TextBlock => b.type === 'text')
          .map(b => b.text)
          .join('\n');
        return res.json({ mensaje: textoFinal, historial });
      }

      const bloquesDeHerramienta = respuesta.content.filter((b): b is Anthropic.ToolUseBlock => b.type === 'tool_use');
      const resultados: Anthropic.ToolResultBlockParam[] = [];

      for (const bloque of bloquesDeHerramienta) {
        try {
          const resultado = await ejecutarHerramienta(bloque.name, bloque.input, { centroMedicoId: centroMedicoId!, profesionalId });
          resultados.push({ type: 'tool_result', tool_use_id: bloque.id, content: JSON.stringify(resultado) });
        } catch (error: any) {
          const detalle = error instanceof ErrorDeAgenda ? error.message : 'Error interno al ejecutar la acción.';
          resultados.push({ type: 'tool_result', tool_use_id: bloque.id, content: detalle, is_error: true });
        }
      }

      historial.push({ role: 'user', content: resultados });
    }

    res.json({ mensaje: 'No pude completar la acción en varios intentos. Probá reformular el pedido.', historial });
  } catch (error: any) {
    console.error('Error en asistente:', error);

    // Distinguimos los errores típicos de la API de Anthropic para no mostrar
    // siempre el mismo mensaje genérico, sea cual sea la causa real.
    if (error instanceof Anthropic.RateLimitError) {
      return res.status(429).json({ message: 'El asistente está recibiendo muchos mensajes en este momento. Esperá un minuto y volvé a intentar.' });
    }
    if (error instanceof Anthropic.OverloadedError) {
      return res.status(503).json({ message: 'El servicio de IA está temporalmente sobrecargado. Probá de nuevo en unos segundos.' });
    }
    if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
      return res.status(503).json({ message: 'El asistente no está disponible (problema de configuración del servidor). Avisale al administrador.' });
    }
    if (error instanceof Anthropic.APIConnectionError) {
      return res.status(503).json({ message: 'No se pudo conectar con el servicio de IA. Probá de nuevo en unos segundos.' });
    }
    if (error instanceof Anthropic.BadRequestError) {
      return res.status(400).json({ message: 'El asistente no pudo procesar ese mensaje. Probá reformularlo o iniciá una conversación nueva.' });
    }

    res.status(500).json({ message: 'Error al procesar el mensaje del asistente' });
  }
};
