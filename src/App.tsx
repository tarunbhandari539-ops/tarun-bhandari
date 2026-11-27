import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Camera,
  FilePlus2,
  Home,
  Hospital,
  Menu,
  Mic,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { AdminDashboardView } from './components/AdminDashboardView';
import { HealthcareMapView } from './components/HealthcareMapView';
import { HomeView } from './components/HomeView';
import { ReportHazardView } from './components/ReportHazardView';
import { TrackComplaintView } from './components/TrackComplaintView';
import { VisionDetectionView } from './components/VisionDetectionView';
import { VoiceAssistantView } from './components/VoiceAssistantView';
import { INITIAL_REPORT_DRAFT, type ReportDraft } from './draft';
import { LANGUAGE_OPTIONS, UI_STRINGS } from './i18n/translations';
import type {
  AdminUpdateRecord,
  AppPage,
  ComplaintRecord,
  HospitalRecord,
  SupportedLanguage,
  VoiceExtractionResult,
} from './types';
import {
  appendLocalComplaintUpdate,
  computeSummaryFromComplaints,
  loadLocalStore,
  mergeServerAndLocalComplaints,
  saveLocalComplaints,
} from './utils/localStore';
import { speakAloud } from './utils/speech';

export default function App() {
  const [activePage, setActivePage] = useState<AppPage>('home');
  const [language, setLanguage] = useState<SupportedLanguage>('en');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [complaints, setComplaints] = useState<ComplaintRecord[]>(() => {
    return loadLocalStore().complaints;
  });
  const [hospitals, setHospitals] = useState<HospitalRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [dataError, setDataError] = useState<string | null>(null);

  const [draft, setDraft] = useState<ReportDraft>(INITIAL_REPORT_DRAFT);
  const [trackedComplaintId, setTrackedComplaintId] = useState<string | null>(
    null
  );
  const [adminToken, setAdminToken] = useState<string | null>(null);

  const strings = UI_STRINGS[language];

  // Live summary derived reactively from complaints so every dashboard metric updates automatically
  const summary = useMemo(
    () => computeSummaryFromComplaints(complaints),
    [complaints]
  );

  const loadAppData = useCallback(async () => {
    try {
      setDataError(null);
      const [compRes, hospRes] = await Promise.all([
        fetch('/api/complaints'),
        fetch('/api/hospitals'),
      ]);
      if (!compRes.ok || !hospRes.ok) {
        throw new Error('Unable to load road hazard records from the server.');
      }
      const compData = await compRes.json();
      const hospData = await hospRes.json();

      const serverComplaints = (compData.complaints || []) as ComplaintRecord[];
      const localStore = loadLocalStore();
      const { merged, localOnly } = mergeServerAndLocalComplaints(
        serverComplaints,
        localStore.complaints
      );

      // Re-hydrate any locally-persisted citizen complaints if the server restarted fresh
      if (localOnly.length > 0) {
        void fetch('/api/complaints/hydrate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ complaints: localOnly }),
        }).catch(() => {
          // ignore sync failure
        });
      }

      setComplaints(merged);
      saveLocalComplaints(merged);
      setHospitals(hospData.hospitals || []);
    } catch (err) {
      const localStore = loadLocalStore();
      if (localStore.complaints.length > 0) {
        setComplaints(localStore.complaints);
        setDataError(
          'Server unreachable right now — displaying saved LocalStorage records.'
        );
      } else {
        setDataError(
          err instanceof Error ? err.message : 'Unable to load dashboard data.'
        );
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAppData();
  }, [loadAppData]);

  const updateDraft = useCallback((patch: Partial<ReportDraft>) => {
    setDraft((prev) => ({ ...prev, ...patch }));
  }, []);

  const resetDraft = useCallback(() => {
    setDraft({ ...INITIAL_REPORT_DRAFT, language });
  }, [language]);

  const handleChangeLanguage = (lang: SupportedLanguage) => {
    setLanguage(lang);
    setDraft((prev) => ({ ...prev, language: lang }));
  };

  const handleNavigate = (page: AppPage) => {
    setActivePage(page);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickVoiceFromHome = async (transcript: string) => {
    const res = await fetch('/api/ai/analyze-voice', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        transcript,
        language,
        history: [],
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      updateDraft({
        language,
        voiceTranscript: transcript,
        description: transcript,
      });
      handleNavigate('voice');
      throw new Error(data.error || 'Voice AI failed');
    }

    const extraction = data as VoiceExtractionResult;
    const patch: Partial<ReportDraft> = {
      language,
      voiceTranscript: transcript,
      description: extraction.summary || transcript,
    };
    if (extraction.hazardType && extraction.hazardType !== 'Unknown') {
      patch.category = extraction.hazardType;
    }
    if (extraction.severity && extraction.severity !== 'Unknown') {
      patch.severity = extraction.severity;
    }
    if (extraction.locationText) {
      patch.address = extraction.locationText;
    }
    if (extraction.suggestedCoordinates) {
      patch.lat = extraction.suggestedCoordinates.lat;
      patch.lng = extraction.suggestedCoordinates.lng;
      if (!patch.address) {
        patch.address = extraction.suggestedCoordinates.matchedLandmark;
      }
    }
    updateDraft(patch);

    const reply =
      extraction.isComplete || !extraction.followUpQuestion
        ? extraction.assistantReply
        : extraction.followUpQuestion;
    if (reply) {
      speakAloud(reply, language);
    }

    handleNavigate('voice');
  };

  const handleTrackComplaint = (complaintId: string) => {
    setTrackedComplaintId(complaintId);
    handleNavigate('track');
  };

  const handleComplaintCreated = (created: ComplaintRecord) => {
    setComplaints((prev) => {
      const next = [created, ...prev.filter((c) => c.id !== created.id)];
      saveLocalComplaints(next);
      return next;
    });
    appendLocalComplaintUpdate(created.id, {
      id: `UPD-${created.id}-1`,
      complaintId: created.id,
      previousStatus: 'Submitted',
      newStatus: 'Submitted',
      note: 'Complaint registered by citizen and queued for municipal verification.',
      updatedBy: 'AI RoadCare Intake',
      updatedAt: created.createdAt,
    });
  };

  const handleStatusUpdated = (
    updatedComplaint: ComplaintRecord,
    updateRecord: AdminUpdateRecord
  ) => {
    setComplaints((prev) => {
      const next = prev.map((c) =>
        c.id === updatedComplaint.id ? updatedComplaint : c
      );
      saveLocalComplaints(next);
      return next;
    });
    appendLocalComplaintUpdate(updatedComplaint.id, updateRecord);
  };

  const navItems: Array<{
    id: AppPage;
    label: string;
    icon: typeof Home;
  }> = [
    { id: 'home', label: strings.navHome, icon: Home },
    { id: 'voice', label: strings.navVoice, icon: Mic },
    { id: 'report', label: strings.navReport, icon: FilePlus2 },
    { id: 'vision', label: strings.navVision, icon: Camera },
    { id: 'healthcare', label: strings.navHealthcare, icon: Hospital },
    { id: 'track', label: strings.navTrack, icon: Search },
    { id: 'admin', label: strings.navAdmin, icon: ShieldCheck },
  ];

  const activeNavLabel =
    navItems.find((item) => item.id === activePage)?.label || strings.navHome;

  return (
    <div className="min-h-screen bg-slate-50/70 text-slate-900 flex">
      {/* Desktop Sidebar Navigation (248px) */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex h-16 items-center gap-2.5 border-b border-slate-200 px-6">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#0F2942] text-white font-bold text-sm">
            RC
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-[#0F2942] whitespace-nowrap">
            {strings.brandName}
          </span>
        </div>

        <nav
          aria-label="Primary navigation"
          className="flex-1 space-y-1 px-3 py-5"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                className={`flex w-full min-h-[42px] items-center gap-3 rounded-lg px-3.5 py-2 text-left text-sm font-medium transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-[#0F2942] text-white'
                    : 'text-slate-700 hover:bg-slate-100 hover:text-[#0F2942]'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-teal-300' : 'text-slate-500'
                  }`}
                  aria-hidden="true"
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-200 p-4 text-xs text-slate-500">
          <p className="font-semibold text-[#0F2942]">Build for Bharat</p>
          <p className="mt-1 leading-relaxed">
            Server persistence + LocalStorage sync active with OpenStreetMap.
          </p>
        </div>
      </aside>

      {/* Mobile Slide-Over Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative flex w-72 max-w-[85vw] flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between border-b border-slate-200 px-5">
              <span className="font-display text-lg font-bold text-[#0F2942]">
                {strings.brandName}
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-2 text-slate-600 hover:bg-slate-100"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>
            <nav className="flex-1 space-y-1 p-3">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleNavigate(item.id)}
                    className={`flex w-full min-h-[44px] items-center gap-3 rounded-lg px-3.5 py-2.5 text-left text-sm font-medium ${
                      isActive
                        ? 'bg-[#0F2942] text-white'
                        : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Top Header */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-slate-200 bg-white/95 px-4 backdrop-blur sm:px-6 lg:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-slate-700 lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-[#0F2942]">
                {activeNavLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <div
              role="group"
              aria-label="Select language"
              className="flex items-center rounded-lg bg-slate-100 p-1"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.code}
                  type="button"
                  onClick={() => handleChangeLanguage(opt.code)}
                  className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    language === opt.code
                      ? 'bg-white text-[#0F2942] shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {opt.nativeLabel}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => handleNavigate('report')}
              className="hidden sm:inline-flex min-h-[38px] items-center rounded-lg bg-[#0D9488] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#0b7a6f] whitespace-nowrap shrink-0"
            >
              {strings.ctaReport}
            </button>
          </div>
        </header>

        {/* Active Page Viewport */}
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          {dataError && (
            <div className="mb-6 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900">
              {dataError}
            </div>
          )}

          {activePage === 'home' && (
            <HomeView
              language={language}
              summary={summary}
              complaints={complaints}
              hospitals={hospitals}
              loading={loading}
              onNavigate={handleNavigate}
              onQuickVoiceSubmit={handleQuickVoiceFromHome}
              onSelectComplaintToTrack={handleTrackComplaint}
            />
          )}

          {activePage === 'voice' && (
            <VoiceAssistantView
              language={language}
              onChangeLanguage={handleChangeLanguage}
              draft={draft}
              onUpdateDraft={updateDraft}
              onNavigate={handleNavigate}
            />
          )}

          {activePage === 'vision' && (
            <VisionDetectionView
              language={language}
              draft={draft}
              onUpdateDraft={updateDraft}
              onNavigate={handleNavigate}
            />
          )}

          {activePage === 'report' && (
            <ReportHazardView
              draft={draft}
              onUpdateDraft={updateDraft}
              onResetDraft={resetDraft}
              hospitals={hospitals}
              complaints={complaints}
              onComplaintCreated={handleComplaintCreated}
              onNavigate={handleNavigate}
              onTrackComplaint={handleTrackComplaint}
            />
          )}

          {activePage === 'healthcare' && (
            <HealthcareMapView
              hospitals={hospitals}
              complaints={complaints}
              summary={summary}
              loading={loading}
              onTrackComplaint={handleTrackComplaint}
            />
          )}

          {activePage === 'track' && (
            <TrackComplaintView
              initialComplaintId={trackedComplaintId}
              recentComplaints={complaints}
              hospitals={hospitals}
            />
          )}

          {activePage === 'admin' && (
            <AdminDashboardView
              adminToken={adminToken}
              onSetAdminToken={setAdminToken}
              summary={summary}
              complaints={complaints}
              hospitals={hospitals}
              onRefreshData={loadAppData}
              onStatusUpdated={handleStatusUpdated}
            />
          )}
        </main>

        {/* Clean Safety Footer */}
        <footer className="border-t border-slate-200 bg-white px-4 py-4 sm:px-6 lg:px-8">
          <div className="mx-auto flex max-w-6xl flex-col justify-between gap-2 text-xs text-slate-500 sm:flex-row sm:items-center">
            <p className="max-w-3xl">{strings.disclaimerBanner}</p>
            <p className="shrink-0 font-medium text-slate-600">
              AI RoadCare · Civic Road &amp; Ambulance Access
            </p>
          </div>
        </footer>
      </div>
    </div>
  );
}
