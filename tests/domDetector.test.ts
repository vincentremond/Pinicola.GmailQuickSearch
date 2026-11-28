import { beforeEach, describe, expect, it } from 'vitest';
import {
  detectLabelFromTarget,
  detectQuickSearchAction,
  detectSenderDomainFromTarget,
  parseLabelFromHref,
} from '../src/domDetector';

describe('domDetector', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });

  describe('parseLabelFromHref', () => {
    it('decodes simple, spaced, and nested Gmail #label/ URLs', () => {
      expect(
        parseLabelFromHref('https://mail.google.com/mail/u/0/#label/newsletters')
      ).toBe('newsletters');
      expect(
        parseLabelFromHref('https://mail.google.com/mail/u/0/#label/Work%2FClient+Alpha')
      ).toBe('Work/Client Alpha');
      expect(parseLabelFromHref('#inbox')).toBeNull();
      expect(parseLabelFromHref(null)).toBeNull();
    });
  });

  describe('detectLabelFromTarget', () => {
    it('detects labels in the left navigation sidebar (direct link and .TO row wrapper)', () => {
      document.body.innerHTML = `
        <div role="navigation">
          <div class="TO">
            <div class="TH" role="button" aria-label="Expand"></div>
            <div class="aio">
              <span class="nU">
                <a href="https://mail.google.com/mail/u/0/#label/Projects%2FQ4+Launch">Q4 Launch</a>
              </span>
            </div>
          </div>
        </div>
      `;

      const anchor = document.querySelector('a')!;
      const row = document.querySelector('.TO')!;
      const expandArrow = document.querySelector('.TH')!;

      expect(detectLabelFromTarget(anchor)).toBe('Projects/Q4 Launch');
      expect(detectLabelFromTarget(row)).toBe('Projects/Q4 Launch');
      // Expand/collapse caret should not trigger search
      expect(detectLabelFromTarget(expandArrow)).toBeNull();
    });

    it('detects label badges on inbox thread rows (.ar.as / .av) including Text nodes', () => {
      document.body.innerHTML = `
        <table>
          <tbody>
            <tr class="zA">
              <td class="yX">
                <div class="yW"><span class="zF" email="bot@github.com">GitHub</span></div>
              </td>
              <td class="xY">
                <div class="ar as">
                  <div class="at" title="Dev/GitHub">
                    <div class="au"><div class="av">Dev/\u200BGitHub</div></div>
                  </div>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      `;

      const av = document.querySelector('.av')!;
      const textNode = av.firstChild!;
      expect(detectLabelFromTarget(av)).toBe('Dev/GitHub');
      expect(detectLabelFromTarget(textNode)).toBe('Dev/GitHub');
      expect(detectQuickSearchAction(av)).toEqual({
        type: 'label',
        label: 'Dev/GitHub',
        query: 'label:Dev/GitHub is:inbox -is:starred',
      });
    });

    it('detects open-thread header label chips (.hN) while ignoring the remove button (.hO)', () => {
      document.body.innerHTML = `
        <div class="ha">
          <h2 class="hP">Invoice #1042</h2>
          <div class="at" title="Finance/Invoices">
            <span class="hN" name="finance">Finance/Invoices</span>
            <span class="hO" role="button" aria-label="Remove label Finance/Invoices">x</span>
          </div>
        </div>
      `;

      const chip = document.querySelector('.hN')!;
      const removeBtn = document.querySelector('.hO')!;

      expect(detectLabelFromTarget(chip)).toBe('Finance/Invoices');
      expect(detectLabelFromTarget(removeBtn)).toBeNull();
    });
  });

  describe('detectSenderDomainFromTarget', () => {
    it('detects unread (.zF), read (.yP), and cell-wrapped senders in inbox thread rows', () => {
      document.body.innerHTML = `
        <table>
          <tbody>
            <tr class="zA zE">
              <td class="yX xY">
                <div class="yW">
                  <span class="bA4"><span class="zF" email="alerts@datadoghq.com" name="Datadog">Datadog</span></span>
                </div>
              </td>
            </tr>
            <tr class="zA yO">
              <td class="yX xY" id="read-cell">
                <div class="yW">
                  <span class="yP" email="newsletter@substack.com" name="Substack">Substack</span>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      `;

      const unreadSpan = document.querySelector('.zF')!;
      const readCell = document.getElementById('read-cell')!;

      expect(detectSenderDomainFromTarget(unreadSpan)).toBe('datadoghq.com');
      expect(detectSenderDomainFromTarget(readCell)).toBe('substack.com');
      expect(detectQuickSearchAction(unreadSpan)).toEqual({
        type: 'sender',
        domain: 'datadoghq.com',
        query: 'from:datadoghq.com is:inbox -is:starred',
      });
    });

    it('detects the specific clicked participant in multi-sender threads', () => {
      document.body.innerHTML = `
        <div class="yW">
          <span class="yP" email="alice@mail.company-a.com">Alice</span>,
          <span class="zF" email="bob@foo.example.com">Bob</span>
        </div>
      `;

      const [alice, bob] = Array.from(document.querySelectorAll('[email]'));
      expect(detectSenderDomainFromTarget(alice!)).toBe('company-a.com');
      expect(detectSenderDomainFromTarget(bob!)).toBe('example.com');
    });

    it('detects senders in expanded message headers (.gD, .go, [data-hovercard-id])', () => {
      document.body.innerHTML = `
        <div class="gs">
          <div class="aju">
            <img data-hovercard-id="founder@acme.dev" alt="Founder" />
          </div>
          <span class="iw">
            <span class="gD" email="founder@acme.dev">Acme Founder</span>
            <span class="go">&lt;founder@acme.dev&gt;</span>
          </span>
          <span class="hb">
            to <span class="g2" email="me@gmail.com">me</span>
          </span>
        </div>
      `;

      const avatar = document.querySelector('img')!;
      const senderName = document.querySelector('.gD')!;
      const senderAddress = document.querySelector('.go')!;
      const recipient = document.querySelector('.g2')!;

      expect(detectSenderDomainFromTarget(avatar)).toBe('acme.dev');
      expect(detectSenderDomainFromTarget(senderName)).toBe('acme.dev');
      expect(detectSenderDomainFromTarget(senderAddress)).toBe('acme.dev');
      // Clicking a To/Cc recipient (.g2) should not trigger sender search
      expect(detectSenderDomainFromTarget(recipient)).toBeNull();
    });

    it('ignores clicks inside the top Gmail banner or editable inputs', () => {
      document.body.innerHTML = `
        <header role="banner">
          <div data-hovercard-id="my.account@gmail.com">Profile</div>
          <input name="q" value="from:someone@test.com" />
        </header>
        <div role="textbox" contenteditable="true">
          <span email="inline@draft.com">Draft mention</span>
        </div>
      `;

      const profile = document.querySelector('[data-hovercard-id]')!;
      const searchInput = document.querySelector('input[name="q"]')!;
      const draftSpan = document.querySelector('[email]')!;

      expect(detectQuickSearchAction(profile)).toBeNull();
      expect(detectQuickSearchAction(searchInput)).toBeNull();
      expect(detectQuickSearchAction(draftSpan)).toBeNull();
    });
  });
});
