import { Type } from 'class-transformer';
import {
  IsEmail,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { CreateAddressDto } from '../../address/dto/create-address.dto.js';
import { ContactPersonFieldsDto } from '../../contact-persons/dto/create-contact-person.dto.js';

export class UpdateActorDto {
  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/\S/)
  applicationCaseNumber?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ContactPersonFieldsDto)
  contactPerson?: ContactPersonFieldsDto | null;

  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsString()
  @Matches(/\S/)
  name?: string;

  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @Matches(/^\d{8}$/)
  phoneNumber?: string;

  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsEmail()
  email?: string;

  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @Matches(/^\d{8}$/)
  cvrNumber?: string;

  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsString()
  department?: string;

  @ValidateIf((_dto, value: unknown) => value !== undefined)
  @IsObject()
  @ValidateNested()
  @Type(() => CreateAddressDto)
  address?: CreateAddressDto;
}
