import { BadRequestException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { createApiValidationPipe } from '../../../common/api-validation.pipe.js';
import { CreateApplicantDto } from './create-applicant.dto.js';
import { UpdateApplicantDto } from './update-applicant.dto.js';

const address = {
  street: 'Sct. Jørgens Vej',
  houseNumber: '12A',
  postalCode: '5000',
  city: 'Odense C',
};
const applicant = {
  name: 'Søren Ærø',
  type: 'private',
  email: 'kontakt+test@example.dk',
  phoneNumber: '12345678',
  address,
};

describe('Applicant request DTOs', () => {
  const pipe = createApiValidationPipe();

  it('accepts a private applicant and transforms the nested address', async () => {
    const result = await pipe.transform(applicant, {
      type: 'body',
      metatype: CreateApplicantDto,
    });

    expect(result).toBeInstanceOf(CreateApplicantDto);
    expect(result).toMatchObject(applicant);
  });

  it('trims the phone number before validating a registration', async () => {
    await expect(
      pipe.transform(
        { ...applicant, phoneNumber: ' 12345678 ' },
        { type: 'body', metatype: CreateApplicantDto },
      ),
    ).resolves.toMatchObject({ phoneNumber: '12345678' });
  });

  it('accepts punctuation in an applicant company name', async () => {
    const company = {
      ...applicant,
      type: 'business',
      name: 'Eksempel & Søn (Danmark) A/S',
      cvrNumber: '12345678',
    };
    await expect(
      pipe.transform(company, { type: 'body', metatype: CreateApplicantDto }),
    ).resolves.toMatchObject(company);
  });

  it.each([
    { email: 123 },
    { email: '.navn@example.dk' },
    { email: 'navn.@example.dk' },
    { email: 'for..navn@example.dk' },
    { email: 'kontakt@exam+ple.dk' },
    { email: 'kontakt@example' },
    { name: 'Søren 😊' },
    { phoneNumber: '1234' },
    { type: 'business' },
    { address: null },
    { address: { ...address, street: 'Vestergade 😊' } },
    { address: { ...address, street: '   ' } },
    { address: { ...address, houseNumber: 'Vestergade' } },
    { address: { ...address, postalCode: 'abc' } },
    { address: { ...address, postalCode: '80000' } },
    { address: { ...address, city: 'Aarhus 😊' } },
  ])('rejects invalid creation data %j', async (input) => {
    await expect(
      pipe.transform(
        { ...applicant, ...input },
        {
          type: 'body',
          metatype: CreateApplicantDto,
        },
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects invalid dot placement in a profile email', async () => {
    const { name, phoneNumber } = applicant;
    await expect(
      pipe.transform(
        { name, phoneNumber, email: 'for..navn@example.dk' },
        { type: 'body', metatype: UpdateApplicantDto },
      ),
    ).rejects.toMatchObject({ status: 400, response: { fields: ['email'] } });
  });

  it('includes the rejected CVR field in a profile error', async () => {
    const { name, email, phoneNumber } = applicant;
    await expect(
      pipe.transform(
        { name, email, phoneNumber, cvrNumber: '12345678' },
        { type: 'body', metatype: UpdateApplicantDto },
      ),
    ).rejects.toMatchObject({
      status: 400,
      response: { fields: ['cvrNumber'] },
    });
  });
});
