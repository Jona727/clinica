import { Router, Request } from 'express';
import { rateLimit } from 'express-rate-limit';
import { chat } from '../controllers/asistente.controller';
import { authMiddleware } from '../middlewares/auth.middleware';

const router = Router();
router.use(authMiddleware);

// Cada mensaje al asistente gasta crédito real de la cuenta de Anthropic.
// Se limita por usuario (no por IP) porque varios empleados del mismo
// consultorio comparten la misma IP.
const asistenteRateLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req: Request) => req.user?.usuarioId || req.ip || 'desconocido',
  message: { message: 'Mandaste muchos mensajes seguidos al asistente. Esperá unos minutos y volvé a intentar.' }
});

router.post('/chat', asistenteRateLimiter, chat);

export default router;
