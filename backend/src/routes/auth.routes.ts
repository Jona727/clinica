import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { login, me } from '../controllers/auth.controller';
import { authMiddleware } from '../middlewares/auth.middleware';

const router = Router();

// Límite de intentos de login por IP, para dificultar la fuerza bruta de
// contraseñas.
const loginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Demasiados intentos de inicio de sesión. Esperá unos minutos y volvé a intentar.' }
});

router.post('/login', loginRateLimiter, login);
router.get('/me', authMiddleware, me);

export default router;
