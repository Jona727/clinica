import { prisma } from '../lib/prisma';
import { EstadoTurno } from '@prisma/client';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

// Devuelve un mensaje de error si el turno cae fuera de la disponibilidad horaria
// configurada por el profesional. Si el profesional todavía no configuró ninguna
// disponibilidad, no se restringe (evita bloquear a quien recién se suma al equipo).
// Compartida entre turnos.controller.ts y el asistente, para no duplicar la regla.
export const validarDisponibilidadHoraria = async (profesionalId: string, inicio: Date, fin: Date) => {
  const disponibilidades = await prisma.disponibilidadHoraria.findMany({ where: { profesionalId } });
  if (disponibilidades.length === 0) return null;

  const diaSemana = inicio.getDay();
  const minutosInicio = inicio.getHours() * 60 + inicio.getMinutes();
  const minutosFin = fin.getHours() * 60 + fin.getMinutes();

  const disponibilidadDelDia = disponibilidades.filter(d => d.diaSemana === diaSemana);
  if (disponibilidadDelDia.length === 0) {
    return `Fuera de horario: no hay atención configurada los días ${DIAS[diaSemana]}.`;
  }

  const cabeEnAlgunBloque = disponibilidadDelDia.some(d => {
    const [hI, mI] = d.horaInicio.split(':').map(Number);
    const [hF, mF] = d.horaFin.split(':').map(Number);
    return minutosInicio >= hI * 60 + mI && minutosFin <= hF * 60 + mF;
  });

  if (!cabeEnAlgunBloque) {
    const horarios = disponibilidadDelDia.map(d => `${d.horaInicio} a ${d.horaFin}`).join(', ');
    return `Fuera de horario: los días ${DIAS[diaSemana]} se atiende de ${horarios}.`;
  }

  return null;
};

class ErrorDeAgenda extends Error {}

export const buscarPacientes = async (centroMedicoId: string, query: string) => {
  return prisma.paciente.findMany({
    where: {
      centroMedicoId,
      OR: [
        { nombre: { contains: query, mode: 'insensitive' } },
        { apellido: { contains: query, mode: 'insensitive' } },
        { dni: { contains: query } }
      ]
    },
    select: { id: true, nombre: true, apellido: true, dni: true, telefono: true, coberturaMedica: true },
    take: 10
  });
};

export const crearPaciente = async (centroMedicoId: string, data: {
  nombre: string; apellido: string; dni: string; telefono?: string; email?: string; coberturaMedica?: string;
}) => {
  const existe = await prisma.paciente.findUnique({
    where: { centroMedicoId_dni: { centroMedicoId, dni: data.dni } }
  });
  if (existe) throw new ErrorDeAgenda(`Ya existe un paciente con DNI ${data.dni}: ${existe.nombre} ${existe.apellido} (usá ese pacienteId).`);

  return prisma.paciente.create({ data: { ...data, centroMedicoId } });
};

export const listarProfesionales = async (centroMedicoId: string) => {
  return prisma.profesional.findMany({
    where: { usuario: { centroMedicoId, activo: true } },
    select: {
      id: true, nombre: true, apellido: true, especialidad: true, duracionTurnoMin: true,
      disponibilidades: { select: { diaSemana: true, horaInicio: true, horaFin: true } }
    }
  });
};

export const listarTurnos = async (centroMedicoId: string, filtros: { profesionalId?: string; pacienteId?: string; fechaInicio?: string; fechaFin?: string }) => {
  return prisma.turno.findMany({
    where: {
      paciente: { centroMedicoId },
      ...(filtros.profesionalId ? { profesionalId: filtros.profesionalId } : {}),
      ...(filtros.pacienteId ? { pacienteId: filtros.pacienteId } : {}),
      ...(filtros.fechaInicio && filtros.fechaFin ? {
        fechaHoraInicio: { gte: new Date(filtros.fechaInicio), lte: new Date(filtros.fechaFin) }
      } : {})
    },
    select: {
      id: true, fechaHoraInicio: true, fechaHoraFin: true, estado: true, motivoConsulta: true, esSobreturno: true,
      paciente: { select: { id: true, nombre: true, apellido: true, dni: true } },
      profesional: { select: { id: true, nombre: true, apellido: true } }
    },
    orderBy: { fechaHoraInicio: 'asc' },
    take: 50
  });
};

export const crearTurno = async (centroMedicoId: string, data: {
  pacienteId: string; profesionalId: string; fechaHoraInicio: string; fechaHoraFin: string; motivoConsulta?: string;
}) => {
  const [paciente, profesional] = await Promise.all([
    prisma.paciente.findFirst({ where: { id: data.pacienteId, centroMedicoId } }),
    prisma.profesional.findFirst({ where: { id: data.profesionalId, usuario: { centroMedicoId } } })
  ]);
  if (!paciente) throw new ErrorDeAgenda('No encuentro ese paciente. Buscalo primero con buscar_pacientes.');
  if (!profesional) throw new ErrorDeAgenda('No encuentro ese profesional. Consultá listar_profesionales.');

  const inicio = new Date(data.fechaHoraInicio);
  const fin = new Date(data.fechaHoraFin);
  const ahora = new Date();

  if (isNaN(inicio.getTime()) || isNaN(fin.getTime())) throw new ErrorDeAgenda('Fecha u hora inválida.');
  if (inicio < ahora) throw new ErrorDeAgenda('No se pueden agendar turnos en el pasado.');
  if (fin <= inicio) throw new ErrorDeAgenda('La hora de fin debe ser posterior a la de inicio.');

  const errorDisponibilidad = await validarDisponibilidadHoraria(data.profesionalId, inicio, fin);
  if (errorDisponibilidad) throw new ErrorDeAgenda(errorDisponibilidad);

  const solapamiento = await prisma.turno.findFirst({
    where: {
      profesionalId: data.profesionalId,
      estado: { notIn: ['CANCELADO', 'AUSENTE'] },
      AND: [{ fechaHoraInicio: { lt: fin } }, { fechaHoraFin: { gt: inicio } }]
    }
  });
  if (solapamiento) throw new ErrorDeAgenda('Ese horario se solapa con otro turno ya agendado para ese profesional.');

  return prisma.turno.create({
    data: {
      pacienteId: data.pacienteId,
      profesionalId: data.profesionalId,
      fechaHoraInicio: inicio,
      fechaHoraFin: fin,
      motivoConsulta: data.motivoConsulta
    },
    include: {
      paciente: { select: { nombre: true, apellido: true } },
      profesional: { select: { nombre: true, apellido: true } }
    }
  });
};

export const reprogramarTurno = async (centroMedicoId: string, turnoId: string, data: { fechaHoraInicio: string; fechaHoraFin: string }) => {
  const turno = await prisma.turno.findFirst({ where: { id: turnoId, paciente: { centroMedicoId } } });
  if (!turno) throw new ErrorDeAgenda('No encuentro ese turno.');
  if (turno.estado === 'CANCELADO' || turno.estado === 'FINALIZADO') {
    throw new ErrorDeAgenda(`Ese turno ya está ${turno.estado.toLowerCase()}, no se puede reprogramar.`);
  }

  const inicio = new Date(data.fechaHoraInicio);
  const fin = new Date(data.fechaHoraFin);
  const ahora = new Date();

  if (isNaN(inicio.getTime()) || isNaN(fin.getTime())) throw new ErrorDeAgenda('Fecha u hora inválida.');
  if (inicio < ahora) throw new ErrorDeAgenda('No se puede reprogramar hacia una fecha vencida.');
  if (fin <= inicio) throw new ErrorDeAgenda('La hora de fin debe ser posterior a la de inicio.');

  const errorDisponibilidad = await validarDisponibilidadHoraria(turno.profesionalId, inicio, fin);
  if (errorDisponibilidad) throw new ErrorDeAgenda(errorDisponibilidad);

  const solapamiento = await prisma.turno.findFirst({
    where: {
      profesionalId: turno.profesionalId,
      id: { not: turnoId },
      estado: { notIn: ['CANCELADO', 'AUSENTE'] },
      AND: [{ fechaHoraInicio: { lt: fin } }, { fechaHoraFin: { gt: inicio } }]
    }
  });
  if (solapamiento) throw new ErrorDeAgenda('Ese horario se solapa con otro turno ya agendado para ese profesional.');

  return prisma.turno.update({
    where: { id: turnoId },
    data: { fechaHoraInicio: inicio, fechaHoraFin: fin },
    include: {
      paciente: { select: { nombre: true, apellido: true } },
      profesional: { select: { nombre: true, apellido: true } }
    }
  });
};

export const cancelarTurno = async (centroMedicoId: string, turnoId: string) => {
  const turno = await prisma.turno.findFirst({ where: { id: turnoId, paciente: { centroMedicoId } } });
  if (!turno) throw new ErrorDeAgenda('No encuentro ese turno.');
  if (turno.estado === 'FINALIZADO') {
    throw new ErrorDeAgenda('Ese turno ya está finalizado; cancelar un turno finalizado es una acción crítica que requiere hacerse desde la pantalla de Turnos (pide contraseña).');
  }
  if (turno.estado === 'CANCELADO') {
    throw new ErrorDeAgenda('Ese turno ya estaba cancelado.');
  }

  return prisma.turno.update({
    where: { id: turnoId },
    data: { estado: EstadoTurno.CANCELADO },
    include: {
      paciente: { select: { nombre: true, apellido: true } },
      profesional: { select: { nombre: true, apellido: true } }
    }
  });
};

export { ErrorDeAgenda };
