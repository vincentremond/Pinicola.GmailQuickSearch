import { describe, expect, it } from 'vitest';
import {
  TRIAGE_FILTERS,
  buildBaseTriageQuery,
  buildLabelTriageQuery,
  buildSenderTriageQuery,
  cleanLabelName,
  extractDomainFromEmail,
  formatLabelToken,
  normalizeDomain,
} from '../src/queryBuilder';

describe('queryBuilder', () => {
  it('exposes the expected base triage filters', () => {
    expect(TRIAGE_FILTERS).toBe('is:inbox -is:starred');
    expect(buildBaseTriageQuery()).toBe('is:inbox -is:starred');
  });

  describe('cleanLabelName', () => {
    it('removes zero-width characters and normalizes non-breaking spaces', () => {
      expect(cleanLabelName('  Work/\u200BUrgent\u00A0Items\uFEFF  ')).toBe(
        'Work/Urgent Items'
      );
    });
  });

  describe('formatLabelToken', () => {
    it('formats simple single-word and nested labels without quotes', () => {
      expect(formatLabelToken('newsletters')).toBe('label:newsletters');
      expect(formatLabelToken('Work/Projects')).toBe('label:Work/Projects');
      expect(formatLabelToken('tax-2026')).toBe('label:tax-2026');
    });

    it('quotes labels containing spaces, parentheses, quotes, or leading hyphens', () => {
      expect(formatLabelToken('Tax Documents')).toBe('label:"Tax Documents"');
      expect(formatLabelToken('Work/Client Alpha')).toBe('label:"Work/Client Alpha"');
      expect(formatLabelToken('-priority')).toBe('label:"-priority"');
      expect(formatLabelToken('Team (EU)')).toBe('label:"Team (EU)"');
      expect(formatLabelToken('Say "Hi"')).toBe('label:"Say \\"Hi\\""');
    });

    it('returns null for empty or whitespace-only labels', () => {
      expect(formatLabelToken('')).toBeNull();
      expect(formatLabelToken('   \u200B  ')).toBeNull();
    });
  });

  describe('normalizeDomain & extractDomainFromEmail', () => {
    it('normalizes valid domains to lowercase', () => {
      expect(normalizeDomain('GitHub.COM')).toBe('github.com');
      expect(normalizeDomain('  sub.mail.example.co.uk. ')).toBe('sub.mail.example.co.uk');
      expect(normalizeDomain('invalid domain')).toBeNull();
      expect(normalizeDomain('localhost')).toBeNull();
    });

    it('extracts domains from raw, bracketed, display-named, and mailto emails', () => {
      expect(extractDomainFromEmail('noreply@github.com')).toBe('github.com');
      expect(extractDomainFromEmail('GitHub <NoReply@Notifications.GitHub.COM>')).toBe(
        'notifications.github.com'
      );
      expect(extractDomainFromEmail('<billing@stripe.com>')).toBe('stripe.com');
      expect(extractDomainFromEmail('mailto:support@acme.org?subject=Hello')).toBe(
        'acme.org'
      );
    });

    it('returns null for invalid email strings', () => {
      expect(extractDomainFromEmail(null)).toBeNull();
      expect(extractDomainFromEmail('')).toBeNull();
      expect(extractDomainFromEmail('not-an-email')).toBeNull();
      expect(extractDomainFromEmail('user@localhost')).toBeNull();
      expect(extractDomainFromEmail('@example.com')).toBeNull();
    });
  });

  describe('buildLabelTriageQuery', () => {
    it('builds label:<label> is:inbox -is:starred', () => {
      expect(buildLabelTriageQuery('github')).toBe('label:github is:inbox -is:starred');
      expect(buildLabelTriageQuery('Work/Urgent')).toBe(
        'label:Work/Urgent is:inbox -is:starred'
      );
      expect(buildLabelTriageQuery('Action Required')).toBe(
        'label:"Action Required" is:inbox -is:starred'
      );
      expect(buildLabelTriageQuery('   ')).toBeNull();
    });
  });

  describe('buildSenderTriageQuery', () => {
    it('builds from:<domain> is:inbox -is:starred from an email or domain', () => {
      expect(buildSenderTriageQuery('alerts@github.com')).toBe(
        'from:github.com is:inbox -is:starred'
      );
      expect(buildSenderTriageQuery('Linear <notifications@linear.app>')).toBe(
        'from:linear.app is:inbox -is:starred'
      );
      expect(buildSenderTriageQuery('EXAMPLE.COM')).toBe(
        'from:example.com is:inbox -is:starred'
      );
      expect(buildSenderTriageQuery('')).toBeNull();
    });
  });
});
