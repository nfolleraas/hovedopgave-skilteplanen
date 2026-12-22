import { Matches } from 'class-validator';

export class UpdateCaseWorkerProfileDto {
  @Matches(/^\d{8}$/)
  phoneNumber!: string;
}
