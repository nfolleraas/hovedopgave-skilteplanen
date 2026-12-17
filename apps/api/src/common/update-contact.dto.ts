import { IsEmail, Matches, ValidateIf } from 'class-validator';
import { isProvided } from './is-provided.js';

export class UpdateContactDto {
  @ValidateIf(isProvided)
  @Matches(/^(?=.*\p{L})[\p{L}\p{M} '’-]+$/u)
  name?: string;

  @ValidateIf(isProvided)
  @IsEmail({ allow_utf8_local_part: false })
  email?: string;
}
