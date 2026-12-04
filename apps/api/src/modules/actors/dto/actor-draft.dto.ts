import { Type } from 'class-transformer';
import { IsObject, IsOptional, ValidateNested } from 'class-validator';
import { ContactPersonFieldsDto } from '../../contact-persons/dto/create-contact-person.dto.js';
import { CreateActorDto } from './create-actor.dto.js';

/** Actor fields and optional contact details submitted with an application draft. */
export class ActorDraftFieldsDto extends CreateActorDto {
  @IsOptional()
  @IsObject()
  @ValidateNested()
  @Type(() => ContactPersonFieldsDto)
  contactPerson?: ContactPersonFieldsDto;
}

/** Local editing keys never identify an existing persisted actor during submission. */
export type ActorDraftDto = Omit<
  ActorDraftFieldsDto,
  'applicationCaseNumber'
> & {
  uuid: string;
};
