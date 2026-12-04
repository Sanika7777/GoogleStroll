<p align="center">
  <img src="docs/readme/banner.jpg" alt="Stroll: the footpath outside Pune Metro, audited in 30 seconds by Gemini" width="100%" />
</p>

<p align="center">
  <a href="https://stroll-ywhngz2jhq-el.a.run.app"><img src="https://img.shields.io/badge/Live%20app-open%20on%20your%20phone-0B57D0?style=for-the-badge" alt="Live app" /></a>
  <a href="brag-output/brag.mp4"><img src="https://img.shields.io/badge/Demo-24%20seconds%2C%20sound%20on-9B72CB?style=for-the-badge" alt="Demo video" /></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Gemini%203.5%20Flash-video%20%C2%B7%20agent%20%C2%B7%20writing-4285F4?style=flat-square&logo=googlegemini&logoColor=white" alt="Gemini 3.5 Flash" />
  <img src="https://img.shields.io/badge/Gemini-image%20%C2%B7%20speech-9B72CB?style=flat-square&logo=googlegemini&logoColor=white" alt="Gemini image and speech" />
  <img src="https://img.shields.io/badge/Vertex%20AI-no%20keys%20in%20the%20browser-1A73E8?style=flat-square&logo=googlecloud&logoColor=white" alt="Vertex AI" />
  <img src="https://img.shields.io/badge/Cloud%20Run-deployed-4285F4?style=flat-square&logo=googlecloud&logoColor=white" alt="Cloud Run" />
  <img src="https://img.shields.io/badge/Firebase-Auth%20%C2%B7%20Firestore-DD2C00?style=flat-square&logo=firebase&logoColor=white" alt="Firebase" />
  <img src="https://img.shields.io/badge/Google%20Maps-Advanced%20Markers-34A853?style=flat-square&logo=googlemaps&logoColor=white" alt="Google Maps" />
  <img src="https://img.shields.io/badge/React%2019-TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="React and TypeScript" />
  <img src="https://img.shields.io/badge/speaks-English%20%C2%B7%20%E0%A4%AE%E0%A4%B0%E0%A4%BE%E0%A4%A0%E0%A5%80%20%C2%B7%20%E0%A4%B9%E0%A4%BF%E0%A4%82%E0%A4%A6%E0%A5%80-D96570?style=flat-square" alt="English, Marathi, Hindi" />
</p>

<p align="center">
  <a href="#the-problem">The problem</a> ·
  <a href="#30-seconds-to-a-complaint-the-city-can-act-on">How it works</a> ·
  <a href="#six-jobs-for-gemini">Gemini</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="#built-for-production">Production</a> ·
  <a href="#run-it-yourself">Run it</a>
</p>

---

## The problem

Every Pune Metro station has lifts, ramps and tactile paths. Then you step out of the exit.

A slab that drops 6 cm. A crossing with no kerb ramp. A row of two-wheelers parked across the only flat path. For someone in a wheelchair, a parent with a pram, an older person or anyone with low vision, **the last 200 metres decide whether the metro is usable at all**.

People do complain. Most complaints go nowhere because they lack three things an engineer needs: **the exact place, proof, and who is affected**. Stroll collects all three from one short clip, sends the complaint to the office responsible, and keeps it on a public map until it is fixed.

## Watch it

<p align="center">
  <a href="brag-output/brag.mp4"><img src="docs/readme/demo-video.jpg" alt="Play the 24-second Stroll demo" width="88%" /></a>
</p>

<p align="center"><sub>24 seconds, sound on. The voice in the second half is Gemini speaking Marathi, live from the app.</sub></p>

## 30 seconds to a complaint the city can act on

| | Step | What happens |
| :-: | --- | --- |
| **01** | **Film** | Stand at a metro exit and record the walk, up to 30 seconds. GPS picks the nearest of 47 stations and the exit. |
| **02** | **Gemini watches** | Gemini reads the whole clip and returns every hazard with its severity (1 to 5), **the exact second it appears**, and who it blocks. The exit gets a walkability score out of 100. |
| **03** | **You check it** | Delete anything Gemini got wrong, or edit it. Nothing is posted until you say so. |
| **04** | **See it fixed** | Tap a hazard and Gemini redraws that frame of your clip as the footpath would look after a proper repair. |
| **05** | **Send** | Gemini writes the complaint in English, मराठी or हिंदी, addressed to PMC or Maha Metro depending on who owns that stretch. It goes from your own Gmail, with a PDF if you want one. |
| **06** | **The map keeps count** | The report joins a shared map. Neighbours confirm it is still broken; it is marked fixed when you, or two other people, say so. |

<p align="center">
  <img src="docs/readme/demo.gif" alt="Gemini lists hazards to the second, then redraws the footpath repaired" width="80%" />
</p>

## Inside the app

<table>
  <tr>
    <td align="center" width="33%"><img src="docs/readme/phone-landing.png" alt="Landing page" width="92%" /><br /><b>Landing</b><br /><sub>What Stroll does, live counts from the database, one-tap Google sign-in.</sub></td>
    <td align="center" width="33%"><img src="docs/readme/phone-home.png" alt="Home screen" width="92%" /><br /><b>Home</b><br /><sub>Your nearest exit by GPS, its score, and a one-tap audit.</sub></td>
    <td align="center" width="33%"><img src="docs/readme/phone-result.png" alt="Audit result" width="92%" /><br /><b>Audit result</b><br /><sub>Score ring, Gemini's summary, every hazard with its timestamp. Edit or reject before posting.</sub></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/readme/phone-ask-stroll.png" alt="Ask Stroll agent answering in Marathi" width="92%" /><br /><b>Ask Stroll</b><br /><sub>Ask in Marathi, get a spoken Marathi answer and a complaint ready to send.</sub></td>
    <td align="center"><img src="docs/readme/phone-exit.png" alt="Station exit page" width="92%" /><br /><b>Every exit, scored</b><br /><sub>Per-exit score, trend over time, and who can actually use it.</sub></td>
    <td align="center"><img src="docs/readme/phone-reports.png" alt="My reports" width="92%" /><br /><b>My reports</b><br /><sub>Posted, Sent, In progress, Fixed. Audits level you up as a Footpath Guardian.</sub></td>
  </tr>
</table>

### See it fixed

A complaint that says "broken footpath" is easy to ignore. A picture of the same spot, repaired, is not.

<p align="center">
  <img src="docs/readme/see-it-fixed.jpg" alt="Left: a frame from the clip. Right: the same footpath repaired, drawn by Gemini." width="100%" />
</p>

<sub>Gemini's image model repaints the frame with level paving, a kerb ramp and a tactile strip. The app always labels it as an AI illustration, never as a photo.</sub>

### Ask Stroll, in Marathi

Ask Stroll is a Gemini agent with real tools. Ask *"स्वारगेटला व्हीलचेअरसाठी कोणता गेट चांगला?"* (which gate at Swargate is best for a wheelchair?) and it checks live station data, reads your reports, picks the exit, drafts the complaint and reads the answer aloud in a warm Pune voice. Speech starts in about a second because the audio streams as Gemini generates it.

## Six jobs for Gemini

All on Vertex AI, inside the project's own Google Cloud account. No AI key ever reaches the browser.

| Job | Model | In | Out |
| --- | --- | --- | --- |
| **Video audit** | `gemini-3.5-flash` | The whole 30 s clip, read straight from `gs://` | Hazards as strict JSON: type, severity 1 to 5, second in clip, who it blocks; score out of 100; summary. Rejects clips that are not a footpath |
| **Complaint writer** | `gemini-3.5-flash` | Only the hazards the person kept | Subject, impact and requested repair with a 30-day timeline, in English, Marathi or Hindi. Told never to invent laws, figures or measurements |
| **See it fixed** | `gemini-2.5-flash-image` | One frame of the clip and the hazard | A realistic "after" picture of the repaired footpath |
| **Ask Stroll agent** | `gemini-3.5-flash` with function calling | Voice or text | Up to 6 tool calls: nearest exits, live station data, your reports, Google Search grounding, in-app navigation, a drafted complaint email |
| **Voice transcription** | `gemini-3.5-flash` | The agent's voice note | A transcript in the original script |
| **Stroll's voice** | `gemini-2.5-flash-tts` | The agent's reply | Natural Marathi, Hindi or Indian English speech (voice `Sulafat`), streamed as raw PCM |

**A person stays in charge at every step.** Findings are editable before posting, the picture of the fix is labelled as AI, and nothing is emailed until the person who filmed it taps Send.

## Why Stroll stands out

- **Evidence, not opinion.** Every hazard carries the second it appears in the clip, with a frame thumbnail, so an engineer can verify it in seconds.
- **The right desk, first time.** Footpaths, kerbs and parking go to PMC CARE; gates, stairs and lifts go to Maha Metro. Stroll knows the difference and fills in the address.
- **Built for the people it serves.** "I'm walking with" a wheelchair, a pram, an older relative or low vision changes what you see first. Every exit shows who can actually use it.
- **Speaks Pune's languages.** Marathi and Hindi are first-class, in the complaint text and in the voice.
- **Accountability that lasts.** Reports stay on a public map until neighbours confirm the fix.

## On a laptop

Open the live link on a laptop and the app runs inside a phone frame, the way it looks in your hand. Keep scrolling past the phone for the project footer.

<p align="center">
  <img src="docs/readme/desktop.jpg" alt="Stroll on a laptop, running inside a phone frame" width="100%" />
</p>

<details>
<summary><b>See the desktop footer</b></summary>
<br />
<img src="docs/readme/footer.jpg" alt="Desktop footer with links and helplines" width="100%" />
</details>

## Architecture

One Cloud Run service runs everything: the React app and an Express API. The browser never talks to Gemini or Firestore directly.

```mermaid
flowchart LR
    Phone["Phone browser<br/>React 19 PWA"] -->|"1 · ask for an upload URL"| Run["Cloud Run<br/>Express API"]
    Run -->|"signed PUT URL"| Phone
    Phone -->|"2 · clip goes straight up"| GCS[("Cloud Storage<br/>private · deleted after 30 days")]
    Phone -->|"3 · analyse"| Run
    Run -->|"gs:// video"| Flash["Gemini 3.5 Flash<br/>audit · complaint · agent"]
    Run -->|"frame + hazard"| Image["Gemini 2.5 Flash Image<br/>See it fixed"]
    Run -->|"reply text"| TTS["Gemini TTS<br/>streamed voice"]
    Run -->|"Admin SDK"| FS[("Firestore<br/>users · reports")]
    Phone -->|"Google sign-in"| Auth["Firebase Auth"]
    Phone -->|"map tiles"| Maps["Google Maps Platform"]
```

**How the backend works, briefly**

- **Every request is signed in.** The browser sends a Firebase ID token; `server.ts` verifies it, then reads or writes Firestore with the Admin SDK. Client access to Firestore is denied, so every rule lives in one place.
- **Videos skip the server.** Cloud Run caps request bodies at 32 MB, so the API hands out a short-lived signed URL and the phone uploads the clip (up to 100 MB, 30 s) directly to a private bucket. Gemini then reads it by `gs://` path.
- **Strict contracts with Gemini.** The audit uses a JSON schema and the server validates the result again (`src/data/analysis.ts`) before anything is saved.
- **Voice streams as it is spoken.** `/api/speak` pipes 24 kHz PCM chunks from Gemini TTS to the browser, which schedules them with Web Audio.

| Route | Does |
| --- | --- |
| `POST /api/uploads` → `POST /api/analyse` | Signed upload, then the Gemini video audit |
| `POST /api/complaints/generate` | The complaint, in the chosen language |
| `POST /api/visualise` | See it fixed |
| `POST /api/agent` · `POST /api/speak` | Ask Stroll and its streamed voice |
| `GET/POST /api/reports` · `POST /api/reports/:id/hazards/:i/confirm\|fixed` | Shared map, votes, status |
| `GET/PUT/DELETE /api/me` · `GET /api/stats` | Profile, account deletion, live landing counts |

## Built for production

| | |
| --- | --- |
| **Security** | No AI keys anywhere: Vertex AI authenticates as the Cloud Run service account. Firebase ID token checked on every API call. Per-user rate limit (60 requests per 15 minutes across all Gemini calls). Upload size and duration checked twice, before upload and before analysis. |
| **Privacy** | Clips live in a private bucket and are deleted after 30 days. One tap deletes your account and every report. Complaints are sent from your own Gmail, only when you press Send. |
| **Honest AI** | Findings are suggestions until a person confirms them. The repaired image is always labelled as an AI illustration. The complaint writer is told not to invent laws or numbers. |
| **Graceful fallbacks** | No video bucket: the camera still works and analysis returns clearly labelled sample findings. No Maps key: an offline map with the same pins. Gemini busy: an editable complaint template. TTS unavailable: the phone's own voice. |
| **Accessibility** | Built around wheelchair, pram, older and low-vision users. Large touch targets, real text labels on every icon button, colour never the only signal for severity. |
| **Cost** | Scales to zero when idle. Gemini Flash costs well under a cent per 30-second clip. |
| **Delivery** | Every push to `main` builds and rolls out a new Cloud Run revision through Cloud Build (`cloudbuild.yaml`). Typecheck, tests and a production build run locally with one command each. |

## Run it yourself

**Local development** (Node `^20.19` or `>=22.12`):

```bash
npm install
npm run dev          # http://localhost:3000, shown in a phone frame on a laptop (add ?bare for full width)
```

With real Gemini and Maps:

```bash
cp .env.example .env                       # GOOGLE_MAPS_API_KEY, GOOGLE_CLOUD_PROJECT, VIDEO_BUCKET
gcloud auth application-default login      # once
npm run api                                # API on :3001, Vite proxies /api
```

To test the camera on your phone, open the dev server over HTTPS (for example `npx localtunnel --port 3000`). Browsers block the camera on plain-HTTP network addresses.

<details>
<summary><b>Deploy to Cloud Run with auto-deploy from GitHub</b></summary>
<br />

Needs [`gcloud`](https://cloud.google.com/sdk/docs/install), `gcloud auth login`, and a project with billing (free-trial credits work).

```bash
gcloud config set project YOUR_PROJECT_ID
./setup-cloud-run.sh
```

The script enables Cloud Run, Cloud Build and Artifact Registry, creates the image repository (keeping the 10 newest images), gives the build account deploy rights, deploys the current folder, and adds a trigger so **every push to `main` redeploys**. If GitHub is not connected to Cloud Build yet, it prints a console link: connect the repo once, then run the script again.

Turn on real Gemini and Google Maps for the running service (settings survive every redeploy):

```bash
GOOGLE_MAPS_API_KEY=AIza... ./enable-gemini.sh
```

This creates a least-privilege service account and a private video bucket (CORS and 30-day auto-delete), then sets the environment variables. Restrict the Maps key to `https://YOUR-SERVICE-URL/*`. Never put keys in `.env.example`; it is committed.

Optional model settings: `GEMINI_IMAGE_MODEL`, `GEMINI_TTS_MODEL`, `GEMINI_TTS_VOICE` (see `.env.example`).

For judging day, keep one instance warm so the first visit is instant:

```bash
gcloud run services update stroll --region asia-south1 --min-instances 1
```

Test the production image locally:

```bash
docker build -t stroll .
docker run --rm -p 8080:8080 stroll     # http://localhost:8080
```

</details>

<details>
<summary><b>Quality checks</b></summary>
<br />

```bash
npm run lint    # tsc --noEmit
npm test        # node:test: analysis validation, voice language detection, PCM decoding
npm run build   # production bundle in dist/
```

</details>

## What's next

- **Live conversation** with Ask Stroll through the Gemini Live API, so it talks back like a phone call.
- **Before and after in the complaint**: attach the See it fixed image to the email and PDF.
- **Ward-level dashboards** for PMC: open hazards per exit, time to fix, repeat offenders.
- **More cities** on the same model: any metro, any civic body, the same 30-second clip.

## Built with

React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · Express · `@google/genai` on Vertex AI · Cloud Run · Cloud Storage · Cloud Build · Firebase Auth · Firestore · Maps JavaScript API with Advanced Markers. Type set in Google Sans Flex, Google Sans Code and Noto Sans Devanagari.

Station coordinates come from OpenStreetMap and are approximate. Every report in the app is a real audit by a real person; there is no seeded data. The footpath in the demo video is an illustration made with Gemini.

## License

No license file yet, so reuse terms are not specified.

<p align="center"><sub>Made in Pune with Gemini.</sub></p>
