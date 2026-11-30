import { Allow } from 'class-validator';
import { UpdateCaseWorkerDto } from './update-case-worker.dto.js';

export class CreateCaseWorkerDto extends UpdateCaseWorkerDto {
  @Allow()
  employeeNumber!: string;
  @Allow()
  password!: string;
}
