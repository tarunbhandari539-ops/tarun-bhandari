# AI RoadCare — Voice-First AI Road Hazard Reporting for Safer Ambulance Access

**AI RoadCare** is a full-stack, multilingual civic safety and healthcare accessibility web application built for the **Build for Bharat** challenge. It enables Indian citizens to report potholes, road cracks, waterlogging, and damaged road surfaces using voice commands in **English**, **Kannada (ಕನ್ನಡ)**, and **Hindi (हिन्दी)**, analyzes uploaded or captured road photos with **Google Gemini Vision**, and highlights reported hazards near hospitals and ambulance approach corridors.

---

## Key Features

1. **Voice-First AI Assistant (`/voice`)**
   - Captures speech via Browser `SpeechRecognition` (`en-IN`, `kn-IN`, `hi-IN`) with live interim transcripts and graceful text/sample-phrase fallbacks when speech APIs or microphones are unavailable.
   - Server-side **Gemini AI (`gemini-4-hydrogen`)** extracts hazard category, severity, and landmark/road location, asks follow-up questions when details are missing, and reads replies aloud via Browser `SpeechSynthesis`.

2. **AI Road Image Detection (`/vision`)**
   - Supports live camera capture (`getUserMedia` / mobile camera input), device image upload, and built-in sample road inspection photos.
   - **Gemini Vision** identifies visible potholes, cracks, damaged road surfaces, or waterlogging and displays an explanation, confidence indicator, explicit visual limitation/uncertainty notes, and a recommended field verification action.

3. **GPS & Interactive OpenStreetMap Reporting (`/report`)**
   - Requests browser GPS coordinates (`navigator.geolocation`) only after user permission and falls back smoothly to manual address entry, coordinate input, or interactive **Leaflet + OpenStreetMap** pin placement.
   - Detects potential **duplicate reports** within 250 m and estimates proximity to nearby hospitals.

4. **Healthcare Access Map & Accessibility Dashboard (`/healthcare`)**
   - Interactive OpenStreetMap displaying distinct markers for road hazards and hospitals, plus user GPS location when permission is granted.
   - Queries verified nearby hospitals via OpenStreetMap Overpass API (`/api/hospitals/nearby`) without inventing coordinates, falling back to clearly labeled reference demonstration hospitals when unavailable.
   - Displays total registered complaints, high-severity hazards, pending vs. resolved counts, hazards near hospitals, and an estimated ambulance-access risk breakdown with clear safety disclaimers (never claiming real-time ambulance tracking or guaranteed route safety).

5. **Complaint Registration & Tracking (`/track`)**
   - Generates unique complaint IDs (`RC-YYYY-XXXX`), saves complaint details, date/time, location, image, and AI analysis persistently, and tracks status across **Submitted → Under Review → Assigned to Municipal Team → Resolved** with full update history.

6. **Administrator Dashboard (`/admin`)**
   - Protected by server-side passcode authentication (`ADMIN_PASSCODE` environment variable or first-run atomic passcode claim hashed with `crypto.scryptSync` and HMAC-SHA256 Bearer tokens).
   - Provides KPI metrics, road hazard distribution, healthcare risk map, filtering, and status/note updates.

---

## Technology Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide Icons, Leaflet (OpenStreetMap)
- **Backend:** Node.js 22, Express, TypeScript (`server.ts`)
- **AI:** `@google/genai` (`gemini-4-hydrogen`) accessed strictly server-side
- **Persistence:** Server-side JSON store (`data/roadcare-db.json`) synchronized with browser `localStorage` fallback

---

## Local Setup & Environment Variables

1. **Install dependencies:**
   ```bash
   npm install
   ```

2. **Configure environment variables (never commit `.env` to GitHub):**
   Copy `.env.example` to `.env` and fill in your values:
   ```bash
   cp .env.example .env
   ```
   - `GEMINI_API_KEY`: Required for Gemini voice extraction and road image analysis.
   - `ADMIN_PASSCODE` *(optional)*: Fixed administrator passcode for the Admin Dashboard. If omitted, the Admin Dashboard lets you claim an initial passcode on first run.
   - `PORT` *(optional)*: Server port (defaults to `3000`).

3. **Run development server:**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

4. **Build and run in production:**
   ```bash
   npm run build
   npm run start
   ```

---

## Docker Setup & Deployment

The project includes a multi-stage `Dockerfile` (Node 22 Alpine) that builds the Vite frontend, installs production dependencies, runs `npm run start` (`node server.ts`), and binds to `0.0.0.0` on the `PORT` environment variable.

1. **Build the Docker image:**
   ```bash
   docker build -t ai-roadcare .
   ```

2. **Run the container locally (passing secrets at runtime only):**
   ```bash
   docker run -p 3000:3000 \
     -e PORT=3000 \
     -e GEMINI_API_KEY="your_gemini_api_key" \
     -e ADMIN_PASSCODE="your_admin_passcode" \
     ai-roadcare
   ```

3. **Run on custom port (e.g. Cloud Run / PaaS `PORT=8080`):**
   ```bash
   docker run -p 8080:8080 \
     -e PORT=8080 \
     -e GEMINI_API_KEY="your_gemini_api_key" \
     ai-roadcare
   ```

---

## Project Structure

- `server.ts` — Express server, API routes, Vite dev middleware, and production static serving
- `server/gemini.ts` — Server-side `@google/genai` voice and vision analysis
- `server/db.ts` — Persistent JSON storage (`data/roadcare-db.json`), hospital proximity & duplicate checks
- `server/auth.ts` — Administrator passcode verification and HMAC Bearer token auth
- `src/App.tsx` — Application shell, navigation, and reactive LocalStorage synchronization
- `src/components/` — Home, Voice Assistant, Vision Detection, Report Hazard, Healthcare Map, Track Complaint, and Admin Dashboard views
- `Dockerfile` & `.dockerignore` — Container build and minimal runtime packaging
- `.env.example` — Template of required environment variables (no secrets)
