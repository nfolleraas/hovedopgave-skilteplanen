import {
  Body,
  Controller,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { AdministratorsService } from './administrators.service.js';
import { CreateAdministratorDto } from './dto/create-administrator.dto.js';
import { resolveLocalAdministrator } from './local-administrator.js';

@Controller('administrators')
export class AdministratorsController {
  /**
   * Connects administrator requests to the creation service.
   * @param administrators - The administrator creation service
   * @returns Nothing
   */
  constructor(private readonly administrators: AdministratorsService) {}

  /**
   * Creates an administrator on behalf of an authenticated administrator.
   * @param dto - The new administrator details
   * @param request - The incoming browser request
   * @param response - The response carrying server-verified authentication data
   * @returns The created administrator's identifier
   */
  @Post()
  create(
    @Body() dto: CreateAdministratorDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response<
      unknown,
      { authenticatedAdministratorId?: string }
    >,
  ): Promise<{ uuid: string }> {
    // The administrator login integration must populate this server-side value.
    const actorId =
      response.locals.authenticatedAdministratorId ??
      resolveLocalAdministrator(request);
    if (!actorId) throw new UnauthorizedException();

    return this.administrators.create(actorId, dto);
  }
}
