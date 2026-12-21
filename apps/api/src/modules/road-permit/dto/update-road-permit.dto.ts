import type { AreaEditorDraftDto } from '../../areas/dto/area-draft.dto.js';
import type { CreateRoadPermitDto } from './create-road-permit.dto.js';

export class UpdateRoadPermitDto {
  areas?: CreateRoadPermitDto['areas'];
  areaDraft?: AreaEditorDraftDto;
  actors?: CreateRoadPermitDto['actors'];
  documents?: CreateRoadPermitDto['documents'];
  applicant?: Partial<CreateRoadPermitDto['applicant']>;
  applicantId?: string;
  applicantReference?: string;
  caseWorkerId?: string;
  confirmed?: boolean;
  contactInformation?: Partial<CreateRoadPermitDto['contactInformation']>;
  title?: string;
  municipalityName?: string | null;
  materials?: CreateRoadPermitDto['materials'];
  usageDetails?: Partial<CreateRoadPermitDto['usageDetails']>;
  roadMarking?: Partial<CreateRoadPermitDto['roadMarking']>;
  materialDraft?: Partial<{
    editingId: string | null;
    type: string;
    quantity: string;
    notes: string;
  }>;
}
