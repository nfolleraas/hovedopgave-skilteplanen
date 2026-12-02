import { describe, expect, it } from 'vitest';
import { Prisma } from '../../../generated/prisma/client.js';
import { mapApplicantError } from './applicant-error.mapper.js';

describe('mapApplicantError', () => {
  it.each(['P1001', 'P1002', 'P1017'])(
    'reports database connection failure %s for both flows',
    (code) => {
      const error = new Prisma.PrismaClientKnownRequestError('Unavailable', {
        code,
        clientVersion: 'test',
      });

      for (const operation of ['create', 'update'] as const) {
        expect(() => mapApplicantError(error, operation)).toThrow(
          expect.objectContaining({ status: 503, cause: error }),
        );
      }
    },
  );

  it('identifies a profile email conflict without a Prisma target', () => {
    const error = new Prisma.PrismaClientKnownRequestError('duplicate', {
      code: 'P2002',
      clientVersion: 'test',
    });

    expect(() => mapApplicantError(error, 'update')).toThrow(
      expect.objectContaining({
        response: {
          message:
            'The email address cannot be used. Enter a different address.',
          fields: ['email'],
        },
      }),
    );
  });

  it('rethrows non-Prisma errors unchanged', () => {
    expect(() => mapApplicantError(new Error('boom'), 'create')).toThrow(
      'boom',
    );
  });
});
