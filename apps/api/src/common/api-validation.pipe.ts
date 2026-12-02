import {
  BadRequestException,
  type ValidationError,
  ValidationPipe,
} from '@nestjs/common';

class RequestValidationPipe extends ValidationPipe {
  /**
   * Adds field names to validation errors for clients with inline feedback.
   * @returns A factory that keeps Nest's default validation messages
   */
  override createExceptionFactory(): (errors?: ValidationError[]) => unknown {
    const defaultFactory = super.createExceptionFactory();
    return (errors = []) => {
      const exception = defaultFactory(errors);
      if (!(exception instanceof BadRequestException)) return exception;
      const response = exception.getResponse();
      if (typeof response === 'string') return exception;
      return new BadRequestException({
        ...response,
        fields: errors.map(({ property }) => property),
      });
    };
  }
}

/**
 * Creates the request validation pipe shared by the API and its HTTP tests.
 * @returns The pipe configured for validated, whitelisted request data
 */
export function createApiValidationPipe(): ValidationPipe {
  return new RequestValidationPipe({
    forbidNonWhitelisted: true,
    transform: true,
    whitelist: true,
  });
}
