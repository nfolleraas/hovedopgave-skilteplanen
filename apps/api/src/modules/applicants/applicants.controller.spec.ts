import { HttpStatus } from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import type { Response } from 'express';
import { describe, expect, it, vi } from 'vitest';
import { authConfig } from '../../config/auth.config.js';
import type { AuthenticatedRequest } from '../security/auth-request.types.js';
import type { AuthorizationService } from '../security/authorization/authorization.service.js';
import type { RefreshTokenService } from '../security/refresh-token/refresh-token.service.js';
import { ApplicantsController } from './applicants.controller.js';
import type { ApplicantsService } from './applicants.service.js';
import type { CreateApplicantDto } from './dto/create-applicant.dto.js';

describe('ApplicantsController', () => {
  const input: CreateApplicantDto = {
    name: 'Testperson',
    type: 'private',
    phoneNumber: '12345678',
    email: 'test@example.com',
    address: {
      street: 'Vestergade',
      houseNumber: '1',
      postalCode: '8000',
      city: 'Aarhus C',
    },
  };

  it.each([{ uuid: 'new-applicant' }, undefined])(
    'returns the same accepted acknowledgment for registration result %j',
    async (result) => {
      const createApplicant = vi.fn().mockResolvedValue(result);
      const issue = vi.fn().mockResolvedValue({
        accessToken: 'access-token',
        refreshToken: 'refresh-token',
        refreshTokenExpiresAt: new Date(),
      });
      const controller = new ApplicantsController(
        { createApplicant } as unknown as ApplicantsService,
        {} as AuthorizationService,
        { issue } as unknown as RefreshTokenService,
        authConfig,
      );
      const request = {
        auth: { pendingRegistrationId: 'pending-id' },
      } as AuthenticatedRequest;
      const response = { cookie: vi.fn() } as unknown as Response;

      expect(
        Reflect.getMetadata(HTTP_CODE_METADATA, controller.createApplicant),
      ).toBe(HttpStatus.ACCEPTED);
      await expect(
        controller.createApplicant(input, request, response),
      ).resolves.toEqual({
        status: 'received',
      });
      expect(createApplicant).toHaveBeenCalledExactlyOnceWith(
        input,
        'pending-id',
      );
      expect(issue).toHaveBeenCalledTimes(result ? 1 : 0);
    },
  );
});
