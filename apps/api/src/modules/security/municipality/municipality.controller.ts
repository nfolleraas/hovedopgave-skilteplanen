import {
  Controller,
  Get,
  Header,
  HttpStatus,
  Inject,
  Query,
  Redirect,
  Req,
  Res,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AUTH_CONFIG, type AuthConfig } from '../../../config/auth.config.js';
import { setSessionCookies } from '../auth-cookie.utils.js';
import {
  completeProviderLogin,
  startProviderLogin,
} from '../browser-login.utils.js';
import { Public } from '../decorators/public.decorator.js';
import { MunicipalityService } from './municipality.service.js';
import type { MunicipalityLoginChoice } from './municipality.types.js';

@Controller('auth/municipality')
export class MunicipalityController {
  constructor(
    private readonly municipalityService: MunicipalityService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  /**
   * Supplies the municipality selector before authentication.
   * @returns The names and IDs of municipalities configured for login.
   */
  @Public()
  @Get('choices')
  loginChoices(): Promise<MunicipalityLoginChoice[]> {
    return this.municipalityService.loginChoices();
  }

  /**
   * Starts corporate login with the selected municipality.
   * @param request - The incoming login-start request.
   * @param response - The response receiving any temporary login notice.
   * @param municipalityId - The optional untrusted municipality selection.
   * @param returnPath - An optional untrusted local return path query value.
   * @returns The location to redirect the client to.
   */
  @Public()
  @Get('start')
  @Header('Cache-Control', 'no-store')
  @Header('Vary', 'Accept')
  @Redirect(undefined, HttpStatus.FOUND)
  async start(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Query('returnPath') returnPath?: unknown,
    @Query('municipalityId') municipalityId?: unknown,
  ): Promise<{ url: string }> {
    return startProviderLogin(
      request,
      response,
      /**
       * Creates the selected municipality authorization URL for the browser redirect.
       * @returns A promise resolving to the municipal authorization URL.
       */
      () => this.municipalityService.start(returnPath, municipalityId),
      this.config.cookies.secure,
    );
  }

  /**
   * Completes corporate login and writes the session cookies.
   * @param response - The response receiving the session cookies and login outcome.
   * @param state - The untrusted OIDC state query value.
   * @param code - The untrusted authorization code query value.
   * @param error - The optional provider error query value.
   * @returns A promise that resolves after sending the login outcome.
   */
  @Public()
  @Get('callback')
  @Header('Cache-Control', 'no-store')
  async callback(
    @Res() response: Response,
    @Query('state') state?: unknown,
    @Query('code') code?: unknown,
    @Query('error') error?: unknown,
  ): Promise<void> {
    await completeProviderLogin(
      response,
      /**
       * Completes municipal authentication and writes the session cookies.
       * @returns The verified municipal login outcome.
       */
      async () => {
        const result = await this.municipalityService.callback({
          state,
          code,
          error,
        });
        setSessionCookies(response, this.config, result.session);
        return result;
      },
      this.config.cookies.secure,
      error,
    );
  }
}
