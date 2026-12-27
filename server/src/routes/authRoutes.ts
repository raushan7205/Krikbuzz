import { Router } from 'express';
import { handleLogin, handleMe, handleSignup } from '../controllers/authController.js';
import { requireAuth } from '../middleware/auth.js';

export const authRouter = Router();

authRouter.post('/signup', handleSignup);
authRouter.post('/login', handleLogin);
authRouter.get('/me', requireAuth, handleMe);
