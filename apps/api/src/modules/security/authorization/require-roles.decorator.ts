import { SetMetadata } from '@nestjs/common';
import type { RolePolicy } from './authorization.types.js';

export const ROLE_POLICY = Symbol('ROLE_POLICY');

/**
 * Declares the actors allowed to use a protected route.
 * @param policy - The actors and optional current municipal-superuser requirement.
 * @returns The route or controller authorization decorator.
 */
export function RequireRoles(
  policy: RolePolicy,
): MethodDecorator & ClassDecorator {
  return SetMetadata(ROLE_POLICY, policy);
}
