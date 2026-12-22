import jwt from 'jsonwebtoken';
import { config } from '../config';

export interface JwtPayload {
  userId: string;
  email: string;
  role: string;
}

export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, config.jwtSecret as string, { expiresIn: '7d', algorithm: 'HS256' });
}

export function verifyToken(token: string): JwtPayload {
  // Explicit algorithm prevents algorithm-confusion attacks (e.g. alg:none, RS256 substitution)
  return jwt.verify(token, config.jwtSecret as string, { algorithms: ['HS256'] }) as JwtPayload;
}
