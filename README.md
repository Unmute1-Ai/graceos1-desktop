# GraceOS1 Desktop — Windows installer project

This is a standalone Electron desktop shell with the GraceOS1 system prompt bundled in the app. It connects to an OpenAI-compatible Chat Completions endpoint. It is not an offline language model and does not include an API key.

## Visual walkthrough

![First launch: the GraceOS1 welcome screen with the message box, Image, Speak and Send buttons](docs/walkthrough/01-welcome.png)
First launch: the welcome screen. The footer says the app is not connected yet and explains where speech, images and keys go.

![Connection settings dialog with endpoint, model, API key and ElevenLabs voice fields](docs/walkthrough/02-settings.png)
Settings: an OpenAI-compatible endpoint, model name and API key, plus optional ElevenLabs voice settings. Keys are held in memory only (no keys were entered here).

![A typed question with one image attached in the tray below the message box](docs/walkthrough/03-compose-with-image.png)
Composing a question with an attached image (the attached image is screenshot 01). The tray shows what will be sent and lets you remove it.

![The sent question with its image, and the app's reply asking for an endpoint, model and API key](docs/walkthrough/04-send-without-key.png)
Sending without an API key: the question and image appear in the conversation and the app explains that an endpoint, model and key are needed. No model reply is shown because no provider was connected.

![Voice input recording: the Speak button has become Stop and the status says Listening](docs/walkthrough/05-voice-listening.png)
Voice input: pressing Speak starts recording (Chromium's fake audio device was used for this capture, not a real microphone).

![Status line saying the local listening service isn't running](docs/walkthrough/06-voice-service-offline.png)
Pressing Stop sends the clip to the local listening service on 127.0.0.1. It was not running in this capture, so the app shows that message instead of a transcript.

Captured on 2026-12-28 from the real Electron app (Electron 34.5.8, `npm ci` then `electron .` driven by Playwright's Electron launcher at a 1280x800 window), with no API keys and no speech service, so model replies and spoken replies are not shown.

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
