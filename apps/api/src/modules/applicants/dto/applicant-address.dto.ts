import { Matches } from 'class-validator';
import { CreateAddressDto } from '../../address/dto/create-address.dto.js';

const addressNamePattern = /^(?=.*\p{L})[\p{L}\p{M}0-9 .,'’&()/-]+$/u;

export class ApplicantAddressDto extends CreateAddressDto {
  @Matches(addressNamePattern, { message: 'Enter a valid street name' })
  declare street: string;

  @Matches(/^[0-9]+[a-z]?(?:[-/][0-9]+[a-z]?)?$/i, {
    message: 'Enter a valid house number',
  })
  declare houseNumber: string;

  @Matches(/^[0-9]{4}$/, { message: 'Postal code must contain 4 digits' })
  declare postalCode: string;

  @Matches(addressNamePattern, { message: 'Enter a valid city name' })
  declare city: string;
}
