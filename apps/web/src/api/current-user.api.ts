import { isAxiosError } from 'axios';
import type { AuthSession } from '../types/auth.types.js';
import { apiClient } from './client.api.js';

const profilePaths = {
  APPLICANT: '/applicants/me',
  CASE_WORKER: '/case-workers/me',
  ADMINISTRATOR: '/administrators/me',
} satisfies Record<AuthSession['actor'], string>;

/**
 * Reads the current account's display name for the home page.
 * @param session - The verified session returned by the route loader.
 * @param signal - Cancels the request when the session or page changes.
 * @returns The trimmed name, or null when registration is incomplete.
 */
export async function getCurrentUserName(
  session: AuthSession,
  signal: AbortSignal,
): Promise<string | null> {
  if (session.tokenUse !== 'ACCESS') return null;
  const profile = await apiClient.get<unknown>(
    profilePaths[session.actor],
    signal,
  );
  if (
    !profile ||
    typeof profile !== 'object' ||
    !('name' in profile) ||
    typeof profile.name !== 'string' ||
    !profile.name.trim()
  ) {
    throw new Error('The current user profile is missing a display name.');
  }
  return profile.name.trim();
}

export interface ProfileInput {
  name: string;
  email: string;
  phoneNumber?: string;
}

export interface UserProfile extends ProfileInput {
  type?: 'Private' | 'Business';
  cvrNumber?: string | null;
}

export class ProfileError extends Error {
  readonly status: number;
  readonly fields: readonly string[];

  /**
   * Creates a profile request error with any fields reported by the API.
   * @param status - HTTP status of the failed request
   * @param fields - Field names associated with the failure
   * @param cause - Original Axios request error
   */
  constructor(status: number, fields: readonly string[], cause: unknown) {
    super('Profile request failed', { cause });
    this.status = status;
    this.fields = fields;
  }
}

/**
 * Validates and selects the fields displayed for the signed-in account.
 * @param actor - Account type from the protected route.
 * @param data - Untrusted response from the matching profile endpoint.
 * @returns Contact fields and any applicant-specific information.
 */
function parseProfile(actor: AuthSession['actor'], data: unknown): UserProfile {
  if (
    !data ||
    typeof data !== 'object' ||
    !('name' in data) ||
    typeof data.name !== 'string' ||
    !('email' in data) ||
    typeof data.email !== 'string'
  )
    throw new Error('Invalid contact details');
  const { name, email } = data;
  if (actor === 'ADMINISTRATOR') return { name, email };
  if (!('phoneNumber' in data) || typeof data.phoneNumber !== 'string')
    throw new Error('Invalid profile phone number');
  const { phoneNumber } = data;
  if (actor === 'CASE_WORKER') return { name, email, phoneNumber };
  if (
    !('type' in data) ||
    (data.type !== 'Private' && data.type !== 'Business') ||
    !('cvrNumber' in data) ||
    (data.cvrNumber !== null && typeof data.cvrNumber !== 'string')
  )
    throw new Error('Invalid applicant profile response');
  return {
    name,
    email,
    phoneNumber,
    type: data.type,
    cvrNumber: data.cvrNumber,
  };
}

/**
 * Sends a profile request and exposes field errors from failed responses.
 *
 * @param actor - Account type from the verified access session.
 * @param request - Shared API client operation
 * @returns The validated profile returned by the API
 * @throws {ProfileError} If the API request fails
 */
async function requestProfile(
  actor: AuthSession['actor'],
  request: () => Promise<unknown>,
): Promise<UserProfile> {
  let profile: unknown;
  try {
    profile = await request();
  } catch (error: unknown) {
    if (!isAxiosError(error) || error.code === 'ERR_CANCELED') throw error;

    const data: unknown = error.response?.data;
    const fields =
      typeof data === 'object' &&
      data !== null &&
      'fields' in data &&
      Array.isArray(data.fields)
        ? data.fields.filter(
            (field): field is string => typeof field === 'string',
          )
        : [];
    const status = error.response?.status ?? 503;
    if (status === 409 && !fields.length) fields.push('email');
    throw new ProfileError(status, fields, error);
  }
  return parseProfile(actor, profile);
}

/**
 * Loads the profile for the signed-in account.
 * @param actor - Account type from the protected route.
 * @param signal - Cancels the request when leaving the profile.
 * @returns The contact fields shown on the profile page.
 */
export function getProfile(
  actor: AuthSession['actor'],
  signal: AbortSignal,
): Promise<UserProfile> {
  return requestProfile(actor, () =>
    apiClient.get<unknown>(profilePaths[actor], signal),
  );
}

/**
 * Saves the editable fields permitted for the current account.
 * @param actor - Account type from the protected route.
 * @param data - Normalized contact details.
 * @returns The validated profile after saving.
 */
export function updateProfile(
  actor: AuthSession['actor'],
  data: ProfileInput,
): Promise<UserProfile> {
  const { name, email, phoneNumber } = data;
  const body =
    actor === 'CASE_WORKER'
      ? { phoneNumber }
      : actor === 'ADMINISTRATOR'
        ? { name, email }
        : { name, email, phoneNumber };
  return requestProfile(actor, () =>
    apiClient.patch<unknown>(profilePaths[actor], body),
  );
}

/**
 * Reads the current case worker's municipal superuser permission.
 * @param signal - Cancels the permission check when navigation is superseded.
 * @returns Whether the current case worker is a municipal superuser.
 */
export async function isCurrentCaseWorkerSuperuser(
  signal: AbortSignal,
): Promise<boolean> {
  const profile = await apiClient.get<unknown>('/case-workers/me', signal);
  if (
    typeof profile !== 'object' ||
    profile === null ||
    !('isSuperUser' in profile) ||
    typeof profile.isSuperUser !== 'boolean'
  ) {
    throw new Error(
      'Invalid superuser permission in /case-workers/me response.',
    );
  }
  return profile.isSuperUser;
}
