import { Allow } from 'class-validator';

export class CreateMunicipalityDto {
  @Allow()
  name!: string;
  @Allow()
  region!: string;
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
