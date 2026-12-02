import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { DocumentType, SignPlanType } from '../../../generated/prisma/enums.js';
import { CreateSignPlanDto } from './create-sign-plan.dto.js';

const validationPipe = new ValidationPipe({
  forbidNonWhitelisted: true,
  transform: true,
  whitelist: true,
});

describe('CreateSignPlanDto', () => {
  it('accepts the multipart sign-plan fields', async () => {
    const input = {
      applicationId: 'application-1',
      documentType: DocumentType.SignPlan,
      name: 'sign-plan.pdf',
      signPlanType: SignPlanType.AttachSpecificMarkingPlan,
    };

    await expect(
      validationPipe.transform(input, {
        metatype: CreateSignPlanDto,
        type: 'body',
      }),
    ).resolves.toMatchObject(input);
  });

  it('accepts optional group and plan fields', async () => {
    const input = {
      applicationId: 'application-1',
      documentType: DocumentType.SignPlan,
      group: 'A',
      name: 'sign-plan.pdf',
      plan: '1',
      signPlanType: SignPlanType.AttachSpecificMarkingPlan,
    };

    await expect(
      validationPipe.transform(input, {
        metatype: CreateSignPlanDto,
        type: 'body',
      }),
    ).resolves.toMatchObject(input);
  });

  it('rejects unknown multipart fields', async () => {
    await expect(
      validationPipe.transform(
        {
          applicationId: 'application-1',
          documentType: DocumentType.SignPlan,
          name: 'sign-plan.pdf',
          signPlanType: SignPlanType.AttachSpecificMarkingPlan,
          unexpected: true,
        },
        {
          metatype: CreateSignPlanDto,
          type: 'body',
        },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
