/**
 * Focuses the element with the given id.
 *
 * A MUI select puts its `id` on a hidden input, so for a select the visible
 * combobox next to it is focused instead.
 *
 * With `smoothScroll`, the page glides to the element instead of jumping,
 * unless the user prefers reduced motion.
 * @param id - The id of the element
 * @param options - Whether to scroll smoothly to the element
 * @returns True if the element exists and was focused
 */
export function focusById(
  id: string,
  options: { smoothScroll?: boolean } = {},
): boolean {
  const element = document.getElementById(id);
  if (!element) return false;

  const target =
    element.getAttribute('aria-hidden') === 'true'
      ? element.parentElement?.querySelector<HTMLElement>('[role="combobox"]')
      : element;
  const focusTarget = target ?? element;
  if (!options.smoothScroll) {
    focusTarget.focus();
    return true;
  }

  const reduceMotion = window.matchMedia(
    '(prefers-reduced-motion: reduce)',
  ).matches;
  focusTarget.focus({ preventScroll: true });
  focusTarget.scrollIntoView({
    behavior: reduceMotion ? 'auto' : 'smooth',
    block: 'start',
  });
  return true;
}
