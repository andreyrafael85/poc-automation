import { getAppLink, getIntentLink, type IntentPayload } from '@dynatrace-sdk/navigation';

/**
 * Next release (the owner: "ao abrir outro app, sempre abrir em nova aba"). Every page of another app — Hub, Workflows,
 * Anomaly Detection — opens in a new tab, so the PoC stays where it was. The SDK's own `openApp` and `sendIntent` take over
 * the current tab, so the app asks the platform for the link instead (`getAppLink`, `getIntentLink`) and opens that.
 */
export function openInNewTab(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}

/** Another app, on one of its pages, in a new tab. */
export function openAppInNewTab(appId: string, page?: string): void {
  openInNewTab(getAppLink(appId, page));
}

/** An intent (an app filled in, ready to save) in a new tab; with an app and intent id, straight into that app. */
export function openIntentInNewTab(payload: IntentPayload, target?: { appId: string; intentId: string }): void {
  openInNewTab(target === undefined ? getIntentLink(payload) : getIntentLink(payload, target.appId, target.intentId));
}
