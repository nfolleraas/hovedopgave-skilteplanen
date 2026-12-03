import { IsString } from 'class-validator';
import { UpdateCaseWorkerDto } from './update-case-worker.dto.js';

export class CreateCaseWorkerDto extends UpdateCaseWorkerDto {
  @IsString()
  employeeNumber!: string;
  @IsString()
  password!: string;
}
