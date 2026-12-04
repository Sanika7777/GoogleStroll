# Stroll

**Record a 30-second walk outside a Pune Metro exit. Gemini watches the clip, spots footpath hazards, scores walkability, and drafts the civic complaint in English, मराठी or हिंदी.**

A phone-first web app for iPhone and Android, deployed as one Cloud Run service. On a laptop it opens inside an iPhone Pro Max frame so the demo looks the way it does on a phone.

## What it does

| Screen | What happens |
| --- | --- |
| Landing | Signed-out visitors see what Stroll does and “Continue with Google” |
| Home | Your name, nearest exit by GPS, its score, Gemini summary, “I’m walking with” accessibility needs, exits near you |
| Capture | Live rear camera, GPS lock, flash/torch, flip, 30 s limit with a four-colour progress ring, upload from gallery, voice note |
| Analysing | Clip uploads straight to Cloud Storage; Gemini on Vertex AI watches it and returns hazards with timestamps |
| Results | Walkability ring, frame thumbnails at each hazard timestamp, edit / “Not a hazard” review before posting |
| Map | Google Maps with Advanced Markers, Purple and Aqua metro lines, severity pins, “Still broken” / “It’s fixed” voting, my-location |
| Station exit | Per-exit score, 8-week trend, who-can-use-this-exit bars, audit and report actions |
| Complaint | Gemini drafts subject, impact and requested action per language; tap to edit; Export PDF or Send via Gmail |
| My reports | Your saved reports and Guardian level; Posted → Sent → In progress → Fixed (fixed when you or two neighbours say so) |
| Profile | Sign out, delete account and all reports |

Installable to the home screen (web manifest + Apple touch icon). Camera, microphone and location are requested only when used.

## Architecture

```mermaid
flowchart LR
    Phone[Phone browser] -->|1. POST /api/uploads| Run[Cloud Run · Express]
    Run -->|signed PUT URL| Phone
    Phone -->|2. PUT clip| GCS[(Cloud Storage · private, 30-day lifecycle)]
    Phone -->|3. POST /api/analyse| Run
    Run -->|gs:// fileUri| Gemini[Gemini on Vertex AI]
    Gemini -->|JSON hazards + score| Run --> Phone
    Phone -->|Maps JS API + DEMO_MAP_ID| Maps[Google Maps Platform]
    Phone -->|Google sign-in| Auth[Firebase Auth]
    Phone -->|ID token + /api/reports| Run -->|Admin SDK| FS[(Firestore · asia-south1)]
```

- **Accounts:** Google sign-in via Firebase Auth. Every API call carries the Firebase ID token; the server verifies it and is the only thing that reads or writes Firestore (`users/{uid}`, `reports/{id}`), so all validation lives in `server.ts` and client Firestore access stays denied. Firebase's sign-in pages are proxied at `/__/auth` so sign-in works on iPhone Safari.
- **Shared map:** everyone's reports appear on the map with the author's first name. One “Still broken” / “It’s fixed” vote per person per hazard.

- **Why signed uploads:** Cloud Run caps request bodies at 32 MB; phone clips go direct to Cloud Storage (limit 100 MB, 30 s).
- **Why Vertex AI:** the Cloud Run service account authenticates automatically, so there is no Gemini API key to leak, and usage bills to the project's credits.
- **Demo mode:** with no `GOOGLE_CLOUD_PROJECT`, the app runs end-to-end with clearly labelled sample findings. With no Maps key, it shows an offline map with the same pins.
- Sample reports and exit scorecards are illustrative. Station coordinates are approximate.

## Deploy to Cloud Run (auto-updates from GitHub)

The `Dockerfile` builds one image: the Express API plus the built React app, listening on `$PORT` (8080). With no keys it runs the full prototype in demo mode.

**One-time setup** (needs [`gcloud`](https://cloud.google.com/sdk/docs/install), `gcloud auth login`, and a project with billing; free-trial credits work):

```bash
gcloud config set project YOUR_PROJECT_ID
./setup-cloud-run.sh
```

The script:
1. Enables Cloud Run, Cloud Build and Artifact Registry.
2. Creates the image repository (it keeps the 10 newest images).
3. Gives the build service account deploy rights.
4. Builds and deploys the current folder.
5. Creates a trigger so **every push to `main` rebuilds the image and rolls out a new revision** (`cloudbuild.yaml`).

If GitHub isn't connected to Cloud Build yet, the script prints a console link. Connect the repo once (this needs admin on the GitHub repo), then re-run the script.

After that, the loop is: edit in VS Code → `git push` → live in about 3 minutes. Build history is under *Cloud Build → History*.

**Optional: turn on real Gemini + Google Maps** for the running service. Settings persist across auto-deploys:

```bash
GOOGLE_MAPS_API_KEY=AIza... ./enable-gemini.sh
```

This creates a least-privilege service account and a private video bucket (CORS + 30-day auto-delete), then sets the env vars. Restrict the Maps key's HTTP referrers to `https://YOUR-SERVICE-URL/*`. Never put keys in `.env.example`; it is committed.

**Cost:** the service scales to zero when idle (`--min-instances=0`), so the prototype costs close to nothing. For judging day, run `gcloud run services update stroll --region asia-south1 --min-instances 1` to avoid cold starts (about US$10/month). Gemini Flash costs well under a cent per 30 s clip.

**Test the image locally:**

```bash
docker build -t stroll .
docker run --rm -p 8080:8080 stroll     # http://localhost:8080
```

## Local development

Node `^20.19` or `>=22.12`.

```bash
npm install
npm run dev          # app on http://localhost:3000 (demo mode)
```

On a laptop the app appears inside the phone frame. Add `?bare` to the URL to see it full-width.

To use real Gemini and Google Maps locally:

```bash
cp .env.example .env                       # fill in GOOGLE_MAPS_API_KEY, GOOGLE_CLOUD_PROJECT, VIDEO_BUCKET
gcloud auth application-default login      # once
npm run api                                # API on :3001 (Vite proxies /api)
```

To test the camera on your phone during development, open the Vite network URL over HTTPS (e.g. `npx localtunnel --port 3000`). Browsers block the camera on plain-HTTP LAN addresses.

## Quality checks

```bash
npm run lint    # tsc --noEmit
npm test        # node:test suite
npm run build   # production bundle in dist/
```

## Stack

React 19 · TypeScript · Vite 8 · Tailwind CSS 4 · Express · `@google/genai` (Vertex AI) · `@google-cloud/storage` · Maps JavaScript API (Advanced Markers). Type: Google Sans Flex, Google Sans Code, Noto Sans Devanagari.

## License

No license file is present yet, so reuse terms are unspecified.
