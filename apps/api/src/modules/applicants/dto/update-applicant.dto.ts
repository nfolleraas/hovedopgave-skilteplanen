import { Transform } from 'class-transformer';
import { Allow, Equals, Matches } from 'class-validator';
import {
  businessNamePattern,
  emailPattern,
  phoneOrCvrPattern,
  trimApplicantField,
} from './applicant-field-rules.js';

export class UpdateApplicantDto {
  @Transform(trimApplicantField)
  @Matches(businessNamePattern, { message: 'Enter a valid applicant name' })
  name!: string;

  @Transform(trimApplicantField)
  @Matches(emailPattern, { message: 'Invalid email address' })
  email!: string;

  @Transform(trimApplicantField)
  @Matches(phoneOrCvrPattern, { message: 'Phone number must contain 8 digits' })
  phoneNumber!: string;

  @Equals(undefined, { message: 'CVR number cannot be changed' })
  cvrNumber?: never;

  // Older clients may send the profile type. The service uses the saved type.
  @Allow()
  type?: unknown;
}
