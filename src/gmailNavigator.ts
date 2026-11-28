const TOAST_ELEMENT_ID = 'pinicola-gmail-quick-search-toast';
let toastTimeoutId: ReturnType<typeof setTimeout> | null = null;

/**
 * Encodes a Gmail search query into a `#search/...` URL hash.
 */
export function buildGmailSearchHash(query: string): string {
  return `#search/${encodeURIComponent(query)}`;
}

/**
 * Updates the visible Gmail search input (`input[name="q"]`), if present,
 * and navigates Gmail's SPA router to `#search/<encodedQuery>`.
 */
export function navigateToGmailSearch(
  query: string,
  win: Window = window,
  doc: Document = document
): void {
  const searchInput = doc.querySelector<HTMLInputElement>('input[name="q"]');
  if (searchInput) {
    searchInput.value = query;
    searchInput.dispatchEvent(new Event('input', { bubbles: true }));
  }

  const targetHash = buildGmailSearchHash(query);
  if (win.location.hash === targetHash) {
    // Force Gmail to re-evaluate the current search if already on the exact hash
    const searchBtn = doc.querySelector<HTMLElement>(
      'button[aria-label*="Search"], button[type="submit"]'
    );
    if (searchBtn) {
      searchBtn.click();
    } else {
      win.dispatchEvent(new HashChangeEvent('hashchange'));
    }
  } else {
    win.location.hash = targetHash;
  }
}

/**
 * Displays a brief, unobtrusive Gmail-styled snackbar confirming the triggered triage search.
 */
export function showQuickSearchToast(
  query: string,
  doc: Document = document,
  durationMs = 2200
): void {
  if (!doc.body) {
    return;
  }

  let toast = doc.getElementById(TOAST_ELEMENT_ID);
  if (!toast) {
    toast = doc.createElement('div');
    toast.id = TOAST_ELEMENT_ID;
    Object.assign(toast.style, {
      position: 'fixed',
      bottom: '20px',
      left: '24px',
      zIndex: '999999',
      backgroundColor: '#202124',
      color: '#ffffff',
      padding: '10px 16px',
      borderRadius: '6px',
      boxShadow: '0 4px 12px rgba(0, 0, 0, 0.3)',
      fontFamily: '"Google Sans", Roboto, Arial, sans-serif',
      fontSize: '13px',
      lineHeight: '1.4',
      pointerEvents: 'none',
      opacity: '0',
      transform: 'translateY(6px)',
      transition: 'opacity 140ms ease, transform 140ms ease',
    });
    doc.body.appendChild(toast);
  }

  toast.textContent = `Quick Search: ${query}`;
  toast.style.opacity = '1';
  toast.style.transform = 'translateY(0)';

  if (toastTimeoutId !== null) {
    clearTimeout(toastTimeoutId);
  }

  toastTimeoutId = setTimeout(() => {
    if (toast) {
      toast.style.opacity = '0';
      toast.style.transform = 'translateY(6px)';
    }
    toastTimeoutId = null;
  }, durationMs);
}
