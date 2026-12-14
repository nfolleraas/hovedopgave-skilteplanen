import { Type } from 'class-transformer';
import {
  IsObject,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { MunicipalityAddressDto } from './municipality-address.dto.js';

export class UpdateMunicipalityDto {
  @IsOptional()
  @IsObject()
  expected?: Pick<UpdateMunicipalityDto, 'email' | 'phoneNumber' | 'address'>;

  @IsOptional()
  @IsString()
  email?: string;

  @IsOptional()
  @IsString()
  phoneNumber?: string;

  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(
    /**
     * Supplies the class for transforming and validating the nested address.
     * @returns The municipality address DTO class
     */
    () => MunicipalityAddressDto,
  )
  address?: MunicipalityAddressDto;
}
