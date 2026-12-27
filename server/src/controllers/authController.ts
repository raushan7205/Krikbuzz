import type { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { loginUser, signupFan } from '../services/authService.js';

const signupSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters').max(128),
  name: z.string().trim().min(1, 'Name is required').max(80),
});

const loginSchema = z.object({
  email: z.string().trim().email('Valid email is required'),
  password: z.string().min(1, 'Password is required').max(128),
});

export async function handleSignup(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = signupSchema.parse(req.body);
    const result = await signupFan(parsed);
    res.status(201).json(result);
  } catch (err) {
    next(err);
  }
}

export async function handleLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const parsed = loginSchema.parse(req.body);
    const result = await loginUser(parsed);
    res.status(200).json(result);
  } catch (err) {
    next(err);
  }
}

export function handleMe(req: Request, res: Response): void {
  res.status(200).json({ user: req.user });
}
