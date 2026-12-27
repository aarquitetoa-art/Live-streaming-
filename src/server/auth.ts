import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import firebaseConfig from '../../firebase-applet-config.json' with { type: 'json' };

const adminApp = getApps().length
  ? getApp()
  : initializeApp({
      projectId: firebaseConfig.projectId,
    });

export const adminAuth = getAuth(adminApp);

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
}

export async function verifyBearerToken(authHeader?: string): Promise<DecodedIdToken | null> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    return null;
  }
  try {
    return await adminAuth.verifyIdToken(token);
  } catch {
    return null;
  }
}

export async function verifyRawToken(token: string): Promise<DecodedIdToken | null> {
  if (!token || typeof token !== 'string') return null;
  try {
    return await adminAuth.verifyIdToken(token);
  } catch {
    return null;
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const decoded = await verifyBearerToken(req.headers.authorization);
  if (!decoded) {
    res.status(401).json({ error: 'Unauthorized: Valid Firebase ID token required' });
    return;
  }
  req.user = decoded;
  next();
};
