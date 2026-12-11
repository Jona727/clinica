import { Router } from 'express';
import { chat } from '../controllers/asistente.controller';
import { authMiddleware } from '../middlewares/auth.middleware';

const router = Router();
router.use(authMiddleware);

router.post('/chat', chat);

export default router;
