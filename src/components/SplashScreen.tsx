import { useRef, useState } from 'react';
import { ArrowRight, FileText, Play, Shield, Upload } from 'lucide-react';
import { motion } from 'motion/react';
import type { SystemState } from '../types/relief';

interface SplashScreenProps {
  state: SystemState | null;
  dataFiles: string[];
  isProcessing: boolean;
  backendConnected: boolean;
  apiKeyConfigured: boolean | null;
  onEnterWorkspace: () => void;
  onRunSampleAndEnter: () => Promise<void>;
  onUploadAndEnter: (rawText: string, filename: string) => Promise<void>;
}

const SPLASH_IMAGE_PATH = '/src/assets/images/splash_relief_operations_1796369420748.jpg';

export function SplashScreen({
  state,
  dataFiles,
  isProcessing,
  backendConnected,
  apiKeyConfigured,
  onEnterWorkspace,
  onRunSampleAndEnter,
  onUploadAndEnter,
}: SplashScreenProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [imageError, setImageError] = useState(false);

  const handleFileChange = async (file: File) => {
    const text = await file.text();
    if (!text.trim()) return;
    await onUploadAndEnter(text, file.name);
  };

  return (
    <div className="min-h-screen bg-[#F3F6F9] text-[#172638] flex flex-col">
      {/* Clean Three-Zone Top Bar */}
      <header className="w-full bg-[#172638] text-[#FFFFFF] border-b border-[#263B50]">
        <div className="w-full max-w-[1320px] mx-auto px-6 lg:px-10 py-4 flex items-center justify-between gap-8">
          <div className="flex items-center gap-3 whitespace-nowrap shrink-0">
            <div className="w-9 h-9 rounded-xl bg-[#00AFA0] text-[#172638] flex items-center justify-center">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <div className="font-display text-sm font-extrabold tracking-tight text-[#FFFFFF]">
                FLOODRELIEF AI
              </div>
              <div className="text-[10px] font-semibold tracking-wider uppercase text-[#00AFA0]">
                Intelligent Humanitarian Relief Coordination
              </div>
            </div>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-semibold text-[#FFFFFF]/80">
            <button
              type="button"
              onClick={onEnterWorkspace}
              className="hover:text-[#00AFA0] transition-colors whitespace-nowrap shrink-0"
            >
              Operations Center
            </button>
            <span className="text-[#FFFFFF]/25" aria-hidden="true">
              ·
            </span>
            <span
              className={`whitespace-nowrap shrink-0 ${
                !backendConnected || apiKeyConfigured === false
                  ? 'text-[#FF9B45]'
                  : 'text-[#9EEAD0]'
              }`}
            >
              {!backendConnected
                ? 'Backend Offline'
                : apiKeyConfigured === false
                  ? 'API Key Needed'
                  : 'System Ready'}
            </span>
          </nav>

          <button
            type="button"
            onClick={onEnterWorkspace}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#00AFA0] hover:bg-[#00C4B3] text-[#172638] text-xs font-extrabold transition-colors whitespace-nowrap shrink-0"
          >
            <span>{state?.plan ? 'Resume Plan' : 'Open Workspace'}</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* Main Split Hero */}
      <main className="flex-1 w-full max-w-[1320px] mx-auto px-6 lg:px-10 py-10 lg:py-14 flex flex-col justify-between gap-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          {/* Left Editorial Column */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex flex-col justify-center space-y-6"
          >
            <div className="space-y-3">
              <div className="text-xs font-bold text-[#007B70] uppercase tracking-wider flex flex-wrap items-center gap-2">
                <span>FloodRelief AI</span>
                <span aria-hidden="true">·</span>
                <span>Emergency Response Command</span>
                <span aria-hidden="true">·</span>
                <span>Five-Day Operations</span>
              </div>

              <h1 className="font-display text-3xl sm:text-4xl lg:text-[2.75rem] font-extrabold tracking-tight text-[#172638] leading-[1.12] text-balance max-w-xl">
                Turn scattered field messages into a validated five-day relief plan.
              </h1>

              <p className="text-sm sm:text-base text-[#263B50] leading-relaxed max-w-xl">
                Ingest unstructured emails, official notices, and field updates in English and
                Roman Urdu. FloodRelief AI resolves conflicting reports, safeguards restricted
                donor pools, enforces road and cold-chain rules, and builds daily camp schedules.
              </p>
            </div>

            {/* Primary Launch Actions */}
            <div className="flex flex-wrap items-center gap-3 pt-1">
              {dataFiles.includes('sample_pack.txt') && (
                <button
                  type="button"
                  onClick={() => void onRunSampleAndEnter()}
                  disabled={isProcessing}
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#172638] hover:bg-[#263B50] text-[#FFFFFF] text-xs font-bold transition-colors disabled:opacity-50 whitespace-nowrap shrink-0 shadow-sm"
                >
                  <Play className="w-3.5 h-3.5 text-[#00AFA0]" />
                  <span>
                    {isProcessing ? 'Generating 5-Day Plan...' : 'Launch with Sample Pack'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={onEnterWorkspace}
                disabled={isProcessing}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-[#FFFFFF] hover:bg-[#E7EEF5] border border-[#172638]/20 text-[#172638] text-xs font-bold transition-colors whitespace-nowrap shrink-0"
              >
                <span>{state?.plan ? 'Open Active Operation' : 'Enter Relief Command'}</span>
                <ArrowRight className="w-3.5 h-3.5 text-[#007B70]" />
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isProcessing}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-transparent hover:bg-[#FFFFFF] text-[#263B50] hover:text-[#172638] text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Upload .txt Pack</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,text/plain"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleFileChange(f);
                  e.target.value = '';
                }}
              />
            </div>

            {/* Active Session Notice if a Plan Already Exists */}
            {state?.plan && (
              <div className="p-4 rounded-xl bg-[#239B75]/10 border border-[#239B75]/35 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5">
                  <div className="font-bold text-[#17684E]">
                    Active Operation Loaded: {state.sourceFilename}
                  </div>
                  <div className="text-[#172638] font-mono tabular-nums">
                    {state.plan.summary.totalFamilies} families · {state.plan.operationDays} days (
                    {state.plan.operationWindow}) · Status: {state.plan.overallStatus}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onEnterWorkspace}
                  className="font-bold text-[#17684E] underline underline-offset-4 whitespace-nowrap shrink-0"
                >
                  View Plan
                </button>
              </div>
            )}
          </motion.div>

          {/* Right Illustration Column */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-6 flex"
          >
            <div className="w-full rounded-2xl overflow-hidden border border-[#172638]/12 bg-[#FFFFFF] shadow-sm flex items-stretch">
              {!imageError ? (
                <img
                  src={SPLASH_IMAGE_PATH}
                  alt="Coordinated flood relief camps, river bridge crossing, and medical supply convoy illustration"
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="w-full h-64 sm:h-80 lg:h-full object-cover"
                />
              ) : (
                <div className="w-full min-h-[280px] bg-gradient-to-br from-[#172638] via-[#263B50] to-[#00AFA0]/30 text-[#FFFFFF] flex flex-col items-center justify-center p-8 text-center space-y-2">
                  <FileText className="w-8 h-8 text-[#00AFA0]" />
                  <div className="text-sm font-bold">
                    FloodRelief AI · Sector Operations
                  </div>
                  <p className="text-xs text-[#FFFFFF]/80 max-w-xs">
                    Multi-camp allocation, cold-chain routing, and five-day supply scheduling.
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        </div>

        {/* 3-Column Operational Pillars */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8 border-t border-[#172638]/12">
          <div className="p-4 rounded-xl bg-[#FFFFFF] border border-[#172638]/10 space-y-1.5">
            <div className="text-xs font-mono font-bold text-[#007B70]">01. Field Ingestion</div>
            <div className="text-sm font-bold text-[#172638]">
              English &amp; Roman Urdu Conflict Resolution
            </div>
            <p className="text-xs text-[#263B50] leading-relaxed">
              Extracts quantities, superseded prices, road closures, and family counts across raw
              district messages without manual sorting.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#FFFFFF] border border-[#172638]/10 space-y-1.5">
            <div className="text-xs font-mono font-bold text-[#C86414]">02. Multi-Page Planning</div>
            <div className="text-sm font-bold text-[#172638]">
              Six Dedicated Modules &amp; Five-Day Schedule
            </div>
            <p className="text-xs text-[#263B50] leading-relaxed">
              Dedicated pages for Shelter, Food, Transport, Medical, Budget, and Volunteer Shifts
              plus interactive Day 01–Day 05 execution briefs.
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#FFFFFF] border border-[#172638]/10 space-y-1.5">
            <div className="text-xs font-mono font-bold text-[#17684E]">03. Verified Audit</div>
            <div className="text-sm font-bold text-[#172638]">
              Explainable Decisions &amp; Live Update Guard
            </div>
            <p className="text-xs text-[#263B50] leading-relaxed">
              Every calculation links to its source message and formula; unsafe live proposals are
              blocked while preserving the valid plan.
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
