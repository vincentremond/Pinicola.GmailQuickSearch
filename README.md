# Gmail Quick Search Triage

A lightweight Manifest V3 Google Chrome extension for Gmail inbox triage using the filters `is:inbox -is:starred`.

## Features

- **Shift + Click on any Label** (sidebar label, inbox thread row badge, or open conversation label chip):
  - Triggers search: `label:<label> is:inbox -is:starred`
  - Automatically quotes labels containing spaces (e.g. `label:"Tax Documents" is:inbox -is:starred`) and preserves nested label paths (`label:Work/Projects is:inbox -is:starred`).
- **Shift + Click on any Sender** (inbox thread row sender or open conversation sender name/email/avatar):
  - Triggers search on the registrable root domain: `from:<domain> is:inbox -is:starred` (e.g. `bob@foo.example.com` → `from:example.com is:inbox -is:starred`).
- **Toolbar Popup Shortcut**:
  - One-click **Open Triage View (`is:inbox -is:starred`)** button to jump straight to unstarred inbox items.

## Development & Testing

```bash
# Install dependencies
npm install

# Run unit tests
npm test

# Run typecheck + unit tests + production build
npm run check

# Build unpacked extension into dist/
npm run build
```

## Installing in Google Chrome

1. Run `npm run build` to generate the `dist/` folder.
2. Open Chrome and navigate to `chrome://extensions`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `dist` directory of this repository.
5. Open [Gmail](https://mail.google.com/) and `Shift + Click` any label or sender!
