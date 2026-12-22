import type { Request } from 'express';
import type { Principal } from './authorization/authorization.types.js';
import type { JwtClaims } from './jwt/jwt.types.js';

export interface AuthenticatedRequest extends Request {
  auth?: JwtClaims;
  principal?: Principal;
}
