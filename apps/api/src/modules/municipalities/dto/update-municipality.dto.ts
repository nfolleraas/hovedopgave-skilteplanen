import { Allow } from 'class-validator';

export class UpdateMunicipalityDto {
  @Allow()
  email!: string;
  @Allow()
  phoneNumber!: string;
  @Allow()
  address!: {
    street: string;
    houseNumber: string;
    postalCode: string;
    city: string;
  };
}
