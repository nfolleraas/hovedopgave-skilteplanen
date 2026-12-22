import { IntersectionType, PartialType, PickType } from '@nestjs/swagger';
import { CreateCaseWorkerDto } from './create-case-worker.dto.js';

export class UpdateCaseWorkerDto extends IntersectionType(
  PickType(CreateCaseWorkerDto, ['phoneNumber', 'isSuperUser']),
  PartialType(PickType(CreateCaseWorkerDto, ['name', 'email']), {
    skipNullProperties: false,
  }),
) {}
