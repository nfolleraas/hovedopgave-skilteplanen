import { HttpStatus } from '@nestjs/common';
import { HTTP_CODE_METADATA } from '@nestjs/common/constants';
import { describe, expect, it, vi } from 'vitest';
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
      const controller = new ApplicantsController({
        createApplicant,
      } as unknown as ApplicantsService);

      expect(
        Reflect.getMetadata(HTTP_CODE_METADATA, controller.createApplicant),
      ).toBe(HttpStatus.ACCEPTED);
      await expect(controller.createApplicant(input)).resolves.toEqual({
        status: 'received',
      });
      expect(createApplicant).toHaveBeenCalledExactlyOnceWith(input);
    },
  );
});
