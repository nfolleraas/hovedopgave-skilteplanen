import type { Dispatch, SetStateAction } from 'react';
import type { ActorSubmission, SavedActor } from './actor.types.js';

export type ActorsPageContext = {
  deleteActor?: (uuid: string) => Promise<void>;
  actors: SavedActor[];
  setActors: Dispatch<SetStateAction<SavedActor[]>>;
  isLoading: boolean;
  loadFailed: boolean;
  retry: () => void;
  /** Saves a new actor and returns it as saved. */
  createActor: (actor: ActorSubmission) => Promise<SavedActor>;
  updateActor: (uuid: string, actor: ActorSubmission) => Promise<void>;
};
