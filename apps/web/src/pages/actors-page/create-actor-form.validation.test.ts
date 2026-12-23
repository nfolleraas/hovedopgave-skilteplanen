import { describe, expect, it } from 'vitest';
import i18n, { i18nReady } from '../../config/i18n';
import type { CreateActorValues } from './actor.types.js';
import {
  toActorSubmission,
  validateActorCvr,
  validateCreateActor,
} from './create-actor-form.validation.js';

await i18nReady;
const t = i18n.getFixedT('da');

const privateActor: CreateActorValues = {
  role: 'Private',
  name: ' Jane Doe ',
  phoneNumber: '01234567',
  email: ' jane@example.com ',
  address: {
    street: ' Testvej ',
    houseNumber: ' 1 ',
    postalCode: ' 5000 ',
    city: ' Odense ',
  },
  addressId: 'selected-address-id',
  cvrNumber: '',
  department: '',
};

describe('create actor form', () => {
  it('allows business actors without a department', /**
   * Checks that blank departments do not prevent actor submission.
   * @returns Nothing after the assertions
   */ () => {
    for (const department of ['', '   ']) {
      const values: CreateActorValues = {
        ...privateActor,
        role: 'Contractor',
        cvrNumber: '12345678',
        department,
      };
      expect(validateCreateActor(values, t)).toStrictEqual({});
      expect(toActorSubmission(values).department).toBe('');
    }
  });

  it('trims private actors and excludes hidden business fields', () => {
    const values = {
      ...privateActor,
      cvrNumber: '12345678',
      department: '87654321',
    };
    expect(validateCreateActor(values, t)).toStrictEqual({});
    expect(toActorSubmission(values)).toStrictEqual({
      role: 'Private',
      name: 'Jane Doe',
      phoneNumber: '01234567',
      email: 'jane@example.com',
      address: {
        street: 'Testvej',
        houseNumber: '1',
        postalCode: '5000',
        city: 'Odense',
      },
    });
  });

  it('requires a role and rejects whitespace-only common fields', () => {
    const errors = validateCreateActor(
      {
        ...privateActor,
        role: '',
        name: ' ',
        address: null,
        addressId: null,
      },
      t,
    );
    expect(errors.role).toBeTruthy();
    expect(errors.name).toBeTruthy();
    expect(errors.address).toBeTruthy();
  });

  it('requires an address selected from the API and prevents invalid submissions', () => {
    const unverified = { ...privateActor, addressId: null };
    expect(validateCreateActor(unverified, t).address).toBeTruthy();
    expect(() => toActorSubmission(unverified)).toThrow(/Vælg en adresse/);
    const incomplete = {
      ...privateActor,
      address: {
        street: 'Testvej',
        houseNumber: '1',
        postalCode: '5000',
        city: ' ',
      },
    };
    expect(validateCreateActor(incomplete, t).address).toBeTruthy();
    expect(() => toActorSubmission(incomplete)).toThrow(/Vælg en adresse/);
  });

  it('requires eight-digit phone and CVR numbers but allows an empty department', () => {
    const errors = validateCreateActor(
      {
        ...privateActor,
        role: 'Contractor',
        phoneNumber: '1234567',
        cvrNumber: '123456789',
      },
      t,
    );
    expect(errors.department).toBeUndefined();
    for (const field of ['phoneNumber', 'cvrNumber'] as const) {
      expect(errors[field]).toBeTruthy();
    }
  });

  it('preserves leading zeros in business fields and rejects invalid email', () => {
    const values: CreateActorValues = {
      ...privateActor,
      role: 'Supplier',
      cvrNumber: '00123456',
      department: '00001234',
    };
    expect(validateCreateActor(values, t)).toStrictEqual({});
    expect(toActorSubmission(values).department).toBe('00001234');
    expect(Object.hasOwn(toActorSubmission(values), 'contactPerson')).toBe(
      false,
    );
    expect(
      validateCreateActor({ ...values, email: 'invalid' }, t).email,
    ).toBeTruthy();
  });

  it('saves a business actor without contact details', () => {
    const values: CreateActorValues = {
      ...privateActor,
      role: 'Contractor',
      cvrNumber: '12345678',
      department: 'Anlæg',
    };
    expect(validateCreateActor(values, t)).toStrictEqual({});
    expect(toActorSubmission(values)).toStrictEqual({
      role: 'Contractor',
      name: 'Jane Doe',
      phoneNumber: '01234567',
      email: 'jane@example.com',
      address: {
        street: 'Testvej',
        houseNumber: '1',
        postalCode: '5000',
        city: 'Odense',
      },
      cvrNumber: '12345678',
      department: 'Anlæg',
    });
  });
});

describe('actor CVR verification before saving', () => {
  it('skips lookup for private actors and malformed CVR numbers', async () => {
    const originalFetch = globalThis.fetch;
    let requests = 0;
    try {
      globalThis.fetch = async () => {
        requests++;
        throw new Error('Unexpected lookup');
      };
      expect(await validateActorCvr(privateActor, t)).toBe(undefined);
      expect(
        (await validateActorCvr(
          {
            role: 'Supplier',
            cvrNumber: '123',
          },
          t,
        )) ?? '',
      ).toMatch(/8 cifre/);
      expect(requests).toBe(0);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('accepts a CVR number confirmed by the API and checks changed numbers', async () => {
    const originalFetch = globalThis.fetch;
    try {
      globalThis.fetch = async (input) => {
        expect(input).toBe('https://apicvr.dk/api/v1/00123456');
        return Response.json({ vat: 123456, name: 'Eksempel A/S' });
      };
      expect(
        await validateActorCvr(
          { role: 'Supplier', cvrNumber: ' 00123456 ' },
          t,
        ),
      ).toBe(undefined);
      globalThis.fetch = async (input) => {
        expect(input).toBe('https://apicvr.dk/api/v1/87654321');
        return new Response(null, { status: 404 });
      };
      expect(
        (await validateActorCvr(
          {
            role: 'Supplier',
            cvrNumber: '87654321',
          },
          t,
        )) ?? '',
      ).toMatch(/ikke fundet/);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });

  it('blocks saving when lookup fails or returns a different company', async () => {
    const originalFetch = globalThis.fetch;
    const values = { role: 'Supplier', cvrNumber: '12345678' } as const;
    try {
      for (const status of [404, 502]) {
        globalThis.fetch = async () => new Response(null, { status });
        expect(await validateActorCvr(values, t)).toBeTruthy();
      }
      globalThis.fetch = async () => {
        throw new TypeError('Failed to fetch');
      };
      expect((await validateActorCvr(values, t)) ?? '').toMatch(/Prøv igen/);
      globalThis.fetch = async () =>
        Response.json({ vat: 87654321, name: 'Forkert virksomhed' });
      expect((await validateActorCvr(values, t)) ?? '').toMatch(
        /ugyldigt svar/,
      );
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
