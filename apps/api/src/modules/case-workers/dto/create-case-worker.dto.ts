import { IsBoolean, IsString } from 'class-validator';

export class CreateCaseWorkerDto {
  @IsString()
  employeeNumber!: string;
  @IsString()
  name!: string;
  @IsString()
  email!: string;
  @IsString()
  phoneNumber!: string;
  @IsBoolean()
  isSuperUser!: boolean;
}
