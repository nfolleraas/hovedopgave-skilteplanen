import { Allow } from 'class-validator';

export class UpdateCaseWorkerDto {
  @Allow()
  name!: string;
  @Allow()
  email!: string;
  @Allow()
  phoneNumber!: string;
  @Allow()
  isSuperUser!: boolean;
}
