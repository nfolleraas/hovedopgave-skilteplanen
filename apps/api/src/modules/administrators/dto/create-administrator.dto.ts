import { IsEmail, IsString, Matches } from 'class-validator';

export class CreateAdministratorDto {
  @IsString()
  @Matches(/^\p{L}+(?: \p{L}+)*$/u)
  name!: string;

  @IsEmail()
  email!: string;
}
