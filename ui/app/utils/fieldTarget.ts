import { useEffect } from 'react';

/**
 * Next release (the owner: "ao clicar e navegar, levar para os campos exatos a serem preenchidos"). A link that sends
 * someone to fill something in carries `field=<id>` — the id of the field's label (or of the block that holds it). The
 * page it opens scrolls that field into view and puts the cursor in it, so "Fill in · Start and end dates" lands on the
 * start date, not on the top of Settings.
 *
 * The control is the one the label names (`aria-labelledby`), else the first focusable control inside the block. The
 * page may still be rendering its tab when it mounts, so the field is looked for on each frame for a short while.
 */

export const FIELD_PARAM = 'field';

/** The address of a page with the field to fill in: `fieldPath('/settings?tab=plan', 'plan-start-label')`. */
export function fieldPath(path: string, field: string): string {
  return `${path}${path.includes('?') ? '&' : '?'}${FIELD_PARAM}=${encodeURIComponent(field)}`;
}

const FOCUSABLE = 'input:not([type="hidden"]):not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** On screen: not inside a closed tab or a hidden block. The browser says so itself; without it (tests), the markup does. */
const visible = (el: Element) => {
  const target = el as Element & { checkVisibility?: () => boolean };
  if (typeof target.checkVisibility === 'function') return target.checkVisibility();
  return el.closest('[hidden], [aria-hidden="true"]') === null;
};

/** The control a field id points at: the one its label names, else the first one inside the block. */
export function controlFor(id: string): HTMLElement | null {
  const anchor = document.getElementById(id);
  if (anchor === null || !visible(anchor)) return null;
  const named = [...document.querySelectorAll<HTMLElement>(`[aria-labelledby~="${CSS.escape(id)}"]`)].find(visible);
  const control = named === undefined ? null : named.matches(FOCUSABLE) ? named : named.querySelector<HTMLElement>(FOCUSABLE);
  return control ?? anchor.querySelector<HTMLElement>(FOCUSABLE) ?? anchor.parentElement?.querySelector<HTMLElement>(FOCUSABLE) ?? null;
}

/** Brings the field into view and focuses its control. False when it is not on the page (yet). */
export function goToField(id: string): boolean {
  const anchor = document.getElementById(id);
  if (anchor === null || !visible(anchor)) return false;
  const reduced = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  anchor.scrollIntoView({ block: 'center', behavior: reduced ? 'auto' : 'smooth' });
  controlFor(id)?.focus({ preventScroll: true });
  return true;
}

/** On a page that a "fill in" link opens: go to the field the address names, once, when it has rendered. */
export function useFieldTarget(): void {
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get(FIELD_PARAM);
    if (id === null || id === '') return;
    let frame = 0;
    let tries = 0;
    const attempt = () => {
      if (goToField(id) || ++tries > 90) return;
      frame = window.requestAnimationFrame(attempt);
    };
    frame = window.requestAnimationFrame(attempt);
    return () => window.cancelAnimationFrame(frame);
  }, []);
}
