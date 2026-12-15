import { IsBoolean, IsString } from 'class-validator';

export class UpdateCaseWorkerDto {
  @IsString()
  name!: string;
  @IsString()
  email!: string;
  @IsString()
  phoneNumber!: string;
  @IsBoolean()
  isSuperUser!: boolean;
}
