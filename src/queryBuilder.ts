import { parse as parseTld } from 'tldts';

export const TRIAGE_FILTERS = 'is:inbox -is:starred';

const ZERO_WIDTH_CHARS_REGEX = /[\u200B-\u200D\uFEFF]/g;
const NBSP_REGEX = /\u00A0/g;
const EMAIL_EXTRACT_REGEX =
  /[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@([a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]*[a-zA-Z0-9])?)+)/;
const DOMAIN_VALIDATION_REGEX =
  /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/i;

/**
 * Cleans invisible Gmail formatting characters (zero-width spaces, NBSP) and trims whitespace.
 */
export function cleanLabelName(rawLabel: string): string {
  return rawLabel
    .replace(ZERO_WIDTH_CHARS_REGEX, '')
    .replace(NBSP_REGEX, ' ')
    .trim();
}

/**
 * Formats a Gmail label name into a `label:<label>` search token.
 * Wraps in quotes if the label contains spaces, quotes, parentheses, or a leading hyphen.
 */
export function formatLabelToken(rawLabel: string): string | null {
  const cleaned = cleanLabelName(rawLabel);
  if (!cleaned) {
    return null;
  }

  const needsQuotes = /[\s"()]/.test(cleaned) || cleaned.startsWith('-');
  if (needsQuotes) {
    const escaped = cleaned.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
    return `label:"${escaped}"`;
  }

  return `label:${cleaned}`;
}

/**
 * Validates and normalizes a domain or subdomain to its registrable root domain (eTLD+1),
 * e.g. `foo.Example.COM` -> `example.com`, `mail.acme.co.uk` -> `acme.co.uk`.
 */
export function normalizeDomain(rawDomain: string): string | null {
  const trimmed = rawDomain.trim().replace(/^\.+|\.+$/g, '').toLowerCase();
  if (!trimmed || !DOMAIN_VALIDATION_REGEX.test(trimmed)) {
    return null;
  }

  const parsed = parseTld(trimmed, { allowPrivateDomains: false });
  if (parsed.domain) {
    return parsed.domain;
  }

  // Reject bare public suffixes such as "com" or "co.uk"
  if (parsed.publicSuffix === trimmed || parsed.isIcann) {
    return null;
  }

  // Fallback for valid custom/non-ICANN TLDs: keep the last two labels
  const labels = trimmed.split('.');
  return labels.length >= 2 ? labels.slice(-2).join('.') : null;
}

/**
 * Extracts the registrable root sender domain from an email string such as:
 * - `bob@foo.example.com` -> `example.com`
 * - `Alice Smith <alice@sub.example.co.uk>` -> `example.co.uk`
 * - `<noreply@github.com>` -> `github.com`
 * - `mailto:support@mail.acme.org?subject=Hi` -> `acme.org`
 */
export function extractDomainFromEmail(rawInput: string | null | undefined): string | null {
  if (!rawInput) {
    return null;
  }

  let candidate = rawInput.trim();
  if (!candidate) {
    return null;
  }

  if (candidate.toLowerCase().startsWith('mailto:')) {
    candidate = candidate.slice('mailto:'.length).split('?')[0] ?? '';
  }

  // Prefer address inside angle brackets if present: "Display Name <user@domain.com>"
  const angleMatch = candidate.match(/<([^<>]+@[^<>]+)>/);
  const target = angleMatch ? angleMatch[1] : candidate;

  const emailMatch = target.match(EMAIL_EXTRACT_REGEX);
  if (!emailMatch || !emailMatch[1]) {
    return null;
  }

  return normalizeDomain(emailMatch[1]);
}

/**
 * Builds the triage search query for a label:
 * `label:<label> is:inbox -is:starred`
 */
export function buildLabelTriageQuery(rawLabel: string): string | null {
  const token = formatLabelToken(rawLabel);
  if (!token) {
    return null;
  }
  return `${token} ${TRIAGE_FILTERS}`;
}

/**
 * Builds the triage search query for a sender email or domain:
 * `from:<domain> is:inbox -is:starred`
 */
export function buildSenderTriageQuery(emailOrDomain: string): string | null {
  const domain = extractDomainFromEmail(emailOrDomain) ?? normalizeDomain(emailOrDomain);
  if (!domain) {
    return null;
  }
  return `from:${domain} ${TRIAGE_FILTERS}`;
}

/**
 * Builds the base inbox triage search query:
 * `is:inbox -is:starred`
 */
export function buildBaseTriageQuery(): string {
  return TRIAGE_FILTERS;
}
