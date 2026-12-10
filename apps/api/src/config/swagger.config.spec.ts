import type { INestApplication } from '@nestjs/common';
import { SwaggerModule } from '@nestjs/swagger';
import { configureSwagger } from './swagger.config.js';

/**
 * Registers the configuration validation test scenarios.
 * @returns Nothing after registering the test cases.
 */
function describeSwaggerConfig(): void {
  const app = {} as INestApplication;

  afterEach(
    /**
     * Restores the Swagger module spies after each test.
     * @returns Nothing after restoring the mocked methods.
     */
    () => {
      vi.restoreAllMocks();
    },
  );

  /**
   * Verifies that configuration registers Swagger in development.
   * @returns Nothing after the configuration assertions complete.
   */
  function verifyDevelopmentSwagger(): void {
    const document = { openapi: '3.0.0' };
    const createDocument = vi
      .spyOn(SwaggerModule, 'createDocument')
      .mockReturnValue(document as never);
    const setup = vi.spyOn(SwaggerModule, 'setup').mockImplementation(
      /**
       * Suppresses Swagger route registration while testing configuration.
       * @returns Nothing.
       */
      () => {},
    );

    configureSwagger(app, 'development');

    expect(createDocument).toHaveBeenCalledOnce();
    expect(setup).toHaveBeenCalledWith('swagger', app, document, {
      useGlobalPrefix: false,
    });
  }

  it('registers Swagger in development', verifyDevelopmentSwagger);

  it.each(['production', 'test', undefined])(
    'does not register Swagger when NODE_ENV is %s',
    /**
     * Verifies that configuration does not register Swagger when NODE_ENV is for the selected setting.
     * @param environment - The Node environment selected by the test.
     * @returns Nothing after the configuration assertions complete.
     */
    (environment) => {
      const createDocument = vi.spyOn(SwaggerModule, 'createDocument');
      const setup = vi.spyOn(SwaggerModule, 'setup');

      configureSwagger(app, environment);

      expect(createDocument).not.toHaveBeenCalled();
      expect(setup).not.toHaveBeenCalled();
    },
  );
}

describe('configureSwagger', describeSwaggerConfig);
