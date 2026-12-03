# Paulwaat (पाऊलवाट)

**A mobile-first pedestrian accessibility and walkability auditing experience for Pune Metro station exits.**

Paulwaat helps commuters document footpath barriers, review accessibility findings, explore reported hazards, and prepare clear civic complaints. The interface works locally with illustrative sample data; demo analysis and map positions are labelled and are not verified real-world findings.

> **Screenshots:** Intentionally deferred. The application screenshots will be added in a follow-up; no screenshots are required to run the project.

## The problem

The walk between a metro exit and a person's destination can be difficult when footpaths are broken, blocked, too narrow, or missing accessible curb and tactile features. These barriers disproportionately affect wheelchair users, older adults, parents with prams, and pedestrians with low vision. Useful, location-specific reports can help communities communicate these issues to the responsible civic agencies.

## The solution

Paulwaat provides a phone-first workflow to record or select a short footpath video, review example accessibility findings, score walkability, and save a report in the browser. People can explore an explicitly illustrative hazard map, inspect metro exits, and turn a report into an editable complaint draft for PMC or Maha Metro.

## Features

- **Mobile-first experience:** Home, recording, analysis, map, exit details, reports, and complaint editor with a raised capture control in bottom navigation.
- **Video workflow:** Device-camera recording where browser permissions and APIs allow it, plus video upload and preview. The UI enforces a 50 MB limit and a maximum 30-second clip.
- **Reviewable analysis flow:** A clearly labelled simulated analysis produces example hazards and a walkability score. Findings can be reviewed and edited before saving.
- **Accessibility preferences:** Personalize the experience for wheelchair users, older adults, parents with prams, and pedestrians with low vision.
- **Illustrative map:** Explore sample metro stations and hazards, filter by station, severity, and accessibility group, and confirm or mark findings as fixed. Map positions are schematic and not geographic coordinates.
- **Exit details and reports:** Review sample and locally submitted audits, scores, statuses, and hazard progress.
- **Complaint drafting:** Edit English, Marathi, or Hindi complaint text, copy it, print or save it as PDF, or open a Gmail compose draft. The app does not send complaints.
- **Browser persistence:** Locally submitted reports and accessibility preferences are saved in `localStorage` where browser storage is available.

### Demo and integration status

The frontend is usable without cloud credentials or a backend. Sample records are illustrative; locally submitted reports remain in the current browser and are not shared with an authority. Analysis is simulated in the frontend and does not call Gemini. The map is a non-geographic demo and does not use Google Maps tiles or coordinates.

An optional Express API and Supabase integration scaffold are present in the repository. They are not required by the frontend demo and do not have live credentials configured. Do not put server secrets in `VITE_*` variables or client-side code.

## Technology

- **Frontend:** React 19 and TypeScript
- **Build and development:** Vite 8
- **Styling:** Tailwind CSS 4 through the Vite plugin, with project CSS
- **Icons and motion:** Lucide React and Motion
- **Optional backend scaffold:** Express 4, TypeScript via `tsx`, Multer for uploads
- **Optional integrations:** Google GenAI SDK and Supabase JavaScript client, used by server-side scaffold only
- **Tests:** Node's built-in test runner with `tsx`

Google Maps JavaScript API, Google Cloud SQL, Cloud Storage, and Cloud Run are **not implemented**. Leaflet-related packages are present in the dependency manifest, but the current map UI is a custom illustrative schematic and does not use Leaflet or OpenStreetMap.

## Architecture

```mermaid
flowchart LR
    C[Commuter] --> UI[Mobile-first React frontend]
    UI --> V[Record or upload video]
    V --> SIM[Simulated analysis in demo mode]
    V -. optional, not configured .-> API[Express API scaffold]
    API -. optional server-side integration .-> GEM[Gemini API]
    UI --> R[Review and edit hazards]
    SIM --> R
    R --> S[Walkability score and saved report]
    S --> L[localStorage]
    S --> M[Illustrative map and reports]
    S --> D[Editable multilingual complaint]
    D --> P[Copy, print/PDF, or open Gmail draft]
```

The optional Express routes and cloud integrations are scaffolding, not required for the local demo. A future deployment could replace local persistence with a managed database and video storage, and replace the illustrative map with Google Maps. That Google Cloud architecture is a roadmap item, not an existing deployment.

## Local setup

### Requirements

- Node.js `^20.19.0` or `>=22.12.0`
- npm

### Install and run the frontend

```bash
git clone https://github.com/shauryapanhale/paulwaat-app.git
cd paulwaat-app
npm install
npm run dev
```

Vite prints the local URL when the development server starts (normally `http://localhost:3000`). No environment variables are needed for the frontend demo.

### Optional API scaffold

The Express API is optional. To try it locally, copy `.env.example` to `.env`, replace only the values for integrations you have configured, and keep all credentials server-side:

```bash
# Windows PowerShell
Copy-Item .env.example .env

# Start the API in a separate terminal
npm run api
```

The Vite development server proxies `/api` requests to `http://127.0.0.1:3001`. Without Supabase configuration, station requests use sample data; cloud-backed audit storage is unavailable. The frontend demo remains usable without starting the API.

Never commit `.env`, API keys, passwords, or service credentials. `.gitignore` excludes `.env*` files other than the placeholder `.env.example`. The Supabase secret key belongs only in the optional server environment; never expose it through a `VITE_*` variable.

## Quality checks

```bash
npm run lint
npm test
npm run build
```

`npm run lint` runs the TypeScript compiler without emitting files. `npm test` runs the focused Node test suite. `npm run build` creates the production frontend in `dist/`.

## Current status and roadmap

### Available now

- Mobile-first React interface and responsive desktop dashboard
- Browser camera and video upload workflow with local preview
- Simulated, clearly labelled analysis and editable hazard findings
- Local report and preference persistence
- Illustrative metro-exit and hazard views with filters
- Exit details, report statuses, and editable multilingual complaint drafts

### Not yet live

- Gemini video analysis in the frontend workflow
- Google Maps JavaScript API map and verified geographic coordinates
- Production database and video storage
- Google Cloud SQL, Cloud Storage, or Cloud Run deployment
- Sending complaints directly to civic agencies

## Contributing

For changes, install dependencies, run the lint, test, and build commands above, and clearly label demo or simulated data. Do not commit credentials or present illustrative findings as verified reports.

## License

No license file is currently present in this repository, so reuse terms are unspecified.
