import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { configureSwagger } from './config/swagger.config.js';

/**
 * Configures and starts the NestJS API and its Swagger documentation.
 * @returns A promise that resolves when the API is listening for requests
 */
async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.setGlobalPrefix('api');
  // This is NestJS configuration, not a React hook.
  // biome-ignore lint/correctness/useHookAtTopLevel: NestJS method name starts with use.
  app.useGlobalPipes(
    new ValidationPipe({
      forbidNonWhitelisted: true,
      transform: true,
      whitelist: true,
    }),
  );

  configureSwagger(app);

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
