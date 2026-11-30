import { ValidationPipe } from '@nestjs/common';

/** Creates the request validation pipe shared by the API and its HTTP tests. */
export function createApiValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    forbidNonWhitelisted: true,
    transform: true,
    whitelist: true,
  });
}
