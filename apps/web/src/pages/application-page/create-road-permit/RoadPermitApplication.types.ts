import type { Area } from '../../../types/area.types';
import type {
  ActorSubmission,
  ContactPersonDraft,
} from '../../actors-page/actor.types';
import type { AreaEditState } from '../../areas-page/area-edit-state';
import type { Document } from '../../documents-page/document.types';

import type {
  CompanyInformation,
  ContactInformation,
  MaterialDraft,
  MaterialEntry,
  RoadMarkingDetails,
  UsageDetails,
} from './formTypes';

export type ApplicationActorDraft = ActorSubmission & {
  uuid: string;
  contactPersons?: ContactPersonDraft[];
};

export type RoadPermitApplication = {
  areas?: Area[];
  actors?: ApplicationActorDraft[];
  documents?: Document[];
  applicantId?: string;
  caseWorkerId?: string;
  applicantReference?: string;
  title: string;
  municipalityName: string | null;
  materials: MaterialEntry[];
  usageDetails: UsageDetails;
  contactInformation: ContactInformation;
  roadMarking: RoadMarkingDetails;
  applicant: CompanyInformation;
  confirmed: boolean;
};

export type RoadPermitDraft = Pick<
  RoadPermitApplication,
  | 'applicantReference'
  | 'title'
  | 'municipalityName'
  | 'materials'
  | 'usageDetails'
  | 'roadMarking'
> & {
  materialDraft: MaterialDraft;
  areas?: Area[];
  areaDraft?: AreaEditState;
  actors?: ApplicationActorDraft[];
  documents?: Document[];
  applicant?: CompanyInformation;
  applicantId?: string;
  caseWorkerId?: string;
  confirmed?: boolean;
};

export type RoadPermitDraftSnapshot = Partial<{
  areas: Area[];
  areaDraft: AreaEditState;
  actors: ApplicationActorDraft[];
  documents: Document[];
  applicant: Partial<CompanyInformation>;
  applicantId: string;
  caseWorkerId: string;
  confirmed: boolean;
  applicantReference: string;
  title: string;
  municipalityName: string | null;
  materials: MaterialEntry[];
  usageDetails: Partial<UsageDetails>;
  roadMarking: Partial<RoadMarkingDetails>;
  materialDraft: Partial<MaterialDraft>;
}>;
