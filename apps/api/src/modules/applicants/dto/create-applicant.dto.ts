import { ApiProperty } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsEmail,
  IsIn,
  IsObject,
  Matches,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { ApplicantType } from '../../../generated/prisma/enums.js';
import {
  applicantCvrPattern,
  applicantPhonePattern,
  businessNamePattern,
  trimApplicantField,
} from '../rules/applicant-rules.js';
import { ApplicantAddressDto } from './applicant-address.dto.js';

export class CreateApplicantDto {
  @ApiProperty()
  @Transform(trimApplicantField)
  @Matches(businessNamePattern, { message: 'Enter a valid applicant name' })
  name!: string;

  @ApiProperty({ enum: ApplicantType, default: ApplicantType.Private })
  @IsIn(['private', 'business'])
  type!: 'private' | 'business';

  @ApiProperty()
  @Transform(trimApplicantField)
  @Matches(applicantPhonePattern, {
    message: 'Phone number must contain 8 digits',
  })
  phoneNumber!: string;

  @ApiProperty()
  @Transform(trimApplicantField)
  @IsEmail(
    { allow_utf8_local_part: false },
    { message: 'Invalid email address' },
  )
  email!: string;

  @ApiProperty()
  @Transform(trimApplicantField)
  @ValidateIf(
    (dto: CreateApplicantDto, value: unknown) =>
      dto.type === 'business' || value !== undefined,
  )
  @Matches(applicantCvrPattern, { message: 'CVR number must contain 8 digits' })
  cvrNumber?: string;

  @ApiProperty()
  @IsObject()
  @ValidateNested()
  @Type(() => ApplicantAddressDto)
  address!: ApplicantAddressDto;
}
