import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { installQuickSearchListeners } from '../src/contentScript';
import { openTriageViewInGmail } from '../src/popup';

function dispatchClickSequence(
  target: Element,
  init: MouseEventInit = {}
): { mousedown: MouseEvent; mouseup: MouseEvent; click: MouseEvent } {
  const baseInit: MouseEventInit = {
    bubbles: true,
    cancelable: true,
    button: 0,
    ...init,
  };
  const mousedown = new MouseEvent('mousedown', baseInit);
  const mouseup = new MouseEvent('mouseup', baseInit);
  const click = new MouseEvent('click', baseInit);

  target.dispatchEvent(mousedown);
  target.dispatchEvent(mouseup);
  target.dispatchEvent(click);

  return { mousedown, mouseup, click };
}

describe('contentScript & navigation integration', () => {
  let dispose: (() => void) | null = null;

  beforeEach(() => {
    window.location.hash = '#inbox';
    document.body.innerHTML = `
      <form role="search">
        <input name="q" value="" />
        <button type="submit" aria-label="Search mail">Search</button>
      </form>
      <table>
        <tbody>
          <tr class="zA" id="row-1">
            <td class="oZ-x3"><div role="checkbox" id="checkbox-1"></div></td>
            <td class="yX">
              <div class="yW">
                <span class="zF" id="sender-1" email="notifications@github.com">GitHub</span>
              </div>
            </td>
            <td class="xY">
              <div class="ar as">
                <div class="at" title="OSS/PRs">
                  <div class="au"><div class="av" id="label-1">OSS/PRs</div></div>
                </div>
              </div>
              <span class="bog" id="subject-1">Pull request #42</span>
            </td>
          </tr>
        </tbody>
      </table>
    `;
  });

  afterEach(() => {
    dispose?.();
    dispose = null;
  });

  it('triggers label triage search on Shift+Click and blocks native Gmail row handlers', () => {
    const triggered: unknown[] = [];
    dispose = installQuickSearchListeners(window, document, {
      onActionTriggered: (action) => triggered.push(action),
    });

    const row = document.getElementById('row-1')!;
    const nativeGmailRowListener = vi.fn();
    row.addEventListener('mousedown', nativeGmailRowListener);
    row.addEventListener('mouseup', nativeGmailRowListener);
    row.addEventListener('click', nativeGmailRowListener);

    const labelEl = document.getElementById('label-1')!;
    const events = dispatchClickSequence(labelEl, { shiftKey: true });

    expect(events.mousedown.defaultPrevented).toBe(true);
    expect(events.mouseup.defaultPrevented).toBe(true);
    expect(events.click.defaultPrevented).toBe(true);
    expect(nativeGmailRowListener).not.toHaveBeenCalled();

    const expectedQuery = 'label:OSS/PRs is:inbox -is:starred';
    expect(decodeURIComponent(window.location.hash.slice('#search/'.length))).toBe(
      expectedQuery
    );
    expect(document.querySelector<HTMLInputElement>('input[name="q"]')!.value).toBe(
      expectedQuery
    );
    expect(triggered).toEqual([
      {
        type: 'label',
        label: 'OSS/PRs',
        query: expectedQuery,
      },
    ]);
    expect(document.getElementById('pinicola-gmail-quick-search-toast')?.textContent).toContain(
      expectedQuery
    );
  });

  it('triggers sender domain triage search on Shift+Click and blocks native Gmail row handlers', () => {
    dispose = installQuickSearchListeners(window, document, { showToast: false });

    const row = document.getElementById('row-1')!;
    const nativeGmailRowListener = vi.fn();
    row.addEventListener('click', nativeGmailRowListener);

    const senderEl = document.getElementById('sender-1')!;
    dispatchClickSequence(senderEl, { shiftKey: true });

    expect(nativeGmailRowListener).not.toHaveBeenCalled();

    const expectedQuery = 'from:github.com is:inbox -is:starred';
    expect(decodeURIComponent(window.location.hash.slice('#search/'.length))).toBe(
      expectedQuery
    );
    expect(document.querySelector<HTMLInputElement>('input[name="q"]')!.value).toBe(
      expectedQuery
    );
  });

  it('does not intercept normal clicks, Ctrl+Shift+Clicks, or Shift+Clicks on checkboxes/subjects', () => {
    dispose = installQuickSearchListeners(window, document, { showToast: false });

    const row = document.getElementById('row-1')!;
    const nativeRowClick = vi.fn();
    row.addEventListener('click', nativeRowClick);

    const senderEl = document.getElementById('sender-1')!;
    const checkboxEl = document.getElementById('checkbox-1')!;
    const subjectEl = document.getElementById('subject-1')!;

    // 1. Plain click on sender -> opens email normally
    dispatchClickSequence(senderEl, { shiftKey: false });
    // 2. Ctrl+Shift+Click on sender -> ignored
    dispatchClickSequence(senderEl, { shiftKey: true, ctrlKey: true });
    // 3. Shift+Click on row checkbox (range select) -> allowed through
    dispatchClickSequence(checkboxEl, { shiftKey: true });
    // 4. Shift+Click on subject (open in popup window) -> allowed through
    dispatchClickSequence(subjectEl, { shiftKey: true });

    expect(nativeRowClick).toHaveBeenCalledTimes(4);
    expect(window.location.hash).toBe('#inbox');
  });

  it('re-submits search when Shift+Clicking while already on the exact same #search/ hash', () => {
    dispose = installQuickSearchListeners(window, document, { showToast: false });

    const searchBtn = document.querySelector<HTMLButtonElement>('button[type="submit"]')!;
    const searchBtnClick = vi.fn((e: Event) => e.preventDefault());
    searchBtn.addEventListener('click', searchBtnClick);

    const senderEl = document.getElementById('sender-1')!;
    // First Shift+Click navigates to the hash
    dispatchClickSequence(senderEl, { shiftKey: true });
    expect(searchBtnClick).not.toHaveBeenCalled();

    // Second Shift+Click on the same sender refreshes search via search button
    dispatchClickSequence(senderEl, { shiftKey: true });
    expect(searchBtnClick).toHaveBeenCalledTimes(1);
  });
});

describe('popup action', () => {
  it('updates the active Gmail tab preserving account path (/mail/u/1/)', async () => {
    const query = vi.fn().mockResolvedValue([
      { id: 42, url: 'https://mail.google.com/mail/u/1/#inbox' },
    ]);
    const update = vi.fn().mockResolvedValue({});
    const create = vi.fn().mockResolvedValue({});
    const closePopup = vi.fn();

    await openTriageViewInGmail(
      { query, update, create } as unknown as typeof chrome.tabs,
      closePopup
    );

    expect(update).toHaveBeenCalledWith(42, {
      url: 'https://mail.google.com/mail/u/1/#search/is%3Ainbox%20-is%3Astarred',
    });
    expect(create).not.toHaveBeenCalled();
    expect(closePopup).toHaveBeenCalledOnce();
  });

  it('opens a new Gmail tab when the active tab is not Gmail', async () => {
    const query = vi.fn().mockResolvedValue([{ id: 7, url: 'https://example.com/' }]);
    const update = vi.fn().mockResolvedValue({});
    const create = vi.fn().mockResolvedValue({});
    const closePopup = vi.fn();

    await openTriageViewInGmail(
      { query, update, create } as unknown as typeof chrome.tabs,
      closePopup
    );

    expect(create).toHaveBeenCalledWith({
      url: 'https://mail.google.com/mail/u/0/#search/is%3Ainbox%20-is%3Astarred',
    });
    expect(update).not.toHaveBeenCalled();
    expect(closePopup).toHaveBeenCalledOnce();
  });
});
