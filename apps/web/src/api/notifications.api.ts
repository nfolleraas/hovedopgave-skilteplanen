/**
 * Resolves the dashboard endpoint for the selected role.
 * @param municipalityId - Worker municipality or null for the applicant
 * @returns The role-specific notification URL
 */
export function notificationUrl(municipalityId: number | null): string {
  return municipalityId === null
    ? '/api/applicants/notifications'
    : `/api/case-workers/notifications/${municipalityId}`;
}
const events = [
  'Approved',
  'Rejected',
  'ChangeRequired',
  'Message',
  'Feedback',
] as const;

const statuses = [
  'Draft',
  'InProgress',
  'Approved',
  'Rejected',
  'ChangeRequired',
] as const;

export interface CaseNotification {
  uuid: string;
  date: string;
  isRead: boolean;
  application: {
    caseNumber: string;
    title: string;
    applicantReference: string;
    status: (typeof statuses)[number];
  };
  message?: (typeof events)[number];
  rejectionReason?: string | null;
  feedback: { message: string; category?: string } | null;
}

/**
 * Checks the dashboard payload before presenting case details.
 * @param value - An untrusted notification
 * @returns Whether the notification is complete
 */
function valid(value: unknown): value is CaseNotification {
  if (
    !value ||
    typeof value !== 'object' ||
    !('application' in value) ||
    !('feedback' in value)
  )
    return false;
  const { application, feedback } = value;
  return (
    'uuid' in value &&
    typeof value.uuid === 'string' &&
    'date' in value &&
    typeof value.date === 'string' &&
    Number.isFinite(Date.parse(value.date)) &&
    'isRead' in value &&
    typeof value.isRead === 'boolean' &&
    application !== null &&
    typeof application === 'object' &&
    'caseNumber' in application &&
    typeof application.caseNumber === 'string' &&
    'title' in application &&
    typeof application.title === 'string' &&
    'applicantReference' in application &&
    typeof application.applicantReference === 'string' &&
    'status' in application &&
    typeof application.status === 'string' &&
    (statuses as readonly string[]).includes(application.status) &&
    (feedback === null ||
      (typeof feedback === 'object' &&
        'message' in feedback &&
        typeof feedback.message === 'string'))
  );
}

/**
 * Fetches notifications for the current dashboard user.
 * @param municipalityId - The dashboard municipality
 * @param signal - Cancellation signal for navigation
 * @returns The validated notification list
 */
export async function loadNotifications(
  municipalityId: number | null,
  signal: AbortSignal,
): Promise<CaseNotification[]> {
  const response = await fetch(notificationUrl(municipalityId), {
    signal,
    cache: 'no-store',
  });
  if (!response.ok) throw new Error('Notification request failed');
  const items: unknown = await response.json();
  if (!Array.isArray(items) || !items.every(valid))
    throw new Error('Invalid notification response');
  if (municipalityId === null) {
    for (const item of items) {
      if (
        !item.message ||
        !events.includes(item.message) ||
        (item.rejectionReason !== null &&
          typeof item.rejectionReason !== 'string') ||
        (item.message === 'Feedback' || item.message === 'Message') !==
          Boolean(item.feedback) ||
        (item.feedback && typeof item.feedback.category !== 'string')
      )
        throw new Error('Invalid applicant notification');
    }
  }
  return items;
}

/**
 * Persists the read state for a single notification.
 * @param municipalityId - The dashboard municipality
 * @param uuid - The opened notification
 * @returns Nothing
 */
export async function markRead(
  municipalityId: number | null,
  uuid: string,
): Promise<void> {
  const response = await fetch(
    `${notificationUrl(municipalityId)}/${encodeURIComponent(uuid)}/read`,
    { method: 'PATCH' },
  );
  if (!response.ok) throw new Error('Notification update failed');
}

/**
 * Maps a historical event to its dashboard label.
 * @param item - Applicant or caseworker notification
 * @returns The event translation key
 */
export function eventLabel(item: CaseNotification) {
  const event = item.message;
  if (!event) return item.feedback ? 'message' : 'progress';
  return event === 'Feedback' || event === 'Message'
    ? event
    : (`decision${event}` as const);
}
