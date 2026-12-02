import type { CreateActorDto } from './create-actor.dto.js';

/** Local editing keys never identify an existing persisted actor during submission. */
export type ActorDraftDto = Omit<CreateActorDto, 'applicationCaseNumber'> & {
  uuid: string;
};
