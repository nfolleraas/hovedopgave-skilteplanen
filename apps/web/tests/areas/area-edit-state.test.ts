import { describe, expect, test } from 'vitest';
import {
  type AreaEditState,
  areaEditReducer,
  getActiveEntry,
  initialAreaEditState,
  isDirty,
  isRoadEditable,
  nextManualKey,
} from '../../src/pages/areas-page/area-edit-state.js';
import type { Area } from '../../src/types/area.types.js';

function buildArea(uuid: string, overrides: Partial<Area> = {}): Area {
  return {
    uuid,
    applicationId: 'APP-1',
    roadName: 'Strandvej',
    roadOwnership: 'Municipality',
    postalCode: '5000',
    houseNumberFrom: '10',
    houseNumberTo: '24',
    alternativeDescription: null,
    isManual: false,
    roadSection: 'Pavement',
    roadSectionDescription: null,
    roadSide: 'Right',
    direction: 'Along',
    lengthInMeters: 18,
    widthInMeters: 0.6,
    depthInMeters: 1.2,
    areaInSquareMeters: 10.8,
    ...overrides,
  };
}

function loaded(): AreaEditState {
  return areaEditReducer(initialAreaEditState, {
    type: 'loaded',
    areas: [buildArea('a1'), buildArea('a2', { roadName: 'Havnegade' })],
  });
}

test('reverting a permit date clears the unsaved override', /**
 * Checks that a date-only edit can be undone.
 * @returns Nothing after checking the restored state
 */ (): void => {
  const state = areaEditReducer(loaded(), { type: 'open', key: 'a1' });
  const edit = {
    type: 'change',
    field: 'startDate',
    originalDate: '2026-10-01',
  } as const;
  const changed = areaEditReducer(state, { ...edit, value: '2026-10-02' });
  expect(isDirty(changed)).toBe(true);
  expect(
    isDirty(areaEditReducer(changed, { ...edit, value: edit.originalDate })),
  ).toBe(false);
});

describe('create area (UC-034)', () => {
  test('roads from the map step are added collapsed as searched roads', () => {
    let state = areaEditReducer(loaded(), { type: 'open', key: 'a1' });
    state = areaEditReducer(state, {
      type: 'added',
      areas: [buildArea('a3', { roadName: 'Kirkestræde' })],
    });

    expect(state.entries.map((entry) => entry.key)).toEqual(['a1', 'a2', 'a3']);
    expect(state.entries[2]).toMatchObject({ source: 'search' });
    expect(state.activeKey).toBe('a1');
  });

  test('a manual area gets a temporary key until it is saved', () => {
    const before = loaded();
    expect(nextManualKey(before)).toBe('new-1');

    let state = areaEditReducer(before, { type: 'addManual' });
    expect(state.activeKey).toBe('new-1');
    expect(state.entries.at(-1)).toEqual({
      key: 'new-1',
      saved: null,
      source: 'manual',
    });

    state = areaEditReducer(state, {
      type: 'saved',
      key: 'new-1',
      area: buildArea('a3', { roadName: 'Ny vej', isManual: true }),
    });
    const saved = state.entries.find((entry) => entry.key === 'a3');
    expect(saved?.source).toBe('manual');
    expect(state.activeKey).toBeNull();
  });

  test('cancelling an unsaved manual area removes it', () => {
    let state = areaEditReducer(loaded(), { type: 'addManual' });
    state = areaEditReducer(state, { type: 'cancel' });
    expect(state.entries).toHaveLength(2);
    expect(state.activeKey).toBeNull();
  });

  test('searched roads are read-only, manual roads are editable', () => {
    let state = loaded();
    expect(isRoadEditable(state.entries[0])).toBe(false);

    state = areaEditReducer(state, { type: 'addManual' });
    const manual = getActiveEntry(state);
    expect(manual && isRoadEditable(manual)).toBe(true);
  });

  test('a manual road stays editable after a page reload', () => {
    const state = areaEditReducer(initialAreaEditState, {
      type: 'loaded',
      areas: [buildArea('a1'), buildArea('a2', { isManual: true })],
    });
    expect(state.entries.map((entry) => entry.source)).toEqual([
      'search',
      'manual',
    ]);
    expect(isRoadEditable(state.entries[1])).toBe(true);
  });
});

describe('update area (UC-036)', () => {
  test('Redigér prefills the form from the saved area', () => {
    const state = areaEditReducer(loaded(), { type: 'open', key: 'a1' });
    expect(state.draft).toMatchObject({
      roadName: 'Strandvej',
      houseNumberFrom: '10',
      roadSection: 'Pavement',
      widthInMeters: '0,6',
      depthInMeters: '1,2',
    });
    expect(isDirty(state)).toBe(false);
  });

  test('Annuller discards the changes and collapses the area', () => {
    let state = areaEditReducer(loaded(), { type: 'open', key: 'a1' });
    state = areaEditReducer(state, {
      type: 'change',
      field: 'lengthInMeters',
      value: '25',
    });
    expect(isDirty(state)).toBe(true);

    state = areaEditReducer(state, { type: 'cancel' });
    expect(state.activeKey).toBeNull();
    expect(state.draft).toBeNull();
    expect(isDirty(state)).toBe(false);

    state = areaEditReducer(state, { type: 'open', key: 'a1' });
    expect(state.draft?.lengthInMeters).toBe('18');
  });

  test('opening another area with unsaved changes asks first', () => {
    let state = areaEditReducer(loaded(), { type: 'open', key: 'a1' });
    state = areaEditReducer(state, {
      type: 'change',
      field: 'houseNumberTo',
      value: '30',
    });
    state = areaEditReducer(state, { type: 'open', key: 'a2' });
    expect(state.activeKey).toBe('a1');
    expect(state.pendingKey).toBe('a2');

    state = areaEditReducer(state, { type: 'discardAndOpenPending' });
    expect(state.activeKey).toBe('a2');
    expect(state.draft?.roadName).toBe('Havnegade');
  });

  test('a saved area collapses and keeps the saved values', () => {
    let state = areaEditReducer(loaded(), { type: 'open', key: 'a1' });
    state = areaEditReducer(state, {
      type: 'change',
      field: 'lengthInMeters',
      value: '25',
    });
    state = areaEditReducer(state, {
      type: 'saved',
      key: 'a1',
      area: buildArea('a1', { lengthInMeters: 25 }),
    });

    expect(state.activeKey).toBeNull();
    expect(isDirty(state)).toBe(false);
    expect(state.entries[0].saved?.lengthInMeters).toBe(25);
  });

  test('saving from the unsaved changes dialog opens the chosen area', () => {
    let state = areaEditReducer(loaded(), { type: 'open', key: 'a1' });
    state = areaEditReducer(state, {
      type: 'change',
      field: 'lengthInMeters',
      value: '25',
    });
    state = areaEditReducer(state, { type: 'open', key: 'a2' });
    state = areaEditReducer(state, {
      type: 'saved',
      key: 'a1',
      area: buildArea('a1', { lengthInMeters: 25 }),
    });

    expect(state.activeKey).toBe('a2');
    expect(state.pendingKey).toBeNull();
  });
});

test('deleting the open area closes it (UC-035)', () => {
  let state = areaEditReducer(loaded(), { type: 'open', key: 'a1' });
  state = areaEditReducer(state, { type: 'removed', key: 'a1' });

  expect(state.entries.map((entry) => entry.key)).toEqual(['a2']);
  expect(state.activeKey).toBeNull();
  expect(state.draft).toBeNull();
});
