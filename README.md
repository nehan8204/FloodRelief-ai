
# FloodRelief AI — Intelligent Humanitarian Relief Coordination

**FloodRelief AI** is an emergency-response camp planning and supply distribution command system.

FloodRelief AI ingests unstructured, conflicting, bilingual (English + Roman Urdu) emergency coordination messages from a plain `.txt` file and produces a mathematically validated 5-day disaster relief operation plan across six operational domains: **Shelter, Food, Transport, Medical, Budget, and Volunteer Shifts**, complete with an auditable AI execution trace and provider-reported token ledger.

---

## Architecture & Engineering Principles

1. **Zero Hardcoded Pack Facts**: All quantities, camp capacities, donor pools, supplier rates, road closures, and staffing numbers are parsed dynamically from the runtime input file.
2. **AI for Language Reading, Deterministic Code for Math & Rules**:
   - `server/ai/extractor.ts` uses the configurable Gemini small model (`gemini-3.1-flash-lite` by default) strictly for natural-language understanding (English + Roman Urdu) into typed structured JSON facts.
   - `server/planning/*` and `server/engine/validator.ts` perform all arithmetic, capacity checks, weight limits, restricted budget pool isolation, and shift scheduling deterministically in TypeScript.
3. **Source-Aware Conflict Resolution (`server/engine/conflictResolver.ts`)**:
   - Evaluates hard physical/operational proposals first, then explicit conflict rules (e.g. choosing higher family count), explicit replacements (*"naya rate ... purana khatam"*), chronological dates, and source authority.
   - Separately preserves original, accepted, superseded, and rejected facts.
4. **Intelligent Live Update Engine (`server/engine/updateManager.ts`)**:
   - Processes incoming single messages through the exact same ingestion pathway.
   - Identifies affected modules via `dependencyManager.ts`, caps updates at **<= 5 model calls** and **< 60 seconds**, and preserves the previous valid plan intact if a proposal violates any constraint or if a model call fails.
5. **Honest Provider-Reported Traceability (`server/ai/modelClient.ts`)**:
   - Logs sequential call number, actual model name, area tag (`reading`, `shelter`, `food`, `transport`, `medical`, `budget`, `shifts`), exact input/output, and provider-reported `usageMetadata` token counts (never estimated).

---

## Project Structure

```
├── server.ts                       # Express API + Vite dev server on port 3000
├── cli.ts                          # Single unified CLI runner for packs & updates
├── server/
│   ├── config.ts                   # Configurable model name & safe path resolution
│   ├── ai/
│   │   ├── messageReader.ts        # Exact raw .txt splitter & metadata hinter
│   │   ├── modelClient.ts          # Tracked @google/genai client with real token logging
│   │   └── extractor.ts            # Bilingual English/Roman Urdu structured extractor
│   ├── engine/
│   │   ├── conflictResolver.ts     # Rule, date & authority conflict resolution
│   │   ├── dependencyManager.ts    # Cross-module dependency mapper
│   │   ├── planBuilder.ts          # 6-module assembler + unseen constraint handler
│   │   ├── validator.ts            # Central deterministic rule validator
│   │   ├── updateManager.ts        # Live incremental updater with rollback protection
│   │   ├── traceManager.ts         # Trace TXT & human-readable report formatter
│   │   └── stateStore.ts           # Persistent JSON state in exports/state.json
│   └── planning/
│       ├── shelter.ts              # Camp capacity, women/children sections, bedding
│       ├── food.ts                 # 5-day ration kg, supplier rate, tranche check
│       ├── transport.ts            # Fleet weights, closed roads, cold-chain assignment
│       ├── medical.ts              # Medicine packs, doctor window, medical pool
│       ├── budget.ts               # Isolated restricted donor pools
│       └── shifts.ts               # 6h shifts, max 8h/day, understaffing detection
├── src/                            # React + Tailwind emergency operations dashboard
├── data/                           # Runtime message packs (.txt)
├── exports/                        # Generated plans, traces, and persisted state
└── tests/run_tests.ts              # Automated deterministic verification suite
```

---

## Installation & API Configuration

1. Install dependencies:
   ```bash
   npm install
   ```
2. Configure environment variables (kept server-side in `.env` or AI Studio Secrets):
   - `GEMINI_API_KEY`: Your Gemini API key
   - `GEMINI_MODEL`: Optional model override (defaults to `gemini-3.1-flash-lite`)

---

## How to Run

### 1. Start the Web Dashboard
```bash
npm run dev
```
Open the application at `http://localhost:3000`.
- **Upload a message pack**: Click **Upload .txt Pack** (or choose a `.txt` pack listed from `data/`) in Overview or Message Center.
- **Inspect the 6 operational modules**: Use **6 Operational Modules** to switch between Shelter, Food, Transport, Medical, Budget, and Volunteer Shifts.
- **Submit live updates**: Open **Live Updates** (or use the Message Center bar) to paste and send a new message one at a time.
- **Inspect Trace & Rejections**: View **Execution Trace** for sequential model calls and separate initial-run vs. per-update provider token totals, and **Rejected & Conflicts** for violated constraints.
- **Export deliverables**: Download `floodrelief_plan.json`, `floodrelief_trace.txt`, `floodrelief_trace.json`, and `floodrelief_report.txt` from **Export Center**.

### 2. Unified CLI Command (Initial Pack & Live Updates)
Both initial message packs and single live update files use the exact same command:
```bash
npx tsx cli.ts data/sample_pack.txt
npx tsx cli.ts path/to/live_update_message.txt
```
This prints the full operational plan, complete model-call trace, rejected rule explanations, and token totals to stdout and saves exports in `exports/`.

### 3. Run Automated Tests
```bash
npx tsx tests/run_tests.ts
```

---

## Known Limitations
- Requires a valid `GEMINI_API_KEY` for natural-language extraction; if the API key is missing or an upstream model call fails, the system surfaces the exact provider error and preserves the last valid operational plan without fabricating results.
- Numeric fields not explicitly present in an unseen pack (e.g., if household size is omitted) fall back transparently with an explicit warning in the module and validation ledger rather than silently assuming validity.

# FloodRelief-ai
AI-powered flood relief coordination system that transforms unstructured messages into intelligent 5-day emergency response plans for shelter, food, transport, medical aid, budget, and volunteer management.
 55a5d2b54acb5948087c71e890ee60072e2ded2f
