import { Transform } from 'class-transformer';
import { Equals, IsEmail, Matches } from 'class-validator';
import {
  businessNamePattern,
  phoneOrCvrPattern,
  trimApplicantField,
} from './applicant-field-rules.js';

export class UpdateApplicantDto {
  @Transform(trimApplicantField)
  @Matches(businessNamePattern, { message: 'Enter a valid applicant name' })
  name!: string;

  @Transform(trimApplicantField)
  @IsEmail(
    { allow_utf8_local_part: false },
    { message: 'Invalid email address' },
  )
  email!: string;

  @Transform(trimApplicantField)
  @Matches(phoneOrCvrPattern, { message: 'Phone number must contain 8 digits' })
  phoneNumber!: string;

  @Equals(undefined, { message: 'CVR number cannot be changed' })
  cvrNumber?: never;
}
