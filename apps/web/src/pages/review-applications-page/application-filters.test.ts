import { describe, expect, it } from 'vitest';
import type { SubmittedApplication } from '../../types/application-review.types.js';
import {
  defaultApplicationFilters,
  filterApplications,
} from './application-filters.js';

/**
 * Builds a listed application with optional overrides.
 * @param overrides - The fields to replace
 * @returns The listed application
 */
function application(
  overrides: Partial<SubmittedApplication>,
): SubmittedApplication {
  return {
    caseNumber: 'CASE',
    title: 'Ansøgning',
    type: 'RoadUsePermit',
    status: 'InProgress',
    startDate: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

const applications = [
  application({ caseNumber: 'old', startDate: '2026-01-01T00:00:00.000Z' }),
  application({
    caseNumber: 'new',
    startDate: '2026-12-24T00:00:00.000Z',
    status: 'Approved',
  }),
  application({ caseNumber: 'none', startDate: null, status: 'Rejected' }),
  application({
    caseNumber: 'dig',
    type: 'ExcavationPermit',
    startDate: '2026-06-01T00:00:00.000Z',
  }),
];

/**
 * Lists the case numbers in order.
 * @param list - The applications
 * @returns Their case numbers
 */
function caseNumbers(list: SubmittedApplication[]): string[] {
  return list.map(({ caseNumber }) => caseNumber);
}

describe('filterApplications', () => {
  it('shows every application, newest first, by default', () => {
    expect(
      caseNumbers(filterApplications(applications, defaultApplicationFilters)),
    ).toEqual(['new', 'dig', 'old', 'none']);
  });

  it('sorts oldest first and keeps missing dates last', () => {
    expect(
      caseNumbers(
        filterApplications(applications, {
          ...defaultApplicationFilters,
          dateOrder: 'oldest',
        }),
      ),
    ).toEqual(['old', 'dig', 'new', 'none']);
  });

  it('filters by status', () => {
    expect(
      caseNumbers(
        filterApplications(applications, {
          ...defaultApplicationFilters,
          status: 'Approved',
        }),
      ),
    ).toEqual(['new']);
  });

  it('filters by type and status together', () => {
    expect(
      caseNumbers(
        filterApplications(applications, {
          ...defaultApplicationFilters,
          type: 'ExcavationPermit',
          status: 'InProgress',
        }),
      ),
    ).toEqual(['dig']);
  });

  it('does not change the original list', () => {
    const copy = [...applications];
    filterApplications(applications, defaultApplicationFilters);
    expect(applications).toEqual(copy);
  });
});
