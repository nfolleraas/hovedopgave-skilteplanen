import type { RefreshSessionTokens } from '../refresh-token/refresh-token.types.js';

export interface AdminLoginInput {
  email: string;
  password: string;
  ipAddress?: string;
}

export type AdminLoginSession = RefreshSessionTokens;
