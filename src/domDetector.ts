import {
  buildLabelTriageQuery,
  buildSenderTriageQuery,
  cleanLabelName,
  extractDomainFromEmail,
} from './queryBuilder';

export type QuickSearchAction =
  | {
      type: 'label';
      label: string;
      query: string;
    }
  | {
      type: 'sender';
      domain: string;
      query: string;
    };

const EDITABLE_SELECTOR =
  'input, textarea, select, [contenteditable="true"], [role="textbox"]';

const LABEL_IGNORE_SELECTOR =
  '.hO, .TH, [aria-label^="Remove label"], [data-tooltip^="Remove label"]';

const SENDER_EXCLUDED_CONTAINER_SELECTOR =
  'header, [role="banner"], [role="navigation"], .g2';

function toElement(target: EventTarget | null): Element | null {
  if (!target) {
    return null;
  }
  if (target instanceof Element) {
    return target;
  }
  if (target instanceof Node) {
    return target.parentElement;
  }
  return null;
}

/**
 * Extracts a decoded Gmail label path from an `href` containing `#label/...`.
 * Example: `https://mail.google.com/mail/u/0/#label/Work%2FClient+A` -> `Work/Client A`
 */
export function parseLabelFromHref(href: string | null | undefined): string | null {
  if (!href) {
    return null;
  }

  const marker = '#label/';
  const index = href.indexOf(marker);
  if (index === -1) {
    return null;
  }

  const rawFragment = href.slice(index + marker.length).split('?')[0] ?? '';
  if (!rawFragment) {
    return null;
  }

  const plusNormalized = rawFragment.replace(/\+/g, ' ');
  try {
    const decoded = decodeURIComponent(plusNormalized);
    const cleaned = cleanLabelName(decoded);
    return cleaned || null;
  } catch {
    const cleaned = cleanLabelName(plusNormalized);
    return cleaned || null;
  }
}

/**
 * Detects a Gmail label name from a clicked DOM target across:
 * 1. Left navigation sidebar links (`a[href*="#label/"]` or `.TO` / `.aim` row wrappers)
 * 2. Explicit `[data-label-name]` elements
 * 3. Conversation header label chips (`.hN`)
 * 4. Inbox / thread list row label badges (`.ar.as`, `.av`, `.avd`)
 */
export function detectLabelFromTarget(target: EventTarget | null): string | null {
  const element = toElement(target);
  if (!element) {
    return null;
  }

  if (element.closest(EDITABLE_SELECTOR) || element.closest(LABEL_IGNORE_SELECTOR)) {
    return null;
  }

  // 1. Direct or row-wrapped `#label/` anchor in Gmail's sidebar
  const directLabelAnchor = element.closest('a[href*="#label/"]');
  if (directLabelAnchor) {
    const parsed = parseLabelFromHref(directLabelAnchor.getAttribute('href'));
    if (parsed) {
      return parsed;
    }
  }

  const sidebarRow = element.closest('.TO, .aim');
  if (sidebarRow) {
    const rowAnchor = sidebarRow.querySelector('a[href*="#label/"]');
    const parsed = parseLabelFromHref(rowAnchor?.getAttribute('href'));
    if (parsed) {
      return parsed;
    }
  }

  // 2. Explicit `data-label-name` attribute
  const dataLabelEl = element.closest('[data-label-name]');
  if (dataLabelEl) {
    const labelAttr = cleanLabelName(dataLabelEl.getAttribute('data-label-name') ?? '');
    if (labelAttr) {
      return labelAttr;
    }
  }

  // 3. Open conversation header label chip (`.hN`)
  const threadChip = element.closest('.hN');
  if (threadChip) {
    const fullTitle = threadChip.closest('.at[title]')?.getAttribute('title');
    const raw = fullTitle || threadChip.textContent || '';
    const cleaned = cleanLabelName(raw);
    if (cleaned) {
      return cleaned;
    }
  }

  // 4. Thread list row label badge (`.ar.as`, `.av`, `.avd`)
  const rowBadge = element.closest('.ar.as, .av, .avd');
  if (rowBadge) {
    const badgeRoot = rowBadge.closest('.ar.as') ?? rowBadge;
    const titleCarrier =
      badgeRoot.querySelector('.at[title]') ?? rowBadge.closest('.at[title]');
    const titleValue = titleCarrier?.getAttribute('title');
    if (titleValue) {
      const cleanedTitle = cleanLabelName(titleValue);
      if (cleanedTitle) {
        return cleanedTitle;
      }
    }

    const innerTextCarrier = badgeRoot.querySelector('.av') ?? rowBadge;
    const cleanedText = cleanLabelName(innerTextCarrier.textContent ?? '');
    if (cleanedText) {
      return cleanedText;
    }
  }

  return null;
}

/**
 * Detects a sender domain from a clicked DOM target across:
 * 1. Sender elements carrying `[email]` (`span.zF`, `span.yP`, `span.gD`)
 * 2. Sender elements/avatars carrying `[data-hovercard-id]`
 * 3. Expanded message header address spans (`.go`, e.g. `<noreply@github.com>`)
 * 4. Thread list sender column containers (`td.yX`, `.yW`, `.bA4`, `.iw`)
 */
export function detectSenderDomainFromTarget(target: EventTarget | null): string | null {
  const element = toElement(target);
  if (!element) {
    return null;
  }

  if (
    element.closest(EDITABLE_SELECTOR) ||
    element.closest(SENDER_EXCLUDED_CONTAINER_SELECTOR)
  ) {
    return null;
  }

  // 1. Closest element with an explicit `email` attribute
  const emailCarrier = element.closest('[email]');
  if (emailCarrier && !emailCarrier.closest(SENDER_EXCLUDED_CONTAINER_SELECTOR)) {
    const domain = extractDomainFromEmail(emailCarrier.getAttribute('email'));
    if (domain) {
      return domain;
    }
  }

  // 2. Closest element with a Gmail `data-hovercard-id` email attribute
  const hovercardCarrier = element.closest('[data-hovercard-id]');
  if (hovercardCarrier && !hovercardCarrier.closest(SENDER_EXCLUDED_CONTAINER_SELECTOR)) {
    const domain = extractDomainFromEmail(hovercardCarrier.getAttribute('data-hovercard-id'));
    if (domain) {
      return domain;
    }
  }

  // 3. Expanded message header `<email@domain>` span (`.go`)
  const headerEmailSpan = element.closest('.go');
  if (headerEmailSpan) {
    const directDomain = extractDomainFromEmail(headerEmailSpan.textContent);
    if (directDomain) {
      return directDomain;
    }
    const siblingSender = headerEmailSpan.parentElement?.querySelector(
      '.gD[email], [email], [data-hovercard-id]'
    );
    const fallbackAttr =
      siblingSender?.getAttribute('email') ??
      siblingSender?.getAttribute('data-hovercard-id');
    const siblingDomain = extractDomainFromEmail(fallbackAttr);
    if (siblingDomain) {
      return siblingDomain;
    }
  }

  // 4. Clicks on padding within the thread-list sender cell (`td.yX`, `.yW`, `.bA4`, `.iw`)
  const senderCell = element.closest('td.yX, .yW, .bA4, .iw');
  if (senderCell) {
    const nestedEmailEl = senderCell.querySelector('[email], [data-hovercard-id*="@"]');
    if (nestedEmailEl && !nestedEmailEl.closest('.g2')) {
      const attr =
        nestedEmailEl.getAttribute('email') ??
        nestedEmailEl.getAttribute('data-hovercard-id');
      const domain = extractDomainFromEmail(attr);
      if (domain) {
        return domain;
      }
    }
  }

  return null;
}

/**
 * Inspects an event target and returns the matching quick-search triage action, if any.
 * Label detection runs before sender detection so label badges inside rows always win.
 */
export function detectQuickSearchAction(
  target: EventTarget | null
): QuickSearchAction | null {
  const label = detectLabelFromTarget(target);
  if (label) {
    const query = buildLabelTriageQuery(label);
    if (query) {
      return { type: 'label', label, query };
    }
  }

  const domain = detectSenderDomainFromTarget(target);
  if (domain) {
    const query = buildSenderTriageQuery(domain);
    if (query) {
      return { type: 'sender', domain, query };
    }
  }

  return null;
}
