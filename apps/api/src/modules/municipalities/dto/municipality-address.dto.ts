import { IsString } from 'class-validator';

export class MunicipalityAddressDto {
  @IsString()
  street!: string;

  @IsString()
  houseNumber!: string;

  @IsString()
  postalCode!: string;

  @IsString()
  city!: string;
}
