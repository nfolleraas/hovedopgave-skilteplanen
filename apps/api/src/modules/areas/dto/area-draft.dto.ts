import type { AreaCreateFieldsDto } from './create-area.dto.js';

/** Local identifiers let the draft editor distinguish areas before database creation. */
export type AreaDraftDto = Partial<AreaCreateFieldsDto> & { uuid: string };

/** Preserves unfinished area editor input as text when saving an application draft. */
export interface AreaEditorDraftDto {
  entries: {
    key: string;
    saved: AreaDraftDto | null;
    source: 'manual' | 'search';
  }[];
  activeKey: string | null;
  draft: Record<string, string> | null;
  showErrors: boolean;
  pendingKey: string | null;
  nextTempId: number;
}
