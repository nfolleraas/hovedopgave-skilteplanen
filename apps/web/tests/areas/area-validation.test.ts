import { describe, expect, test } from 'vitest';
import { ApplicationType, Status } from '../../src/constants/domain-enums.js';
import {
  calculateAreaInSquareMeters,
  canDeleteArea,
  canEditAreas,
  emptyAreaFormValues,
  formatSquareMeters,
  parseDecimal,
  toAreaFormValues,
  toAreaInput,
  validateArea,
} from '../../src/pages/areas-page/area-validation.js';
import type { Area, AreaFormValues } from '../../src/types/area.types.js';

const complete: AreaFormValues = {
  ...emptyAreaFormValues,
  roadName: 'Strandvej',
  roadOwnership: 'Municipality',
  postalCode: '5000',
  houseNumberFrom: '10',
  houseNumberTo: '24',
  roadSection: 'Pavement',
  roadSide: 'Right',
  direction: 'Along',
  lengthInMeters: '18',
  widthInMeters: '0,6',
  depthInMeters: '1,2',
};

const searched = { includeRoad: false };

test('permit dates are required in the editor and can be the same day', () => {
  const type = ApplicationType.RoadUsePermit;
  const values = { ...complete, startDate: '', endDate: '' };
  expect(validateArea(type, values, searched)).toMatchObject({
    startDate: 'required',
    endDate: 'required',
  });
  values.startDate = '2026-04-02';
  values.endDate = '2026-04-01';
  expect(validateArea(type, values, searched).endDate).toBe('dateOrder');
  values.endDate = values.startDate;
  expect(validateArea(type, values, searched)).toEqual({});
});

describe('house numbers or alternative description (UC-034 F1)', () => {
  test('house numbers or a description is enough', () => {
    expect(
      validateArea(ApplicationType.ExcavationPermit, complete, searched),
    ).toEqual({});
    const values = {
      ...complete,
      houseNumberFrom: '',
      houseNumberTo: '',
      alternativeDescription: 'Ud for havnen',
    };
    expect(
      validateArea(ApplicationType.ExcavationPermit, values, searched),
    ).toEqual({});
  });

  test('one of them is required', () => {
    const values = { ...complete, houseNumberFrom: '', houseNumberTo: '' };
    expect(
      validateArea(ApplicationType.ExcavationPermit, values, searched),
    ).toEqual({
      houseNumberFrom: 'houseNumberOrDescription',
      houseNumberTo: 'houseNumberOrDescription',
      alternativeDescription: 'houseNumberOrDescription',
    });
  });

  test('both house numbers are needed without a description', () => {
    const values = { ...complete, houseNumberTo: '' };
    expect(
      Object.keys(
        validateArea(ApplicationType.ExcavationPermit, values, searched),
      ),
    ).toEqual(['houseNumberTo']);
  });
});

describe('fields per application type', () => {
  const withoutDirectionAndDepth = {
    ...complete,
    direction: '' as const,
    depthInMeters: '',
  };

  test('excavation permits require direction and depth', () => {
    expect(
      validateArea(
        ApplicationType.ExcavationPermit,
        withoutDirectionAndDepth,
        searched,
      ),
    ).toEqual({ direction: 'required', depthInMeters: 'required' });
  });

  test('containers skip direction and depth (UC-034 A1)', () => {
    expect(
      validateArea(
        ApplicationType.RoadUsePermit,
        withoutDirectionAndDepth,
        searched,
      ),
    ).toEqual({});
    const input = toAreaInput(
      ApplicationType.RoadUsePermit,
      complete,
      searched,
    );
    expect(input).not.toHaveProperty('direction');
    expect(input).not.toHaveProperty('depthInMeters');
  });

  test('manual roads require street name, road status and postal code', () => {
    expect(
      validateArea(
        ApplicationType.RoadUsePermit,
        {
          ...withoutDirectionAndDepth,
          roadName: '',
          roadOwnership: '',
          postalCode: '50',
        },
        { includeRoad: true },
      ),
    ).toEqual({
      roadName: 'required',
      roadOwnership: 'required',
      postalCode: 'postalCode',
    });
  });

  test('sizes must be greater than 0', () => {
    const values = { ...complete, lengthInMeters: '0', widthInMeters: 'abc' };
    expect(
      validateArea(ApplicationType.ExcavationPermit, values, searched),
    ).toEqual({
      lengthInMeters: 'positiveNumber',
      widthInMeters: 'positiveNumber',
    });
  });

  test('every area needs a road status, also a searched road', () => {
    expect(
      validateArea(
        ApplicationType.ExcavationPermit,
        { ...complete, roadOwnership: '' },
        searched,
      ),
    ).toEqual({ roadOwnership: 'required' });
  });

  test('road element Other needs a description', () => {
    const values = { ...complete, roadSection: 'Other' as const };
    expect(
      validateArea(ApplicationType.ExcavationPermit, values, searched),
    ).toEqual({ roadSectionDescription: 'required' });
  });
});

describe('area calculation', () => {
  test('parses Danish decimal commas', () => {
    expect(parseDecimal('0,6')).toBe(0.6);
    expect(parseDecimal(' 18 ')).toBe(18);
    expect(parseDecimal('1,2,3')).toBeUndefined();
  });

  test('a point separates thousands and is not a decimal mark', () => {
    expect(parseDecimal('1.000')).toBe(1000);
    expect(parseDecimal('1.000,5')).toBe(1000.5);
    expect(parseDecimal('12.345.678')).toBe(12345678);
    expect(parseDecimal('1.5')).toBeUndefined();
    expect(parseDecimal('1000.000,5')).toBeUndefined();
  });

  test('area is length times width with one decimal and a comma', () => {
    const area = calculateAreaInSquareMeters('18', '0,6');
    expect(area).toBeCloseTo(10.8);
    expect(formatSquareMeters(area ?? 0)).toBe('10,8');
    expect(calculateAreaInSquareMeters('18', '')).toBeUndefined();
  });
});

test('the last area cannot be deleted (UC-035 F1)', () => {
  expect(canDeleteArea(1)).toBe(false);
  expect(canDeleteArea(2)).toBe(true);
});

test('areas can only change while the application is a draft or needs changes', () => {
  expect(canEditAreas(Status.Draft)).toBe(true);
  expect(canEditAreas(Status.ChangeRequired)).toBe(true);
  expect(canEditAreas(Status.InProgress)).toBe(false);
  expect(canEditAreas(Status.Approved)).toBe(false);
  expect(canEditAreas(Status.Rejected)).toBe(false);
});

test('a saved area becomes form text with Danish decimal commas (UC-036)', () => {
  const saved: Area = {
    uuid: 'a1',
    applicationId: 'APP-1',
    roadName: 'Strandvej',
    roadOwnership: 'Municipality',
    postalCode: '5000',
    houseNumberFrom: null,
    houseNumberTo: null,
    alternativeDescription: 'Ud for havnen',
    roadSection: null,
    roadSectionDescription: null,
    roadSide: 'Left',
    direction: null,
    lengthInMeters: 18,
    widthInMeters: 0.6,
    depthInMeters: null,
    areaInSquareMeters: 10.8,
  };

  expect(toAreaFormValues(saved)).toEqual({
    roadName: 'Strandvej',
    roadOwnership: 'Municipality',
    postalCode: '5000',
    houseNumberFrom: '',
    houseNumberTo: '',
    alternativeDescription: 'Ud for havnen',
    roadSection: '',
    roadSectionDescription: '',
    roadSide: 'Left',
    direction: '',
    lengthInMeters: '18',
    widthInMeters: '0,6',
    depthInMeters: '',
  });
});

test.each([
  '{"uuid":"local","isManual":true}',
  '{"uuid":"local","isManual":true,"roadName":null,"postalCode":null,"lengthInMeters":null}',
])(
  'restores incomplete area draft %s as editable empty fields',
  /**
   * Checks that incomplete saved fields remain editable and fail validation safely.
   * @param snapshot - The incomplete area JSON accepted by the draft API
   * @returns Nothing after checking restored values and validation errors
   */
  (snapshot): void => {
    const saved: Partial<Area> = JSON.parse(snapshot);
    const values = toAreaFormValues(saved);

    expect(values).toEqual(emptyAreaFormValues);
    expect(
      validateArea(ApplicationType.RoadUsePermit, values, {
        includeRoad: true,
      }),
    ).toMatchObject({
      roadName: 'required',
      postalCode: 'required',
      lengthInMeters: 'required',
      widthInMeters: 'required',
    });
  },
);

describe('request body', () => {
  test('a searched road sends the road status and the details', () => {
    expect(
      toAreaInput(ApplicationType.ExcavationPermit, complete, searched),
    ).toEqual({
      roadOwnership: 'Municipality',
      houseNumberFrom: '10',
      houseNumberTo: '24',
      alternativeDescription: null,
      roadSection: 'Pavement',
      roadSectionDescription: null,
      roadSide: 'Right',
      direction: 'Along',
      lengthInMeters: 18,
      widthInMeters: 0.6,
      depthInMeters: 1.2,
    });
  });

  test('a manual road also sends the trimmed road fields (UC-034 A3)', () => {
    const input = toAreaInput(
      ApplicationType.RoadUsePermit,
      { ...complete, roadName: ' Ny vej ', postalCode: ' 5200 ' },
      { includeRoad: true },
    );
    expect(input).toMatchObject({
      roadName: 'Ny vej',
      roadOwnership: 'Municipality',
      postalCode: '5200',
    });
  });
});
