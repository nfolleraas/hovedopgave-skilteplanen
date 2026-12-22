import { routePaths } from './route-paths.js';

let currentPath: string | undefined;
let noticeId = 0;
let nextNoticeId = 0;
const listeners = new Set<() => void>();

/**
 * Remembers the URL of the page that successfully rendered.
 * @param path - The current application path, including query and hash.
 * @returns Nothing.
 */
export function rememberCurrentPage(path: string): void {
  currentPath = path;
}

/**
 * Announces blocked navigation and selects the previous page to return to.
 * @param requestUrl - The URL whose actor check failed.
 * @returns The previous application URL, or home when no safe return exists.
 */
export function blockNavigation(requestUrl: string): string {
  const deniedUrl = new URL(requestUrl);
  const previousUrl = currentPath
    ? new URL(currentPath, deniedUrl.origin)
    : undefined;
  const returnPath =
    previousUrl && previousUrl.pathname !== deniedUrl.pathname
      ? currentPath
      : routePaths.home;

  noticeId = ++nextNoticeId;
  for (const listener of listeners) listener();
  return returnPath ?? routePaths.home;
}

/**
 * Subscribes a toast to changes in the blocked-navigation notice.
 * @param listener - The callback notified when the notice changes.
 * @returns A function that removes the subscription.
 */
export function subscribeToNavigationNotice(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Reads the current blocked-navigation notice without consuming it.
 * @returns The notice identifier, or zero when no notice is pending.
 */
export function getNavigationNotice(): number {
  return noticeId;
}

/**
 * Dismisses the currently displayed blocked-navigation notice.
 * @returns Nothing.
 */
export function dismissNavigationNotice(): void {
  noticeId = 0;
  for (const listener of listeners) listener();
}
