# AI Desktop Agent — Desktop Mode & Tests

This project supports two execution modes:

- Browser Automation (Puppeteer)
- Desktop Automation (robotjs + Node APIs)

Quick start (Windows)

1. Install dependencies:

```powershell
npm install
```

2. (Optional) If you prefer Puppeteer browser automation, install Puppeteer's Chromium:

```powershell
npx puppeteer browsers install chrome
```

3. If you need desktop automation (robotjs), you may need Windows build tools. If `npm install` fails for `robotjs`, install the Visual Studio Build Tools (C++):

- Download from https://visualstudio.microsoft.com/downloads/ (Build Tools for Visual Studio)
- After installing, re-run `npm install`.

4. Start the app (desktop mode can be toggled in the UI):

```powershell
npm run dev
```

Quick example: start backend in Desktop Mode from PowerShell (skip toggling in UI):

```powershell
$env:DESKTOP_MODE='true'
npm run dev:server
```

The backend listens on http://localhost:3001. In the app header you can enable "Desktop Mode" and "Require Confirm". When "Require Confirm" is enabled, interactive steps (typing, key presses, clicks, opening apps) will pause and require user confirmation in the UI; a 5-second grace period will auto-approve if the user does not respond.

Developer scripts

- `npm run setup:robotjs` — prints guidance for robotjs installation and shows the Puppeteer install command.
- `npm test` — run unit tests (uses Vitest).

Security note

Desktop automation sends keystrokes and mouse events to the active window. Use carefully and ensure the environment is safe when enabling Desktop Mode.
