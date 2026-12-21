import { CreateActorDto } from './create-actor.dto.js';

/** Actor fields and optional contact details submitted with an application draft. */
export class ActorDraftFieldsDto extends CreateActorDto {}

/** Local editing keys never identify an existing persisted actor during submission. */
export type ActorDraftDto = Omit<
  ActorDraftFieldsDto,
  'applicationCaseNumber'
> & {
  uuid: string;
};
