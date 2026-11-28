import { detectQuickSearchAction, type QuickSearchAction } from './domDetector';
import { navigateToGmailSearch, showQuickSearchToast } from './gmailNavigator';

export interface QuickSearchListenerOptions {
  onActionTriggered?: (action: QuickSearchAction) => void;
  showToast?: boolean;
}

/**
 * Checks whether a MouseEvent is a pure Shift + primary-button click
 * (no Ctrl, Cmd/Meta, or Alt modifiers).
 */
export function isShiftPrimaryClick(event: MouseEvent): boolean {
  return (
    event.button === 0 &&
    event.shiftKey &&
    !event.ctrlKey &&
    !event.metaKey &&
    !event.altKey
  );
}

function suppressNativeGmailEvent(event: MouseEvent): void {
  event.preventDefault();
  event.stopPropagation();
  event.stopImmediatePropagation();
}

/**
 * Installs capture-phase mouse listeners on `rootWindow` so Shift+Click on Gmail
 * labels or senders triggers the triage search before Gmail's own row/popup handlers run.
 *
 * Returns a cleanup function that removes all installed listeners.
 */
export function installQuickSearchListeners(
  rootWindow: Window = window,
  doc: Document = document,
  options: QuickSearchListenerOptions = {}
): () => void {
  const { onActionTriggered, showToast = true } = options;

  const handleMouseDownOrUp = (event: MouseEvent): void => {
    if (!isShiftPrimaryClick(event)) {
      return;
    }

    const action = detectQuickSearchAction(event.target);
    if (!action) {
      return;
    }

    // Prevent browser Shift text-selection and Gmail's Closure mousedown/mouseup row handlers
    suppressNativeGmailEvent(event);
  };

  const handleClick = (event: MouseEvent): void => {
    if (!isShiftPrimaryClick(event)) {
      return;
    }

    const action = detectQuickSearchAction(event.target);
    if (!action) {
      return;
    }

    suppressNativeGmailEvent(event);
    navigateToGmailSearch(action.query, rootWindow, doc);

    if (showToast) {
      showQuickSearchToast(action.query, doc);
    }

    onActionTriggered?.(action);
  };

  rootWindow.addEventListener('mousedown', handleMouseDownOrUp, true);
  rootWindow.addEventListener('mouseup', handleMouseDownOrUp, true);
  rootWindow.addEventListener('click', handleClick, true);

  return () => {
    rootWindow.removeEventListener('mousedown', handleMouseDownOrUp, true);
    rootWindow.removeEventListener('mouseup', handleMouseDownOrUp, true);
    rootWindow.removeEventListener('click', handleClick, true);
  };
}

// Auto-install when loaded as a content script in a browser page (avoid duplicate install)
declare global {
  interface Window {
    __pinicolaGmailQuickSearchInstalled?: boolean;
  }
}

if (
  typeof window !== 'undefined' &&
  typeof document !== 'undefined' &&
  window.location.hostname === 'mail.google.com' &&
  !window.__pinicolaGmailQuickSearchInstalled
) {
  window.__pinicolaGmailQuickSearchInstalled = true;
  installQuickSearchListeners(window, document);
}
