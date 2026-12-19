import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { getOrCreateUserContext, type UserContext } from '../db/repository.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  userContext?: UserContext;
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Unauthorized: Missing authentication token' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Unauthorized: Empty authentication token' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    const context = await getOrCreateUserContext({
      uid: decoded.uid,
      email: decoded.email ?? '',
      fullName: decoded.name ?? null,
      emailVerified: Boolean(decoded.email_verified),
    });

    if (context.role.status === 'suspended') {
      res.status(403).json({ error: 'Account suspended. Contact an administrator.' });
      return;
    }

    req.userContext = context;
    next();
  } catch (error) {
    console.error('Authentication or user sync error:', error);
    res.status(401).json({ error: 'Unauthorized: Invalid or expired session' });
  }
};

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next();
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    next();
    return;
  }
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    req.user = decoded;
    const context = await getOrCreateUserContext({
      uid: decoded.uid,
      email: decoded.email ?? '',
      fullName: decoded.name ?? null,
      emailVerified: Boolean(decoded.email_verified),
    });
    if (context.role.status !== 'suspended') {
      req.userContext = context;
    }
  } catch {
    // Ignore invalid optional token and treat as guest
  }
  next();
};

export const requireAdmin = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  const role = req.userContext?.role.role;
  if (role !== 'admin' && role !== 'super_admin') {
    res.status(403).json({ error: 'Forbidden: Owner or Administrator privileges required' });
    return;
  }
  next();
};

export const requireConsoleAccess = (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): void => {
  const role = req.userContext?.role.role;
  if (role !== 'developer' && role !== 'admin' && role !== 'super_admin') {
    res.status(403).json({ error: 'Forbidden: Developer or Administrator privileges required' });
    return;
  }
  next();
};
