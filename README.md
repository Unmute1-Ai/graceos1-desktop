# GraceOS1 Desktop — Windows installer project

This is a standalone Electron desktop shell with the GraceOS1 system prompt bundled in the app. It connects to an OpenAI-compatible Chat Completions endpoint. It is not an offline language model and does not include an API key.

## Build a Windows installer

Requirements: Windows 10/11, Node.js 20+ and npm.

1. Extract this folder.
2. Open PowerShell in the extracted folder.
3. Run:
   ```powershell
   npm install
   npm run dist:win
   ```
4. Find `GraceOS1-Setup-1.0.0.exe` in the `dist` folder.

To run in development:
```powershell
npm install
npm start
```

## First launch

Open **Settings**, enter an OpenAI-compatible `/v1/chat/completions` endpoint, model name, and API key, then choose **Connect**. The key is held in memory only and is not saved to disk. Closing the app clears it.

## Important limits

- This is a desktop app shell, not a bundled local model. Internet access and a provider account/API key are required for model responses.
- The included prompt is behavioral guidance. It does not itself implement cryptographic authorization, independent verification, local-only processing, or the full U1Si-Q runtime.
- No API key is embedded in this package.
- This source project has not been compiled or signed as a Windows installer in this environment.
