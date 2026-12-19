import { describe, test, expect, vi, beforeEach } from 'vitest';

// Reemplazamos el cliente de Prisma real por mocks: estos tests no se
// conectan a ninguna base de datos, solo verifican que cada controller/
// servicio arme el filtro "centroMedicoId" correcto antes de leer o
// escribir, y que corte en 404/400 cuando ese filtro no encuentra nada
// (que es exactamente lo que pasa cuando el recurso es de otro centro).
vi.mock('../lib/prisma', () => ({
  prisma: {
    paciente: { findFirst: vi.fn(), findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn() },
    profesional: { findFirst: vi.fn() },
    turno: { findFirst: vi.fn(), findMany: vi.fn(), create: vi.fn() },
    evolucionClinica: { findMany: vi.fn(), create: vi.fn(), findUnique: vi.fn() },
    disponibilidadHoraria: { findMany: vi.fn() },
    pago: { create: vi.fn() },
  },
}));

import { prisma } from '../lib/prisma';
import { getHistorialPaciente, createEvolucion } from '../controllers/historiasClinicas.controller';
import { createTurno } from '../controllers/turnos.controller';
import { registrarCobro } from '../controllers/pagos.controller';
import { crearTurno, ErrorDeAgenda } from '../services/agenda.service';

const fakeRes = () => {
  const res: any = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
};

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Aislamiento multi-tenant (scoping por centroMedicoId)', () => {
  test('getHistorialPaciente: 404 si el paciente es de otro centro médico', async () => {
    (prisma.paciente.findFirst as any).mockResolvedValue(null);

    const req: any = {
      params: { pacienteId: 'paciente-de-otro-centro' },
      user: { rol: 'PROFESIONAL', profesionalId: 'prof-1', centroMedicoId: 'centro-A', usuarioId: 'u1' },
    };
    const res = fakeRes();

    await getHistorialPaciente(req, res);

    expect(prisma.paciente.findFirst).toHaveBeenCalledWith({
      where: { id: 'paciente-de-otro-centro', centroMedicoId: 'centro-A' },
    });
    expect(res.status).toHaveBeenCalledWith(404);
    expect(prisma.evolucionClinica.findMany).not.toHaveBeenCalled();
  });

  test('createEvolucion: 404 si el paciente es de otro centro médico', async () => {
    (prisma.paciente.findFirst as any).mockResolvedValue(null);

    const req: any = {
      body: { pacienteId: 'paciente-de-otro-centro', notaClinica: 'x' },
      user: { rol: 'PROFESIONAL', profesionalId: 'prof-1', centroMedicoId: 'centro-A', usuarioId: 'u1' },
      files: undefined,
    };
    const res = fakeRes();

    await createEvolucion(req, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(prisma.evolucionClinica.create).not.toHaveBeenCalled();
  });

  test('crearTurno (agenda.service): rechaza un paciente que no pertenece al centro médico', async () => {
    (prisma.paciente.findFirst as any).mockResolvedValue(null);
    (prisma.profesional.findFirst as any).mockResolvedValue({ id: 'prof-1' });

    await expect(
      crearTurno('centro-A', {
        pacienteId: 'paciente-de-otro-centro',
        profesionalId: 'prof-1',
        fechaHoraInicio: new Date(Date.now() + 3600_000).toISOString(),
        fechaHoraFin: new Date(Date.now() + 7200_000).toISOString(),
      })
    ).rejects.toThrow(ErrorDeAgenda);

    expect(prisma.turno.create).not.toHaveBeenCalled();
  });

  test('createTurno (controller): responde 400 cuando el profesional es de otro centro médico', async () => {
    (prisma.paciente.findFirst as any).mockResolvedValue({ id: 'paciente-1' });
    (prisma.profesional.findFirst as any).mockResolvedValue(null);

    const req: any = {
      body: {
        pacienteId: 'paciente-1',
        profesionalId: 'profesional-de-otro-centro',
        fechaHoraInicio: new Date(Date.now() + 3600_000).toISOString(),
        fechaHoraFin: new Date(Date.now() + 7200_000).toISOString(),
      },
      user: { centroMedicoId: 'centro-A', rol: 'ADMIN', usuarioId: 'u1' },
    };
    const res = fakeRes();

    await createTurno(req, res);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(prisma.turno.create).not.toHaveBeenCalled();
  });

  test('registrarCobro: 404 si el turno es de otro centro médico', async () => {
    (prisma.turno.findFirst as any).mockResolvedValue(null);

    const req: any = {
      body: { pacienteId: 'paciente-1', turnoId: 'turno-de-otro-centro', montoTotal: 100 },
      user: { centroMedicoId: 'centro-A' },
    };
    const res = fakeRes();

    await registrarCobro(req, res);

    expect(prisma.turno.findFirst).toHaveBeenCalledWith({
      where: { id: 'turno-de-otro-centro', paciente: { centroMedicoId: 'centro-A' } },
      include: { pago: true },
    });
    expect(res.status).toHaveBeenCalledWith(404);
    expect(prisma.pago.create).not.toHaveBeenCalled();
  });
});
