import { BadRequestException } from '@nestjs/common';
import type { AreaDraftDto, AreaEditorDraftDto } from './dto/area-draft.dto.js';

/**
 * Checks area draft structure while allowing missing or unfinished field values.
 * @param value - Untrusted area drafts
 * @returns Nothing when the draft structure is valid
 */
export function validateAreaDrafts(
  value: unknown,
): asserts value is AreaDraftDto[] {
  if (!Array.isArray(value))
    throw new BadRequestException('areas must be an array.');
  const keys = new Set<string>();
  for (const area of value) {
    if (
      !area ||
      typeof area !== 'object' ||
      Array.isArray(area) ||
      typeof area.uuid !== 'string' ||
      !area.uuid.trim() ||
      keys.has(area.uuid)
    )
      throw new BadRequestException('Each area must have a unique draft ID.');
    keys.add(area.uuid);
    for (const field of [
      'roadName',
      'roadOwnership',
      'postalCode',
      'city',
      'houseNumberFrom',
      'houseNumberTo',
      'alternativeDescription',
      'roadSection',
      'roadSectionDescription',
      'roadSide',
      'direction',
    ]) {
      if (
        area[field] !== undefined &&
        area[field] !== null &&
        typeof area[field] !== 'string'
      )
        throw new BadRequestException(`areas.${field} must be text.`);
    }
    for (const field of ['lengthInMeters', 'widthInMeters', 'depthInMeters']) {
      if (
        area[field] !== undefined &&
        area[field] !== null &&
        (typeof area[field] !== 'number' || !Number.isFinite(area[field]))
      )
        throw new BadRequestException(
          `areas.${field} must be a finite number.`,
        );
    }
    if (area.isManual !== undefined && typeof area.isManual !== 'boolean')
      throw new BadRequestException('areas.isManual must be a boolean.');
  }
}

/**
 * Checks the saved area editor state without requiring complete area fields.
 * @param value - Untrusted editor snapshot
 * @returns Nothing when unfinished input can be safely restored
 */
export function validateAreaEditorDraft(
  value: unknown,
): asserts value is AreaEditorDraftDto {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new BadRequestException('areaDraft must be an object.');
  const editor = value as Record<string, unknown>;
  if (
    !Array.isArray(editor.entries) ||
    typeof editor.showErrors !== 'boolean' ||
    !Number.isSafeInteger(editor.nextTempId) ||
    (editor.nextTempId as number) < 1
  )
    throw new BadRequestException('areaDraft contains invalid editor state.');
  const keys = new Set<string>();
  for (const entry of editor.entries) {
    if (
      !entry ||
      typeof entry !== 'object' ||
      typeof entry.key !== 'string' ||
      keys.has(entry.key) ||
      !['manual', 'search'].includes(entry.source)
    )
      throw new BadRequestException('areaDraft contains an invalid entry.');
    keys.add(entry.key);
    if (entry.saved !== null) validateAreaDrafts([entry.saved]);
  }
  for (const field of ['activeKey', 'pendingKey']) {
    if (
      editor[field] !== null &&
      (typeof editor[field] !== 'string' || !keys.has(editor[field] as string))
    )
      throw new BadRequestException(
        `areaDraft.${field} must refer to an existing entry.`,
      );
  }
  if (
    editor.draft !== null &&
    (!editor.draft ||
      typeof editor.draft !== 'object' ||
      Array.isArray(editor.draft) ||
      Object.values(editor.draft).some((item) => typeof item !== 'string'))
  )
    throw new BadRequestException('areaDraft.draft must contain text fields.');
}
