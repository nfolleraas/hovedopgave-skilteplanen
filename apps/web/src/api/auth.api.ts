import { isAxiosError } from 'axios';
import type { AuthSession } from '../types/auth.types.js';
import { apiClient } from './client.api.js';

/**
 * Signs in an administrator using the backend's multipart form contract.
 * @param credentials - The administrator email and password.
 * @returns A promise that resolves when the session cookies are set.
 */
export function login(credentials: FormData): Promise<void> {
  return apiClient.postForm<void>('/auth/admin/login', credentials);
}

/**
 * Loads the current session, treating an unauthorized response as signed out.
 * @param signal - The signal for cancelling a stale session request.
 * @returns The current session or null.
 */
export async function getSession(
  signal?: AbortSignal,
): Promise<AuthSession | null> {
  try {
    const session = await apiClient.get<unknown>('/auth/me', signal);
    if (
      typeof session !== 'object' ||
      session === null ||
      !('subject' in session) ||
      typeof session.subject !== 'string' ||
      !('actor' in session) ||
      (session.actor !== 'APPLICANT' &&
        session.actor !== 'CASE_WORKER' &&
        session.actor !== 'ADMINISTRATOR') ||
      !('tokenUse' in session) ||
      (session.tokenUse !== 'ACCESS' && session.tokenUse !== 'ONBOARDING')
    ) {
      throw new Error('Invalid session response from /auth/me.');
    }
    const { subject, actor, tokenUse } = session;
    if (tokenUse === 'ACCESS') {
      if (actor !== 'CASE_WORKER') return { subject, actor, tokenUse };
      const municipalityId =
        'municipalityId' in session ? session.municipalityId : undefined;
      if (
        typeof municipalityId !== 'number' ||
        !Number.isSafeInteger(municipalityId) ||
        municipalityId <= 0
      ) {
        throw new Error('Invalid municipality ID in caseworker session.');
      }
      return { subject, actor, tokenUse, municipalityId };
    }
    if (actor !== 'APPLICANT') {
      throw new Error('Invalid actor in onboarding session.');
    }

    const applicantType =
      'applicantType' in session ? session.applicantType : undefined;
    if (applicantType !== 'Private' && applicantType !== 'Business') {
      throw new Error('Invalid applicant type in onboarding session.');
    }

    if (applicantType === 'Business') {
      const cvrNumber = 'cvrNumber' in session ? session.cvrNumber : undefined;
      if (typeof cvrNumber !== 'string' || !/^\d{8}$/.test(cvrNumber)) {
        throw new Error('Invalid CVR in business onboarding session.');
      }
      return { subject, actor, tokenUse, applicantType, cvrNumber };
    }
    return { subject, actor, tokenUse, applicantType };
  } catch (error) {
    if (isAxiosError(error) && error.response?.status === 401) return null;
    throw error;
  }
}

/**
 * Ends the current browser session.
 * @returns A promise that resolves when the server clears the session cookies.
 */
export function logout(): Promise<void> {
  return apiClient.post<void>('/auth/logout', {});
}
