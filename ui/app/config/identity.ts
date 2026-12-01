import { getCurrentUserDetails } from '@dynatrace-sdk/app-environment';

/**
 * Who is using the app, as the platform says.
 *
 * The name and e-mail come from the signed-in session, not from anything the user can type, so
 * the e-mail domain is a fair signal of "Dynatrace employee" for a presentation gate. Outside the
 * platform runtime the SDK returns `dt.missing.*` placeholders; those are reported as unknown
 * rather than passed on as if they were a person.
 */

export interface Identity {
  id: string;
  name: string;
  email: string;
  /** False when the platform did not supply a real e-mail address. */
  known: boolean;
}

/** The corporate e-mail domain whose signed-in users are treated as SEs (the presentation gate). */
export const SE_EMAIL_DOMAIN = 'dynatrace.com';

export const DYNATRACE_DOMAIN = `@${SE_EMAIL_DOMAIN}`;

const PLACEHOLDER = /^dt\.missing\./;

type Details = { id?: unknown; name?: unknown; email?: unknown };

/**
 * Local development only (`dt-app dev` on localhost): the app runs outside the platform shell, so the SDK answers with
 * `dt.missing.*`. The dev server proxies the platform with the developer's own SSO session, and the platform's user
 * endpoint says who that is. `loadDevIdentity` reads it once before the app renders; in the shell it does nothing.
 */
let devDetails: Details | undefined;

/** How long the local-dev identity read may hold the first render. */
export const DEV_IDENTITY_TIMEOUT_MS = 4000;

const isLocalDev = () => typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);

export async function loadDevIdentity(): Promise<void> {
  if (!isLocalDev()) return;
  try {
    const current = getCurrentUserDetails();
    if (typeof current.email === 'string' && !PLACEHOLDER.test(current.email)) return;
  } catch {
    // no shell: fall through to the SSO session
  }
  // The app renders only after this read, so it never waits on it for long: the dev proxy has been seen to hold this
  // request open with no answer (a blank page for good). After the limit the identity stays unknown, as before.
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), DEV_IDENTITY_TIMEOUT_MS);
  try {
    const response = await fetch('/platform/metadata/v1/user', { credentials: 'include', signal: abort.signal });
    if (!response.ok) return;
    const user = (await response.json()) as { userId?: unknown; userName?: unknown; emailAddress?: unknown };
    devDetails = { id: user.userId, name: user.userName, email: user.emailAddress };
  } catch {
    // stays unknown, as before
  } finally {
    clearTimeout(timer);
  }
}

export function readIdentity(): Identity {
  let details: Details;
  try {
    details = getCurrentUserDetails();
  } catch {
    details = {};
  }
  if (devDetails && (typeof details.email !== 'string' || PLACEHOLDER.test(details.email))) details = devDetails;
  const email = typeof details.email === 'string' ? details.email.trim().toLowerCase() : '';
  const known = email !== '' && !PLACEHOLDER.test(email) && email.includes('@');
  const name = typeof details.name === 'string' && !PLACEHOLDER.test(details.name) ? details.name.trim() : '';
  const id = typeof details.id === 'string' && !PLACEHOLDER.test(details.id) ? details.id : '';
  return { id, name, email: known ? email : '', known };
}

/** True for an address in the Dynatrace corporate domain. */
export function isDynatraceEmail(email: string): boolean {
  return email.trim().toLowerCase().endsWith(DYNATRACE_DOMAIN);
}
