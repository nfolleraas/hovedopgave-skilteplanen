import { Transform } from 'class-transformer';
import { Equals, IsEmail, Matches, ValidateIf } from 'class-validator';
import { isProvided } from '../../../common/is-provided.js';
import {
  applicantPhonePattern,
  businessNamePattern,
  trimApplicantField,
} from '../rules/applicant-rules.js';

export class UpdateApplicantDto {
  @ValidateIf(isProvided)
  @Transform(trimApplicantField)
  @Matches(businessNamePattern, { message: 'Enter a valid applicant name' })
  name?: string;

  @ValidateIf(isProvided)
  @Transform(trimApplicantField)
  @IsEmail(
    { allow_utf8_local_part: false },
    { message: 'Invalid email address' },
  )
  email?: string;

  @ValidateIf(isProvided)
  @Transform(trimApplicantField)
  @Matches(applicantPhonePattern, {
    message: 'Phone number must contain 8 digits',
  })
  phoneNumber?: string;

  @Equals(undefined, { message: 'CVR number cannot be changed' })
  cvrNumber?: never;
}
