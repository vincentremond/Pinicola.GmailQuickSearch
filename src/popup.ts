import { buildGmailSearchHash } from './gmailNavigator';
import { buildBaseTriageQuery } from './queryBuilder';

const GMAIL_BASE_URL = 'https://mail.google.com/mail/u/0/';

export async function openTriageViewInGmail(
  tabsApi: typeof chrome.tabs = chrome.tabs,
  closePopup: () => void = () => window.close()
): Promise<void> {
  const hash = buildGmailSearchHash(buildBaseTriageQuery());

  const [activeTab] = await tabsApi.query({ active: true, currentWindow: true });
  if (activeTab?.id !== undefined && activeTab.url?.startsWith('https://mail.google.com/')) {
    const baseWithoutHash = activeTab.url.split('#')[0] ?? GMAIL_BASE_URL;
    await tabsApi.update(activeTab.id, { url: `${baseWithoutHash}${hash}` });
  } else {
    await tabsApi.create({ url: `${GMAIL_BASE_URL}${hash}` });
  }

  closePopup();
}

if (typeof document !== 'undefined') {
  const triageBtn = document.getElementById('triage-inbox-btn');
  triageBtn?.addEventListener('click', () => {
    void openTriageViewInGmail();
  });
}
