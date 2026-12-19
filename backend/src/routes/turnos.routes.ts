import { Router } from 'express';
import { RolUsuario } from '@prisma/client';
import { getTurnos, createTurno, updateEstadoTurno, updateTurno, deleteTurno } from '../controllers/turnos.controller';
import { authMiddleware } from '../middlewares/auth.middleware';
import { auditMiddleware } from '../middlewares/audit.middleware';
import { sudoMiddleware } from '../middlewares/sudo.middleware';
import { rbacMiddleware } from '../middlewares/rbac.middleware';

const router = Router();
router.use(authMiddleware);

router.get('/', getTurnos);
router.post('/', rbacMiddleware([RolUsuario.ADMIN, RolUsuario.PROFESIONAL, RolUsuario.RECEPCION]), auditMiddleware('Turno', 'Crear turno'), createTurno);
router.patch('/:id/estado', auditMiddleware('Turno', 'Cambiar estado de turno'), updateEstadoTurno);
router.put('/:id', auditMiddleware('Turno', 'Editar turno'), updateTurno);
router.delete('/:id', sudoMiddleware, auditMiddleware('Turno', 'Eliminar turno'), deleteTurno);

export default router;
