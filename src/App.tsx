import { useCallback, useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Menu,
  RotateCcw,
  Shield,
  Sparkles,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import {
  Link,
  Navigate,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import type { SystemState } from './types/relief';
import { ActionCenterHomeView } from './components/ActionCenterHomeView';
import { BootSplashOverlay } from './components/BootSplashOverlay';
import { BrainMonitorView } from './components/BrainMonitorView';
import { FiveDayPlanView } from './components/FiveDayPlanView';
import { MessageIntelligenceView } from './components/MessageIntelligenceView';
import {
  BudgetModuleView,
  FoodModuleView,
  MedicalModuleView,
  ShelterModuleView,
  TransportModuleView,
  VolunteersModuleView,
} from './components/OperationalModuleViews';
import { ReportsExportsView } from './components/ReportsExportsView';
import { ResourceOverviewView } from './components/ResourceOverviewView';
import { SplashScreen } from './components/SplashScreen';
import { StatusIndicator, type StatusValue } from './components/StatusIndicator';
import { ToastBanner, type ToastItem, type ToastVariant } from './components/ToastBanner';
import { WhyDecidedView } from './components/WhyDecidedView';
import { getRouteMeta, WORKSPACE_ROUTES } from './routes';

export default function App() {
  const location = useLocation();
  const navigate = useNavigate();

  const [showBootSplash, setShowBootSplash] = useState<boolean>(() => {
    try {
      return sessionStorage.getItem('fr_boot_shown') !== '1';
    } catch {
      return true;
    }
  });

  const [state, setState] = useState<SystemState | null>(null);
  const [dataFiles, setDataFiles] = useState<string[]>([]);
  const [apiKeyConfigured, setApiKeyConfigured] = useState<boolean | null>(null);
  const [backendConnected, setBackendConnected] = useState<boolean>(true);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback(
    (title: string, variant: ToastVariant, message?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, variant, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const dismissBootSplash = () => {
    setShowBootSplash(false);
    try {
      sessionStorage.setItem('fr_boot_shown', '1');
    } catch {
      // ignore storage errors
    }
  };

  const loadInitialData = async () => {
    try {
      const [healthRes, stateRes, filesRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/state'),
        fetch('/api/data-files'),
      ]);
      if (healthRes.ok) {
        const h = (await healthRes.json()) as {
          ok: boolean;
          apiKeyConfigured?: boolean;
        };
        setBackendConnected(Boolean(h.ok));
        setApiKeyConfigured(
          typeof h.apiKeyConfigured === 'boolean' ? h.apiKeyConfigured : null
        );
      } else {
        setBackendConnected(false);
      }
      if (stateRes.ok) {
        setState((await stateRes.json()) as SystemState);
      }
      if (filesRes.ok) {
        const f = (await filesRes.json()) as { files: string[] };
        setDataFiles(f.files || []);
      }
    } catch {
      setBackendConnected(false);
      setErrorBanner('Unable to reach FloodRelief AI backend.');
    }
  };

  useEffect(() => {
    void loadInitialData();
  }, []);

  useEffect(() => {
    if (location.pathname === '/') {
      document.title = 'FloodRelief AI — Intelligent Humanitarian Relief Coordination';
    } else {
      const meta = getRouteMeta(location.pathname);
      document.title = `${meta.label} · FloodRelief AI`;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [location.pathname]);

  const handleRunDataFile = async (filename: string): Promise<boolean> => {
    setIsProcessing(true);
    setErrorBanner(null);
    try {
      const res = await fetch('/api/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataFilename: filename }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || 'Failed to process message pack.';
        setErrorBanner(msg);
        pushToast('Ingestion Failed', 'error', msg);
        if (data.state) setState(data.state);
        return false;
      } else {
        const nextState = data as SystemState;
        setState(nextState);
        pushToast(
          'Five-Day Relief Plan Generated',
          nextState.plan?.overallStatus === 'VALID' ? 'success' : 'warning',
          `${nextState.messages.length} messages processed from ${filename}.`
        );
        return true;
      }
    } catch {
      const msg = 'Network error while executing message pack.';
      setErrorBanner(msg);
      pushToast('Network Error', 'error', msg);
      return false;
    } finally {
      setIsProcessing(false);
    }
  };

  const handleProcessRawText = async (
    rawText: string,
    filename: string
  ): Promise<boolean> => {
    setIsProcessing(true);
    setErrorBanner(null);
    try {
      const res = await fetch('/api/ingest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rawText, filename }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || 'Failed to process uploaded message pack.';
        setErrorBanner(msg);
        pushToast('Upload Failed', 'error', msg);
        if (data.state) setState(data.state);
        return false;
      } else {
        const nextState = data as SystemState;
        setState(nextState);
        pushToast(
          'Message Pack Processed',
          nextState.plan?.overallStatus === 'VALID' ? 'success' : 'warning',
          `${nextState.messages.length} messages ingested from ${filename}.`
        );
        return true;
      }
    } catch {
      const msg = 'Network error while uploading message pack.';
      setErrorBanner(msg);
      pushToast('Network Error', 'error', msg);
      return false;
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSubmitLiveMessage = async (messageText: string) => {
    setIsProcessing(true);
    setErrorBanner(null);
    try {
      const res = await fetch('/api/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messageText }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || 'Failed to apply live update.';
        setErrorBanner(msg);
        pushToast('Live Update Error', 'error', msg);
      } else {
        const nextState = data.state as SystemState;
        setState(nextState);
        const latestUpdate = nextState.updates[nextState.updates.length - 1];
        if (latestUpdate?.status === 'rejected') {
          pushToast(
            'Unsafe Proposal Rejected',
            'warning',
            `${latestUpdate.statusReason} Previous valid plan preserved.`
          );
        } else if (latestUpdate?.status === 'applied') {
          pushToast(
            'Live Update Applied',
            'success',
            latestUpdate.detectedChanges[0] || 'Operational plan recalculated.'
          );
        } else if (latestUpdate) {
          pushToast(
            `Update ${latestUpdate.status.toUpperCase()}`,
            'info',
            latestUpdate.statusReason
          );
        }
      }
    } catch {
      const msg = 'Network error while submitting live update.';
      setErrorBanner(msg);
      pushToast('Network Error', 'error', msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReset = async () => {
    setIsProcessing(true);
    setErrorBanner(null);
    try {
      const res = await fetch('/api/reset', { method: 'POST' });
      if (res.ok) {
        setState((await res.json()) as SystemState);
        pushToast('Session Reset', 'info', 'Active operational plan cleared.');
      }
    } finally {
      setIsProcessing(false);
    }
  };

  const planBadgeStatus: StatusValue = !state?.plan
    ? 'STANDBY'
    : state.plan.overallStatus === 'VALID'
      ? 'VALID PLAN'
      : state.plan.overallStatus === 'REJECTED'
        ? 'INVALID PLAN'
        : state.plan.overallStatus;

  const isSplashRoute = location.pathname === '/';

  // Splash Launch Route ("/")
  if (isSplashRoute) {
    return (
      <>
        <BootSplashOverlay visible={showBootSplash} onComplete={dismissBootSplash} />
        <ToastBanner toasts={toasts} onDismiss={dismissToast} />
        <SplashScreen
          state={state}
          dataFiles={dataFiles}
          isProcessing={isProcessing}
          backendConnected={backendConnected}
          apiKeyConfigured={apiKeyConfigured}
          onEnterWorkspace={() => navigate('/command')}
          onRunSampleAndEnter={async () => {
            const ok = await handleRunDataFile('sample_pack.txt');
            if (ok) {
              navigate('/command');
            }
          }}
          onUploadAndEnter={async (rawText, filename) => {
            const ok = await handleProcessRawText(rawText, filename);
            if (ok) {
              navigate('/command');
            }
          }}
        />
      </>
    );
  }

  const currentRouteIdx = WORKSPACE_ROUTES.findIndex(
    (r) => r.path === location.pathname
  );
  const activeRouteMeta =
    currentRouteIdx >= 0 ? WORKSPACE_ROUTES[currentRouteIdx] : WORKSPACE_ROUTES[0];
  const prevRoute = currentRouteIdx > 0 ? WORKSPACE_ROUTES[currentRouteIdx - 1] : null;
  const nextRoute =
    currentRouteIdx >= 0 && currentRouteIdx < WORKSPACE_ROUTES.length - 1
      ? WORKSPACE_ROUTES[currentRouteIdx + 1]
      : null;

  const renderNavSection = (
    title: string | null,
    section: 'core' | 'modules' | 'audit',
    onSelectClose?: () => void
  ) => {
    const items = WORKSPACE_ROUTES.filter((i) => i.section === section);
    return (
      <div className="space-y-0.5">
        {title && (
          <div className="px-3 pt-3 pb-1 text-[10px] font-bold uppercase tracking-[0.12em] text-[#FFFFFF]/45">
            {title}
          </div>
        )}
        {items.map((item) => {
          const Icon = item.icon;
          const count =
            item.path === '/messages' && state && state.messages.length > 0
              ? state.messages.length
              : item.path === '/decisions' && state?.plan && state.rejectedProposals.length > 0
                ? `${state.rejectedProposals.length}!`
                : item.path === '/trace' && state && state.traces.length > 0
                  ? state.traces.length
                  : null;

          return (
            <NavLink
              key={item.path}
              to={item.path}
              onClick={() => onSelectClose?.()}
              className={({ isActive }) =>
                `w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-[#00AFA0] text-[#172638]'
                    : 'text-[#FFFFFF]/85 hover:bg-[#263B50] hover:text-[#FFFFFF]'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <span className="flex items-center gap-2.5 whitespace-nowrap truncate">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        isActive ? 'text-[#172638]' : 'text-[#00AFA0]/85'
                      }`}
                    />
                    <span>{item.label}</span>
                  </span>
                  {count !== null && (
                    <span
                      className={`font-mono text-[11px] px-1.5 py-0.5 rounded tabular-nums ${
                        isActive
                          ? 'bg-[#172638]/15 text-[#172638] font-bold'
                          : 'bg-[#263B50] text-[#FFFFFF]/90'
                      }`}
                    >
                      {count}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    );
  };

  const renderSidebarContent = (onSelectClose?: () => void) => (
    <>
      <div className="px-5 py-5 border-b border-[#FFFFFF]/12">
        <Link
          to="/"
          onClick={() => onSelectClose?.()}
          className="flex items-center gap-3 group"
          title="Return to Welcome Screen"
        >
          <div className="w-9 h-9 rounded-xl bg-[#00AFA0] text-[#172638] flex items-center justify-center shrink-0">
            <Shield className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-sm font-extrabold tracking-tight text-[#FFFFFF] whitespace-nowrap group-hover:text-[#00AFA0] transition-colors">
              FLOODRELIEF AI
            </div>
            <div className="text-[10px] font-bold tracking-[0.06em] text-[#00AFA0] leading-tight">
              Humanitarian Coordination
            </div>
          </div>
        </Link>
      </div>

      <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
        {renderNavSection(null, 'core', onSelectClose)}
        {renderNavSection('Planning Modules', 'modules', onSelectClose)}
        {renderNavSection('Intelligence & Audit', 'audit', onSelectClose)}
      </nav>

      <div className="p-4 border-t border-[#FFFFFF]/12 space-y-2.5 text-xs text-[#FFFFFF]/80">
        <div className="flex justify-between items-center">
          <span>Provider Tokens</span>
          <span className="font-mono font-bold tabular-nums text-[#00AFA0]">
            {state?.tokenSummary.grandTotal.totalTokens !== null &&
            state?.tokenSummary.grandTotal.totalTokens !== undefined
              ? state.tokenSummary.grandTotal.totalTokens.toLocaleString()
              : 'N/A'}
          </span>
        </div>

        <Link
          to="/"
          onClick={() => onSelectClose?.()}
          className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#263B50] hover:bg-[#314A63] text-[#FFFFFF] text-xs font-semibold transition-colors"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#00AFA0]" />
          <span>Welcome Screen</span>
        </Link>

        {state?.plan && (
          <button
            onClick={() => void handleReset()}
            disabled={isProcessing}
            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-[#263B50]/70 hover:bg-[#E65353]/25 border border-[#FFFFFF]/10 text-[#FFFFFF] text-xs font-semibold transition-colors disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Session</span>
          </button>
        )}
      </div>
    </>
  );

  return (
    <>
      <BootSplashOverlay visible={showBootSplash} onComplete={dismissBootSplash} />
      <ToastBanner toasts={toasts} onDismiss={dismissToast} />

      <div className="min-h-screen flex bg-[#F3F6F9] text-[#172638]">
        {/* Desktop Navy Sidebar */}
        <aside className="hidden lg:flex lg:flex-col lg:w-64 bg-[#172638] text-[#FFFFFF] shrink-0 sticky top-0 h-screen border-r border-[#263B50]">
          {renderSidebarContent()}
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div
              className="fixed inset-0 bg-[#172638]/60 backdrop-blur-xs"
              onClick={() => setMobileMenuOpen(false)}
            />
            <aside className="relative w-64 bg-[#172638] text-[#FFFFFF] flex flex-col z-50">
              <div className="px-4 py-3 border-b border-[#FFFFFF]/12 flex justify-end">
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1 text-[#FFFFFF]/80 hover:text-[#00AFA0]"
                  aria-label="Close navigation"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              {renderSidebarContent(() => setMobileMenuOpen(false))}
            </aside>
          </div>
        )}

        {/* Main Workspace */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="bg-[#FFFFFF]/95 backdrop-blur-sm border-b border-[#172638]/12 px-5 lg:px-7 py-3.5 flex flex-wrap items-center justify-between gap-4 sticky top-0 z-30">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-2 rounded-lg bg-[#F3F6F9] border border-[#172638]/15 text-[#172638]"
                aria-label="Open navigation"
              >
                <Menu className="w-4 h-4" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#263B50]">
                  <Link to="/command" className="hover:text-[#007B70] transition-colors">
                    Relief Command
                  </Link>
                  {activeRouteMeta.path !== '/command' && (
                    <>
                      <ChevronRight className="w-3.5 h-3.5 text-[#263B50]/60" />
                      <span className="text-[#172638] font-extrabold truncate">
                        {activeRouteMeta.pageTitle}
                      </span>
                    </>
                  )}
                </div>
                <div className="text-[11px] text-[#263B50]/80 flex flex-wrap items-center gap-2 mt-0.5">
                  <span className="font-semibold text-[#172638]">
                    {state?.sourceFilename || 'No message pack loaded'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{state?.plan?.operationWindow || 'Dates unscheduled'}</span>
                  <span aria-hidden="true">·</span>
                  <span
                    className={
                      backendConnected && apiKeyConfigured !== false
                        ? 'text-[#17684E] font-semibold'
                        : 'text-[#B42828] font-semibold'
                    }
                  >
                    {!backendConnected
                      ? 'Backend Offline'
                      : apiKeyConfigured === false
                        ? 'API Key Missing'
                        : 'System Ready'}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono font-semibold text-[#007B70]">
                    {state?.modelName || 'gemini-3.1-flash-lite'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3 shrink-0">
              {isProcessing && (
                <span className="text-xs font-mono font-bold text-[#C86414]">Processing...</span>
              )}
              <StatusIndicator status={planBadgeStatus} />
            </div>
          </header>

          <main className="flex-1 p-5 lg:p-7 max-w-[1400px] w-full mx-auto flex flex-col justify-between gap-6">
            <div className="space-y-6">
              {errorBanner && (
                <div className="p-4 rounded-xl bg-[#E65353]/12 border border-[#E65353]/35 text-xs text-[#B42828] flex items-center justify-between gap-4">
                  <span>{errorBanner}</span>
                  <button
                    onClick={() => setErrorBanner(null)}
                    className="font-bold underline shrink-0"
                  >
                    Dismiss
                  </button>
                </div>
              )}

              {!state ? (
                <div className="space-y-4">
                  <div className="bg-[#FFFFFF] border border-[#172638]/12 rounded-2xl p-6 space-y-4">
                    <div className="h-6 w-64 bg-[#E7EEF5] rounded-lg" />
                    <div className="h-4 w-96 max-w-full bg-[#F3F6F9] rounded-lg" />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2">
                      <div className="h-24 bg-[#F3F6F9] rounded-xl" />
                      <div className="h-24 bg-[#F3F6F9] rounded-xl" />
                      <div className="h-24 bg-[#F3F6F9] rounded-xl" />
                    </div>
                  </div>
                </div>
              ) : (
                <motion.div
                  key={location.pathname}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                >
                  <Routes>
                    <Route
                      path="/command"
                      element={
                        <ActionCenterHomeView
                          state={state}
                          dataFiles={dataFiles}
                          isProcessing={isProcessing}
                          apiKeyConfigured={apiKeyConfigured}
                          onRunDataFile={async (f) => {
                            await handleRunDataFile(f);
                          }}
                          onProcessRawText={async (txt, f) => {
                            await handleProcessRawText(txt, f);
                          }}
                          onSubmitLiveMessage={handleSubmitLiveMessage}
                          onNavigate={(path) => navigate(path)}
                        />
                      }
                    />
                    <Route path="/five-day-plan" element={<FiveDayPlanView state={state} />} />
                    <Route path="/resources" element={<ResourceOverviewView state={state} />} />
                    <Route path="/decisions" element={<WhyDecidedView state={state} />} />
                    <Route path="/shelter" element={<ShelterModuleView state={state} />} />
                    <Route path="/food" element={<FoodModuleView state={state} />} />
                    <Route path="/transport" element={<TransportModuleView state={state} />} />
                    <Route path="/medical" element={<MedicalModuleView state={state} />} />
                    <Route path="/budget" element={<BudgetModuleView state={state} />} />
                    <Route path="/volunteers" element={<VolunteersModuleView state={state} />} />
                    <Route
                      path="/messages"
                      element={
                        <MessageIntelligenceView
                          state={state}
                          isProcessing={isProcessing}
                          onSubmitLiveMessage={handleSubmitLiveMessage}
                        />
                      }
                    />
                    <Route path="/trace" element={<BrainMonitorView state={state} />} />
                    <Route path="/exports" element={<ReportsExportsView state={state} />} />
                    <Route path="*" element={<Navigate to="/command" replace />} />
                  </Routes>
                </motion.div>
              )}
            </div>

            {/* Multi-Page Sequential Navigator Footer */}
            <footer className="pt-4 border-t border-[#172638]/12 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div>
                {prevRoute ? (
                  <Link
                    to={prevRoute.path}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#FFFFFF] hover:bg-[#E7EEF5] border border-[#172638]/15 font-semibold text-[#172638] transition-colors whitespace-nowrap"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Previous: {prevRoute.label}</span>
                  </Link>
                ) : (
                  <Link
                    to="/"
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#FFFFFF] hover:bg-[#E7EEF5] border border-[#172638]/15 font-semibold text-[#263B50] transition-colors whitespace-nowrap"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Welcome Screen</span>
                  </Link>
                )}
              </div>

              <div className="font-mono text-[11px] text-[#263B50]/80 tabular-nums">
                Page {Math.max(1, currentRouteIdx + 1)} of {WORKSPACE_ROUTES.length}
              </div>

              <div>
                {nextRoute && (
                  <Link
                    to={nextRoute.path}
                    className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#172638] hover:bg-[#263B50] text-[#FFFFFF] font-semibold transition-colors whitespace-nowrap"
                  >
                    <span>Next: {nextRoute.label}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#00AFA0]" />
                  </Link>
                )}
              </div>
            </footer>
          </main>
        </div>
      </div>
    </>
  );
}
