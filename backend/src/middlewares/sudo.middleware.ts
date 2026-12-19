import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { prisma } from '../lib/prisma';

// Límite de intentos de confirmación con contraseña (acciones críticas:
// borrar paciente, anular pago, etc.) para que no se pueda probar
// contraseñas sin límite. Se identifica por usuario, no por IP, porque
// varios empleados del mismo consultorio comparten la misma IP.
const sudoRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) => req.user?.usuarioId || req.ip || 'desconocido',
  message: { message: 'Demasiados intentos de confirmación. Esperá unos minutos y volvé a intentar.' }
});

export const verifySudoPassword = async (userId: string, sudoPassword?: string) => {
  if (!sudoPassword) return { valid: false, reason: 'SUDO_REQUIRED', detail: 'Esta acción crítica requiere tu contraseña.' };
  const usuario = await prisma.usuario.findUnique({ where: { id: userId } });
  if (!usuario) return { valid: false, reason: 'USER_NOT_FOUND', detail: 'Usuario no encontrado' };
  const isMatch = await bcrypt.compare(sudoPassword, usuario.passwordHash);
  if (!isMatch) return { valid: false, reason: 'SUDO_INVALID', detail: 'Contraseña incorrecta.' };
  return { valid: true };
};

export const sudoMiddleware = (req: Request, res: Response, next: NextFunction) => {
  sudoRateLimiter(req, res, async () => {
    try {
      const sudoPassword = req.headers['x-sudo-password'] as string;
      const userId = req.user?.usuarioId;
      if (!userId) return res.status(401).json({ message: 'No autenticado' });

      const result = await verifySudoPassword(userId, sudoPassword);
      if (!result.valid) {
        return res.status(403).json({ message: result.reason, detail: result.detail });
      }
      next();
    } catch (error) {
      res.status(500).json({ message: 'Error al verificar credenciales de seguridad' });
    }
  });
};