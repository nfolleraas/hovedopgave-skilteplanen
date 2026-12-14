import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';
import { CreateAddressDto } from '../../address/dto/create-address.dto.js';

const addressNamePattern = /^(?=.*\p{L})[\p{L}\p{M}0-9 .,'’&()/-]+$/u;

export class ApplicantAddressDto extends CreateAddressDto {
  @ApiProperty()
  @Matches(addressNamePattern, { message: 'Enter a valid street name' })
  declare street: string;

  @ApiProperty()
  @Matches(/^[0-9]+[a-z]?(?:[-/][0-9]+[a-z]?)?$/i, {
    message: 'Enter a valid house number',
  })
  declare houseNumber: string;

  @ApiProperty()
  @Matches(/^[0-9]{4}$/, { message: 'Postal code must contain 4 digits' })
  declare postalCode: string;

  @ApiProperty()
  @Matches(addressNamePattern, { message: 'Enter a valid city name' })
  declare city: string;
}
