import { useEffect, useState } from 'react';
import { focusById } from '../utils/focus-by-id.js';

/**
 * Focuses an element by id once it exists, e.g. a card's Edit button after
 * the card collapses, or the next card after one is deleted. The request
 * waits while `isBlocked`, such as while a dialog holds focus.
 *
 * The request is state, not a ref: setting it renders again, and the effect
 * after that render can find an element the render has just added.
 * @param isBlocked - Whether focusing must wait
 * @param options - Whether to scroll smoothly to the element
 * @returns A function that requests focus for an element id, or clears the
 * request with null
 */
export function usePendingFocus(
  isBlocked: boolean,
  options: { smoothScroll?: boolean } = {},
) {
  const [focusId, setFocusId] = useState<string | null>(null);

  // No dependency list: the element can appear in any later render, for
  // example after a save finishes.
  useEffect(() => {
    if (!focusId || isBlocked) return;
    if (focusById(focusId, options)) setFocusId(null);
  });

  return setFocusId;
}
