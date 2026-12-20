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
import {
  setOnboardingCookie,
  setSessionCookies,
} from '../auth-cookie.utils.js';
import {
  completeProviderLogin,
  startProviderLogin,
} from '../browser-login.utils.js';
import { Public } from '../decorators/public.decorator.js';
import { MitidService } from './mitid.service.js';

@Controller('auth/mitid')
export class MitidController {
  /**
   * Creates the MitID authentication controller.
   * @param mitidService - The service that orchestrates Signicat authentication.
   * @param config - The validated authentication and cookie configuration.
   */
  constructor(
    private readonly mitidService: MitidService,
    @Inject(AUTH_CONFIG) private readonly config: AuthConfig,
  ) {}

  /**
   * Starts a private-person MitID flow and redirects to Signicat.
   * @param request - The incoming login-start request.
   * @param response - The response receiving any temporary login notice.
   * @param returnPath - An optional untrusted local return path query value.
   * @returns The server-created Signicat authorization URL.
   */
  @Public()
  @Get('private/start')
  @Header('Cache-Control', 'no-store')
  @Header('Vary', 'Accept')
  @Redirect(undefined, HttpStatus.FOUND)
  async startPrivate(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Query('returnPath') returnPath?: unknown,
  ): Promise<{ url: string }> {
    return startProviderLogin(
      request,
      response,
      /**
       * Creates the private MitID authorization URL for the browser redirect.
       * @returns A promise resolving to the Signicat authorization URL.
       */
      () => this.mitidService.startPrivate(returnPath),
      this.config.cookies.secure,
    );
  }

  /**
   * Starts a MitID Business flow and redirects to Signicat.
   * @param request - The incoming login-start request.
   * @param response - The response receiving any temporary login notice.
   * @param returnPath - An optional untrusted local return path query value.
   * @returns The server-created Signicat authorization URL.
   */
  @Public()
  @Get('business/start')
  @Header('Cache-Control', 'no-store')
  @Header('Vary', 'Accept')
  @Redirect(undefined, HttpStatus.FOUND)
  async startBusiness(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
    @Query('returnPath') returnPath?: unknown,
  ): Promise<{ url: string }> {
    return startProviderLogin(
      request,
      response,
      /**
       * Creates the business MitID authorization URL for the browser redirect.
       * @returns A promise resolving to the Signicat authorization URL.
       */
      () => this.mitidService.startBusiness(returnPath),
      this.config.cookies.secure,
    );
  }

  /**
   * Completes a Signicat callback and writes session or onboarding cookies.
   * @param response - The response receiving access and refresh cookies when issued.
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
       * Completes MitID authentication and sets session or onboarding cookies.
       * @returns The login outcome and any registration redirect destination.
       */
      async () => {
        const result = await this.mitidService.callback({ state, code, error });
        if (result.status === 'authenticated') {
          setSessionCookies(response, this.config, result.session);
          return result;
        }

        setOnboardingCookie(response, this.config, result.onboardingToken);
        return {
          status: result.status,
          loginType: result.loginType,
          redirectPath:
            result.loginType === 'PRIVATE_APPLICANT'
              ? '/opret-privat'
              : '/opret-erhverv',
        };
      },
      this.config.cookies.secure,
      error,
    );
  }
}
