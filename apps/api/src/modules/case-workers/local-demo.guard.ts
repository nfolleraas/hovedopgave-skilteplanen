import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
} from '@nestjs/common';
import type { Request } from 'express';

const localHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
const localPeers = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);

@Injectable()
export class LocalDemoGuard implements CanActivate {
  /**
   * Limits demo routes to loopback connections addressed to the local host.
   * @param context - The NestJS request context
   * @returns Whether the peer and host are both local
   */
  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    return (
      localPeers.has(request.socket.remoteAddress ?? '') &&
      localHosts.has(request.hostname)
    );
  }
}
