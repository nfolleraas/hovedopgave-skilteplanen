import { BadRequestException, ValidationPipe } from '@nestjs/common';
import { DocumentType } from '../../../generated/prisma/enums.js';
import { CreateDocumentDto } from './create-document.dto.js';

const validationPipe = new ValidationPipe({
  forbidNonWhitelisted: true,
  transform: true,
  whitelist: true,
});

describe('CreateDocumentDto', () => {
  it('accepts the multipart document fields', async () => {
    const input = {
      applicationId: 'application-1',
      documentType: DocumentType.Other,
      name: 'traffic-plan.pdf',
    };

    await expect(
      validationPipe.transform(input, {
        metatype: CreateDocumentDto,
        type: 'body',
      }),
    ).resolves.toMatchObject(input);
  });

  it('rejects unknown multipart fields', async () => {
    await expect(
      validationPipe.transform(
        {
          applicationId: 'application-1',
          documentType: DocumentType.Other,
          name: 'traffic-plan.pdf',
          unexpected: true,
        },
        {
          metatype: CreateDocumentDto,
          type: 'body',
        },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
