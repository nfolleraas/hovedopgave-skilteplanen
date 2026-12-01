export const applicantSaveError =
  'Kunne ikke gemme ansøgeren. Prøv igen senere eller kontakt support.';

export interface CreateApplicantInput {
  name: string;
  type: 'business' | 'private';
  phoneNumber: string;
  email: string;
  cvrNumber?: string;
  street: string;
  houseNumber: string;
  postalCode: string;
  city: string;
}

export interface ApplicantsActions {
  /**
   * Submits applicant and address fields to the creation endpoint.
   *
   * @param data - Applicant fields and selected address.
   * @returns A promise that resolves when the API acknowledges the request.
   */
  createApplicant(data: CreateApplicantInput): Promise<void>;
}

/**
 * Provides the applicant creation action used by the form.
 *
 * @returns The actions available to applicant UI callers.
 */
export function useApplicants(): ApplicantsActions {
  /**
   * Posts the applicant and maps API failures to user-facing errors.
   *
   * @param data - Applicant fields and selected address.
   * @returns A promise that resolves when the API acknowledges the request.
   */
  async function createApplicant(data: CreateApplicantInput): Promise<void> {
    const response = await fetch('/api/applicants', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).catch((error: unknown) => {
      throw new Error(applicantSaveError, { cause: error });
    });

    const result: unknown = await response.json().catch(() => undefined);

    if (response.status >= 500) {
      throw new Error(applicantSaveError);
    }

    if (response.status === 409) throw new Error(applicantSaveError);

    if (!response.ok) {
      let message = applicantSaveError;

      if (
        typeof result === 'object' &&
        result !== null &&
        'message' in result
      ) {
        const apiMessage = result.message;
        if (typeof apiMessage === 'string') {
          message = apiMessage;
        } else if (Array.isArray(apiMessage)) {
          message = apiMessage.join(', ');
        }
      }

      throw new Error(message);
    }

    if (
      response.status !== 202 ||
      typeof result !== 'object' ||
      result === null ||
      !('status' in result) ||
      result.status !== 'received'
    ) {
      throw new Error(applicantSaveError);
    }
  }

  return { createApplicant };
}
