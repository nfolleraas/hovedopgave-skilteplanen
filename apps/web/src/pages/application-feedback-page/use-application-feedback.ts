import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { sendFeedback } from '../../api/feedback.api.js';
import type {
  ApplicationFeedback,
  Feedback,
  FeedbackCategory,
  FeedbackTarget,
  ReviewApplication,
} from '../../types/application-feedback.types.js';

/** An unfinished comment. */
export interface FeedbackDraft {
  category: FeedbackCategory | '';
  message: string;
}

export interface FeedbackEditor {
  application: ReviewApplication;
  /** The sent comments, followed by the ones that are not sent yet. */
  items: Feedback[];
  /**
   * Feedback is only allowed while the application is being reviewed, and not
   * while sending, because a comment added then would not be sent.
   */
  canGiveFeedback: boolean;
  hasUnsent: boolean;
  isSending: boolean;
  /** True when a form holds text that has not been added as a comment. */
  hasUnfinished: boolean;
  drafts: Partial<Record<string, FeedbackDraft>>;
  changeDraft: (key: string, draft: FeedbackDraft) => void;
  discardDraft: (key: string) => void;
  post: (key: string, target: FeedbackTarget, message: string) => void;
  /** True for a comment that is not sent yet, and so can still be changed. */
  isUnsent: (id: string) => boolean;
  edit: (key: string, id: string, message: string) => void;
  remove: (id: string) => void;
  send: () => Promise<void>;
}

/**
 * Holds the comments on an application and the unfinished ones, so written
 * text survives a change of step. New comments are kept here until they are
 * all sent together.
 * @param loaded - The application and the feedback already sent
 * @returns The comments, the drafts, and the functions that change them
 */
export function useApplicationFeedback(
  loaded: ApplicationFeedback,
): FeedbackEditor {
  const { t } = useTranslation();
  const [{ application, feedback }, setSaved] = useState(loaded);
  const [unsent, setUnsent] = useState<Feedback[]>([]);
  const [isSending, setIsSending] = useState(false);
  const [drafts, setDrafts] = useState<FeedbackEditor['drafts']>({});

  /**
   * Opens a draft or updates its values.
   * @param key - The form the draft belongs to
   * @param draft - The current form values
   * @returns Nothing
   */
  function changeDraft(key: string, draft: FeedbackDraft): void {
    setDrafts((current) => ({ ...current, [key]: draft }));
  }

  /**
   * Closes a form and removes its draft.
   * @param key - The form the draft belongs to
   * @returns Nothing
   */
  function discardDraft(key: string): void {
    setDrafts((current) => ({ ...current, [key]: undefined }));
  }

  /**
   * Adds a comment to the ones waiting to be sent and closes the form.
   * @param key - The form the comment was written in
   * @param target - The commented category and item
   * @param message - The validated message
   * @returns Nothing
   */
  function post(key: string, target: FeedbackTarget, message: string): void {
    setUnsent((current) => [
      ...current,
      {
        ...target,
        id: crypto.randomUUID(),
        authorName: t('applicationFeedback.notSent'),
        message,
        createdAt: new Date().toISOString(),
        replies: [],
      },
    ]);
    discardDraft(key);
  }

  /**
   * Checks whether a comment is waiting to be sent.
   * @param id - The comment's ID
   * @returns True if the comment is not sent yet
   */
  function isUnsent(id: string): boolean {
    return unsent.some((comment) => comment.id === id);
  }

  /**
   * Replaces the message of a comment that is not sent yet and closes the
   * form it was edited in.
   * @param key - The form the comment was edited in
   * @param id - The comment's ID
   * @param message - The validated message
   * @returns Nothing
   */
  function edit(key: string, id: string, message: string): void {
    setUnsent((current) =>
      current.map((comment) =>
        comment.id === id ? { ...comment, message } : comment,
      ),
    );
    discardDraft(key);
  }

  /**
   * Removes a comment that is not sent yet.
   * @param id - The comment's ID
   * @returns Nothing
   */
  function remove(id: string): void {
    setUnsent((current) => current.filter((comment) => comment.id !== id));
  }

  /**
   * Sends all waiting comments. They are kept if the request fails, so the
   * caseworker can try again.
   * @returns A promise that resolves when the feedback is saved
   */
  async function send(): Promise<void> {
    setIsSending(true);
    try {
      const saved = await sendFeedback(
        application.caseNumber,
        unsent.map(({ category, itemId, message }) => ({
          category,
          itemId,
          message,
        })),
      );
      setSaved(saved);
      setUnsent([]);
      setDrafts({});
    } finally {
      setIsSending(false);
    }
  }

  return {
    application,
    items: [...feedback, ...unsent],
    canGiveFeedback: application.status === 'InProgress' && !isSending,
    hasUnsent: unsent.length > 0,
    isSending,
    hasUnfinished: Object.values(drafts).some((draft) => draft?.message.trim()),
    drafts,
    changeDraft,
    discardDraft,
    post,
    isUnsent,
    edit,
    remove,
    send,
  };
}
