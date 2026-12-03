import { Type } from 'class-transformer';
import { IsDefined, IsObject, IsString, ValidateNested } from 'class-validator';
import { MunicipalityAddressDto } from './municipality-address.dto.js';

export class UpdateMunicipalityDto {
  @IsString()
  email!: string;

  @IsString()
  phoneNumber!: string;

  @IsDefined()
  @IsObject()
  @ValidateNested()
  @Type(
    /**
     * Supplies the class for transforming and validating the nested address.
     * @returns The municipality address DTO class
     */
    () => MunicipalityAddressDto,
  )
  address!: MunicipalityAddressDto;
}
