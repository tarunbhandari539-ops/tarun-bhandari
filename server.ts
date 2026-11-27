import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import type {
  ComplaintRecord,
  ComplaintStatus,
  HazardCategory,
  SeverityLevel,
  SupportedLanguage,
  VisionAnalysisResult,
} from './src/types.ts';
import {
  checkDuplicateComplaints,
  computeAmbulanceRisk,
  computeDashboardSummary,
  findNearestHospital,
  generateComplaintId,
  haversineDistanceKm,
  loadDatabase,
  normalizeStatus,
  saveDatabase,
} from './server/db.ts';
import {
  claimInitialAdminPasscode,
  getAdminAuthStatus,
  requireAdmin,
  signAdminToken,
  verifyAdminPasscode,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  analyzeRoadHazardImage,
  analyzeVoiceComplaint,
} from './server/gemini.ts';

const VALID_CATEGORIES: HazardCategory[] = [
  'Pothole',
  'Road Crack',
  'Damaged Road Surface',
  'Waterlogging',
  'Other Hazard',
];
const VALID_SEVERITIES: SeverityLevel[] = ['Low', 'Medium', 'High', 'Critical'];
const VALID_STATUSES: ComplaintStatus[] = [
  'Submitted',
  'Under Review',
  'Assigned to Municipal Team',
  'Resolved',
];
const VALID_LANGUAGES: SupportedLanguage[] = ['en', 'kn', 'hi'];
const VALID_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
]);

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT || 3000);
  const isProd = process.env.NODE_ENV === 'production';

  app.use(express.json({ limit: '8mb' }));

  // Initialize DB on startup
  loadDatabase();

  // Health & integration status endpoint
  app.get('/api/health', (_req, res) => {
    const geminiConfigured = Boolean(
      process.env.GEMINI_API_KEY &&
        process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    res.json({
      ok: true,
      geminiConfigured,
      storageMode: 'local-persistent-json',
      mapProvider: 'openstreetmap-leaflet',
    });
  });

  // --- AI Endpoints (Server-Side Gemini API) ---
  app.post('/api/ai/analyze-voice', async (req, res) => {
    try {
      const { transcript, language, history, existingFields } = req.body ?? {};
      if (typeof transcript !== 'string' || transcript.trim().length < 2) {
        res.status(400).json({
          error: 'Please provide a spoken or typed complaint description.',
        });
        return;
      }
      if (transcript.length > 2000) {
        res.status(400).json({
          error: 'Complaint transcript exceeds 2000 characters.',
        });
        return;
      }
      const lang: SupportedLanguage = VALID_LANGUAGES.includes(language)
        ? language
        : 'en';

      const result = await analyzeVoiceComplaint({
        transcript: transcript.trim(),
        language: lang,
        history: Array.isArray(history) ? history : [],
        existingFields:
          existingFields && typeof existingFields === 'object'
            ? existingFields
            : undefined,
      });

      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg === 'GEMINI_API_KEY_MISSING') {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets, or use manual hazard entry below.',
          code: 'GEMINI_API_KEY_MISSING',
        });
        return;
      }
      console.error('Gemini voice analysis error:', msg);
      res.status(502).json({
        error:
          'Unable to reach Gemini AI service right now. You can continue with manual entry or retry.',
        details: msg,
      });
    }
  });

  app.post('/api/ai/analyze-image', async (req, res) => {
    try {
      const { imageBase64, mimeType, language, contextText } = req.body ?? {};
      if (typeof imageBase64 !== 'string' || imageBase64.length < 32) {
        res.status(400).json({
          error: 'Please upload or capture a valid road image.',
        });
        return;
      }
      if (imageBase64.length > 6_000_000) {
        res.status(413).json({
          error: 'Image size is too large. Please upload an image under 4 MB.',
        });
        return;
      }
      const normalizedMime =
        typeof mimeType === 'string' && VALID_IMAGE_MIME_TYPES.has(mimeType)
          ? mimeType === 'image/jpg'
            ? 'image/jpeg'
            : mimeType
          : 'image/jpeg';

      const lang: SupportedLanguage = VALID_LANGUAGES.includes(language)
        ? language
        : 'en';

      const result = await analyzeRoadHazardImage({
        imageBase64,
        mimeType: normalizedMime,
        language: lang,
        contextText: typeof contextText === 'string' ? contextText.slice(0, 500) : '',
      });

      res.json(result);
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (msg === 'GEMINI_API_KEY_MISSING') {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Add GEMINI_API_KEY in Settings > Secrets to enable AI image inspection.',
          code: 'GEMINI_API_KEY_MISSING',
        });
        return;
      }
      console.error('Gemini vision analysis error:', msg);
      res.status(502).json({
        error:
          'Unable to analyze the image with Gemini Vision right now. You can still attach the photo and submit the report manually.',
        details: msg,
      });
    }
  });

  // --- Data Collections Endpoints ---
  app.get('/api/summary', (_req, res) => {
    const db = loadDatabase();
    res.json(computeDashboardSummary(db));
  });

  app.get('/api/hospitals', (_req, res) => {
    const db = loadDatabase();
    res.json({ hospitals: db.hospitals });
  });

  // Fetch verified nearby hospitals from OpenStreetMap Overpass API without inventing coordinates
  const nearbyHospitalCache = new Map<
    string,
    { fetchedAt: number; hospitals: unknown[]; source: string; message?: string }
  >();

  app.get('/api/hospitals/nearby', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res.status(400).json({ error: 'Valid lat and lng coordinates are required.' });
      return;
    }

    const cacheKey = `${lat.toFixed(3)},${lng.toFixed(3)}`;
    const cached = nearbyHospitalCache.get(cacheKey);
    if (cached && Date.now() - cached.fetchedAt < 15 * 60_000) {
      res.json(cached);
      return;
    }

    const db = loadDatabase();
    const nearbyReferenceHospitals = db.hospitals.filter(
      (h) => haversineDistanceKm(lat, lng, h.lat, h.lng) <= 15
    );

    try {
      const overpassQuery = `[out:json][timeout:6];(node["amenity"="hospital"](around:5000,${lat},${lng});way["amenity"="hospital"](around:5000,${lat},${lng}););out center 15;`;
      const response = await fetch('https://overpass-api.de/api/interpreter', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: `data=${encodeURIComponent(overpassQuery)}`,
        signal: AbortSignal.timeout(6500),
      });

      if (!response.ok) {
        throw new Error(`Overpass HTTP ${response.status}`);
      }

      const data = (await response.json()) as {
        elements?: Array<{
          id: number;
          lat?: number;
          lon?: number;
          center?: { lat: number; lon: number };
          tags?: Record<string, string>;
        }>;
      };

      const osmHospitals = (data.elements || [])
        .map((el) => {
          const hLat = el.lat ?? el.center?.lat;
          const hLng = el.lon ?? el.center?.lon;
          const name = el.tags?.name?.trim();
          if (
            typeof hLat !== 'number' ||
            typeof hLng !== 'number' ||
            !name
          ) {
            return null;
          }
          return {
            id: `OSM-HOSP-${el.id}`,
            name,
            type: 'District Hospital' as const,
            city: el.tags?.['addr:city'] || 'Nearby Area',
            address:
              el.tags?.['addr:full'] ||
              el.tags?.['addr:street'] ||
              `OpenStreetMap verified hospital (${hLat.toFixed(4)}, ${hLng.toFixed(4)})`,
            lat: Number(hLat.toFixed(6)),
            lng: Number(hLng.toFixed(6)),
            emergencyBeds: 0,
            ambulanceBayAccess: 'OpenStreetMap location record',
            isDemo: false,
            source: 'osm' as const,
          };
        })
        .filter((item): item is NonNullable<typeof item> => item !== null)
        .slice(0, 12);

      if (osmHospitals.length > 0) {
        const payload = {
          fetchedAt: Date.now(),
          hospitals: osmHospitals,
          source: 'osm',
          message: `Loaded ${osmHospitals.length} verified hospitals from OpenStreetMap within 5 km.`,
        };
        nearbyHospitalCache.set(cacheKey, payload);
        res.json(payload);
        return;
      }

      const fallbackPayload = {
        fetchedAt: Date.now(),
        hospitals: nearbyReferenceHospitals,
        source: nearbyReferenceHospitals.length > 0 ? 'reference-demo' : 'unavailable',
        message:
          nearbyReferenceHospitals.length > 0
            ? 'No additional OpenStreetMap hospital entries returned; showing reference corridor hospitals.'
            : 'No verified OpenStreetMap hospital records found within 5 km of this point.',
      };
      nearbyHospitalCache.set(cacheKey, fallbackPayload);
      res.json(fallbackPayload);
    } catch {
      res.json({
        hospitals: nearbyReferenceHospitals,
        source: nearbyReferenceHospitals.length > 0 ? 'reference-demo' : 'unavailable',
        message:
          nearbyReferenceHospitals.length > 0
            ? 'Live OpenStreetMap Overpass lookup unavailable right now; showing reference Raichur hospitals only.'
            : 'Live hospital lookup is unavailable right now. Hazard pins remain visible without invented hospital markers.',
      });
    }
  });

  app.get('/api/road-hazards', (_req, res) => {
    const db = loadDatabase();
    res.json({ roadHazards: db.roadHazards });
  });

  app.get('/api/complaints', (req, res) => {
    const db = loadDatabase();
    const { status, severity, category, search } = req.query;
    let items = [...db.complaints];

    if (typeof status === 'string' && status !== 'All') {
      items = items.filter((c) => c.status === status);
    }
    if (typeof severity === 'string' && severity !== 'All') {
      items = items.filter((c) => c.severity === severity);
    }
    if (typeof category === 'string' && category !== 'All') {
      items = items.filter((c) => c.category === category);
    }
    if (typeof search === 'string' && search.trim()) {
      const q = search.trim().toLowerCase();
      items = items.filter(
        (c) =>
          c.id.toLowerCase().includes(q) ||
          c.location.address.toLowerCase().includes(q) ||
          c.description.toLowerCase().includes(q) ||
          c.nearestHospitalName.toLowerCase().includes(q)
      );
    }

    items.sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    res.json({ complaints: items });
  });

  app.get('/api/complaints/check-duplicate', (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    const category = String(req.query.category || 'Pothole') as HazardCategory;

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      res.status(400).json({ error: 'Valid lat and lng are required.' });
      return;
    }

    const db = loadDatabase();
    const warning = checkDuplicateComplaints(db, lat, lng, category);
    res.json(warning);
  });

  app.get('/api/complaints/:id', (req, res) => {
    const db = loadDatabase();
    const targetId = String(req.params.id || '').trim().toUpperCase();
    const complaint = db.complaints.find(
      (c) => c.id.toUpperCase() === targetId
    );
    if (!complaint) {
      res.status(404).json({
        error: `No complaint found with ID "${req.params.id}". Check the ID (for example RC-2026-1042) and try again.`,
      });
      return;
    }
    const updates = db.adminUpdates
      .filter((u) => u.complaintId.toUpperCase() === targetId)
      .sort(
        (a, b) =>
          new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
      );
    res.json({ complaint, updates });
  });

  app.post('/api/complaints', (req, res) => {
    const body = req.body ?? {};
    const description =
      typeof body.description === 'string' ? body.description.trim() : '';
    const reporterName =
      typeof body.reporterName === 'string' && body.reporterName.trim()
        ? body.reporterName.trim().slice(0, 80)
        : 'Anonymous Citizen';
    const reporterRole =
      body.reporterRole === 'Ambulance Coordinator' ||
      body.reporterRole === 'Hospital Staff'
        ? body.reporterRole
        : 'Citizen';
    const language: SupportedLanguage = VALID_LANGUAGES.includes(body.language)
      ? body.language
      : 'en';
    const category: HazardCategory = VALID_CATEGORIES.includes(body.category)
      ? body.category
      : 'Other Hazard';
    const severity: SeverityLevel = VALID_SEVERITIES.includes(body.severity)
      ? body.severity
      : 'Medium';

    if (description.length < 5 || description.length > 2000) {
      res.status(400).json({
        error: 'Description must be between 5 and 2000 characters.',
      });
      return;
    }

    const loc = body.location;
    if (!loc || typeof loc !== 'object') {
      res.status(400).json({ error: 'Location details are required.' });
      return;
    }

    const lat = Number(loc.lat);
    const lng = Number(loc.lng);
    const address = typeof loc.address === 'string' ? loc.address.trim() : '';
    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lng) ||
      lat < -90 ||
      lat > 90 ||
      lng < -180 ||
      lng > 180
    ) {
      res.status(400).json({ error: 'Valid GPS coordinates are required.' });
      return;
    }
    if (address.length < 3 || address.length > 300) {
      res.status(400).json({
        error: 'Location address or landmark must be between 3 and 300 characters.',
      });
      return;
    }

    let safeImageUrl: string | undefined;
    if (typeof body.imageUrl === 'string' && body.imageUrl.trim().length > 0) {
      const trimmedImg = body.imageUrl.trim();
      const isAllowedLocalAsset = trimmedImg.startsWith('/src/assets/images/');
      const isAllowedDataUri = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(
        trimmedImg
      );
      if (isAllowedLocalAsset || (isAllowedDataUri && trimmedImg.length <= 6_000_000)) {
        safeImageUrl = trimmedImg;
      } else {
        res.status(400).json({
          error: 'Invalid or oversized image format. Use JPEG, PNG, or WebP under 4 MB.',
        });
        return;
      }
    }

    const db = loadDatabase();
    const id = generateComplaintId(db);
    const nearest = findNearestHospital(lat, lng, db.hospitals);
    const risk = computeAmbulanceRisk(severity, nearest.distanceKm);
    const now = new Date().toISOString();

    const complaint: ComplaintRecord = {
      id,
      reporterName,
      reporterRole,
      language,
      description,
      voiceTranscript:
        typeof body.voiceTranscript === 'string'
          ? body.voiceTranscript.trim().slice(0, 2000)
          : undefined,
      category,
      severity,
      imageUrl: safeImageUrl,
      location: {
        lat: Number(lat.toFixed(6)),
        lng: Number(lng.toFixed(6)),
        address,
        source: loc.source === 'gps' ? 'gps' : 'manual',
        accuracyMeters: Number.isFinite(Number(loc.accuracyMeters))
          ? Math.round(Number(loc.accuracyMeters))
          : undefined,
      },
      visionAnalysis:
        body.visionAnalysis && typeof body.visionAnalysis === 'object'
          ? (body.visionAnalysis as VisionAnalysisResult)
          : null,
      nearestHospitalId: nearest.hospital.id,
      nearestHospitalName: nearest.hospital.name,
      distanceToHospitalKm: nearest.distanceKm,
      ambulanceAccessRisk: risk.risk,
      ambulanceImpactNote: risk.note,
      status: 'Submitted',
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };

    db.complaints.unshift(complaint);
    db.roadHazards.unshift({
      id: `HAZ-${id}`,
      complaintId: id,
      category,
      severity,
      lat: complaint.location.lat,
      lng: complaint.location.lng,
      address,
      nearestHospitalId: nearest.hospital.id,
      nearestHospitalName: nearest.hospital.name,
      distanceToHospitalKm: nearest.distanceKm,
      ambulanceAccessRisk: risk.risk,
      status: 'Submitted',
      updatedAt: now,
    });
    db.adminUpdates.unshift({
      id: `UPD-${id}-1`,
      complaintId: id,
      previousStatus: 'Submitted',
      newStatus: 'Submitted',
      note: 'Complaint registered by citizen and queued for municipal verification.',
      updatedBy: 'AI RoadCare Intake',
      updatedAt: now,
    });

    saveDatabase(db);
    res.status(201).json({ complaint });
  });

  app.post('/api/complaints/hydrate', (req, res) => {
    const list = Array.isArray(req.body?.complaints) ? req.body.complaints : [];
    const db = loadDatabase();
    let added = 0;

    for (const item of list.slice(0, 50)) {
      if (!item || typeof item !== 'object') continue;
      const id = typeof item.id === 'string' ? item.id.trim().toUpperCase() : '';
      if (!/^RC-\d{4}-\d{4}$/.test(id)) continue;
      if (db.complaints.some((c) => c.id.toUpperCase() === id)) continue;

      const lat = Number(item.location?.lat);
      const lng = Number(item.location?.lng);
      const address =
        typeof item.location?.address === 'string'
          ? item.location.address.trim()
          : '';
      const description =
        typeof item.description === 'string' ? item.description.trim() : '';
      if (
        !Number.isFinite(lat) ||
        !Number.isFinite(lng) ||
        lat < -90 ||
        lat > 90 ||
        lng < -180 ||
        lng > 180 ||
        address.length < 3 ||
        description.length < 5
      ) {
        continue;
      }

      const category: HazardCategory = VALID_CATEGORIES.includes(item.category)
        ? item.category
        : 'Other Hazard';
      const severity: SeverityLevel = VALID_SEVERITIES.includes(item.severity)
        ? item.severity
        : 'Medium';
      const status = normalizeStatus(String(item.status || 'Submitted'));
      const nearest = findNearestHospital(lat, lng, db.hospitals);
      const risk = computeAmbulanceRisk(severity, nearest.distanceKm);

      const restored: ComplaintRecord = {
        id,
        reporterName:
          typeof item.reporterName === 'string'
            ? item.reporterName.slice(0, 80)
            : 'Citizen Reporter',
        reporterRole:
          item.reporterRole === 'Ambulance Coordinator' ||
          item.reporterRole === 'Hospital Staff'
            ? item.reporterRole
            : 'Citizen',
        language: VALID_LANGUAGES.includes(item.language) ? item.language : 'en',
        description: description.slice(0, 2000),
        voiceTranscript:
          typeof item.voiceTranscript === 'string'
            ? item.voiceTranscript.slice(0, 2000)
            : undefined,
        category,
        severity,
        imageUrl:
          typeof item.imageUrl === 'string' &&
          (item.imageUrl.startsWith('/src/assets/images/') ||
            /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(
              item.imageUrl
            ))
            ? item.imageUrl
            : undefined,
        location: {
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          address: address.slice(0, 300),
          source: item.location?.source === 'gps' ? 'gps' : 'manual',
          accuracyMeters: Number.isFinite(Number(item.location?.accuracyMeters))
            ? Math.round(Number(item.location.accuracyMeters))
            : undefined,
        },
        visionAnalysis:
          item.visionAnalysis && typeof item.visionAnalysis === 'object'
            ? (item.visionAnalysis as VisionAnalysisResult)
            : null,
        nearestHospitalId: nearest.hospital.id,
        nearestHospitalName: nearest.hospital.name,
        distanceToHospitalKm: nearest.distanceKm,
        ambulanceAccessRisk: risk.risk,
        ambulanceImpactNote: risk.note,
        status,
        isDemo: false,
        createdAt:
          typeof item.createdAt === 'string'
            ? item.createdAt
            : new Date().toISOString(),
        updatedAt:
          typeof item.updatedAt === 'string'
            ? item.updatedAt
            : new Date().toISOString(),
      };

      db.complaints.push(restored);
      db.roadHazards.push({
        id: `HAZ-${id}`,
        complaintId: id,
        category,
        severity,
        lat: restored.location.lat,
        lng: restored.location.lng,
        address: restored.location.address,
        nearestHospitalId: nearest.hospital.id,
        nearestHospitalName: nearest.hospital.name,
        distanceToHospitalKm: nearest.distanceKm,
        ambulanceAccessRisk: risk.risk,
        status,
        updatedAt: restored.updatedAt,
      });
      db.adminUpdates.push({
        id: `UPD-${id}-RESTORED`,
        complaintId: id,
        previousStatus: 'Submitted',
        newStatus: status,
        note: 'Complaint restored from browser local storage.',
        updatedBy: 'AI RoadCare Sync',
        updatedAt: restored.updatedAt,
      });
      added += 1;
    }

    if (added > 0) {
      saveDatabase(db);
    }
    res.json({ restored: added });
  });

  // --- Admin Auth & Protected Endpoints ---
  app.get('/api/admin/auth-status', (_req, res) => {
    res.json(getAdminAuthStatus());
  });

  app.post('/api/admin/claim', (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 6 || passcode.length > 64) {
      res.status(400).json({
        error: 'Choose an administrator passcode between 6 and 64 characters.',
      });
      return;
    }
    const claimed = claimInitialAdminPasscode(passcode);
    if (!claimed) {
      res.status(409).json({
        error: 'Administrator passcode is already configured. Please sign in.',
      });
      return;
    }
    const token = signAdminToken('Municipal Admin');
    res.json({ token, role: 'admin' });
  });

  app.post('/api/admin/login', (req, res) => {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      res.status(400).json({ error: 'Administrator passcode is required.' });
      return;
    }
    if (!verifyAdminPasscode(passcode)) {
      res.status(401).json({ error: 'Invalid administrator passcode.' });
      return;
    }
    const token = signAdminToken('Municipal Admin');
    res.json({ token, role: 'admin' });
  });

  app.get('/api/admin/session', requireAdmin, (req: AuthenticatedRequest, res) => {
    res.json({ authenticated: true, adminUser: req.adminUser });
  });

  app.patch(
    '/api/complaints/:id/status',
    requireAdmin,
    (req: AuthenticatedRequest, res) => {
      const targetId = String(req.params.id || '').trim().toUpperCase();
      const rawStatus = String(req.body?.status || '');
      const newStatus = normalizeStatus(rawStatus);
      const note =
        typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 600) : '';

      if (
        rawStatus !== 'Assigned' &&
        !VALID_STATUSES.includes(rawStatus as ComplaintStatus)
      ) {
        res.status(400).json({ error: 'Invalid status value.' });
        return;
      }

      const db = loadDatabase();
      const idx = db.complaints.findIndex(
        (c) => c.id.toUpperCase() === targetId
      );
      if (idx === -1) {
        res.status(404).json({ error: 'Complaint not found.' });
        return;
      }

      const current = db.complaints[idx];
      const previousStatus = current.status;
      const now = new Date().toISOString();

      db.complaints[idx] = {
        ...current,
        status: newStatus,
        updatedAt: now,
      };

      const hazIdx = db.roadHazards.findIndex(
        (h) => h.complaintId.toUpperCase() === targetId
      );
      if (hazIdx !== -1) {
        db.roadHazards[hazIdx] = {
          ...db.roadHazards[hazIdx],
          status: newStatus,
          updatedAt: now,
        };
      }

      const updateRecord = {
        id: `UPD-${current.id}-${Date.now()}`,
        complaintId: current.id,
        previousStatus,
        newStatus,
        note:
          note ||
          `Status changed from ${previousStatus} to ${newStatus} by administrator.`,
        updatedBy: req.adminUser?.sub || 'Municipal Admin',
        updatedAt: now,
      };
      db.adminUpdates.unshift(updateRecord);

      saveDatabase(db);
      res.json({ complaint: db.complaints[idx], update: updateRecord });
    }
  );

  // --- Vite / Static Frontend Serving ---
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`AI RoadCare server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AI RoadCare server:', err);
  process.exit(1);
});
