import { apiClient } from './client.api';

export type ApplicationScope = 'all' | 'mine';
export interface ApplicationSummary {
  caseNumber: string;
  title: string;
  type: string;
  status: string;
  createdAt: string | null;
}

/**
 * Loads scope choices available to the signed-in user.
 * @returns The scope choices permitted by the server
 */
export function getApplicationScopes(): Promise<ApplicationScope[]> {
  return apiClient.get('/applications/scopes');
}

/**
 * Loads the applications authorized by the server.
 * @param scope - The selected application scope
 * @returns Authorized application summaries
 */
export function listApplications(
  scope: ApplicationScope,
): Promise<ApplicationSummary[]> {
  return apiClient.get(`/applications?scope=${scope}`);
}
