import { OmitType } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsArray, IsOptional, ValidateNested } from 'class-validator';
import { ContactPersonFieldsDto } from '../../contact-persons/dto/create-contact-person.dto.js';
import { CreateActorDto } from './create-actor.dto.js';

/** Actor fields and the contact persons submitted with an application draft. */
export class ActorDraftFieldsDto extends OmitType(CreateActorDto, [
  'contactPerson',
] as const) {
  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ContactPersonFieldsDto)
  contactPersons?: ContactPersonFieldsDto[];
}

/** Local editing keys never identify an existing persisted actor during submission. */
export type ActorDraftDto = Omit<
  ActorDraftFieldsDto,
  'applicationCaseNumber'
> & {
  uuid: string;
};
