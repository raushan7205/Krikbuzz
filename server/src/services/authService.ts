import bcrypt from 'bcryptjs';
import { prisma } from '../database/prisma.js';
import { signAuthToken, type AuthUser } from '../middleware/auth.js';
import { ConflictError, UnauthorizedError } from '../utils/errors.js';

export interface AuthResponse {
  token: string;
  user: AuthUser;
}

export async function signupFan(input: {
  email: string;
  password: string;
  name: string;
}): Promise<AuthResponse> {
  const email = input.email.trim().toLowerCase();
  const name = input.name.trim();

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    throw new ConflictError('Email is already registered');
  }

  const passwordHash = await bcrypt.hash(input.password, 10);

  // Public signup ALWAYS assigns role = 'fan'
  const created = await prisma.user.create({
    data: {
      email,
      name,
      passwordHash,
      role: 'fan',
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
    },
  });

  const user: AuthUser = {
    id: created.id,
    name: created.name,
    email: created.email,
    role: created.role,
  };

  const token = signAuthToken(user);
  return { token, user };
}

export async function loginUser(input: {
  email: string;
  password: string;
}): Promise<AuthResponse> {
  const email = input.email.trim().toLowerCase();

  const found = await prisma.user.findUnique({
    where: { email },
  });

  if (!found) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const valid = await bcrypt.compare(input.password, found.passwordHash);
  if (!valid) {
    throw new UnauthorizedError('Invalid email or password');
  }

  const user: AuthUser = {
    id: found.id,
    name: found.name,
    email: found.email,
    role: found.role,
  };

  const token = signAuthToken(user);
  return { token, user };
}
