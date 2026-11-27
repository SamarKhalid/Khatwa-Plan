# Khatwa Plan (خطوة بلان) — Project Overview & Architecture Guide

> Living document. Keep it updated whenever an architectural decision, module, or feature changes.  
> Current Status: **Schema v2 · Text Labels & Presets, Long-Press Notes, 4-Way Door Mirroring, Opening Heights & Adjustable Pen Implemented**  
> Workspace Root: `E:\khatwa-plan`

---

## 1. What We Are Building

**Khatwa Plan (خطوة بلان)** is a professional, high-precision floor-plan sketching application built specifically for **architectural and civil engineers, site inspectors, and contractors**.

Instead of complex CAD software on site, the engineer sketches room layouts by "walking" a pen:
1. Select a start point (origin `0,0`) or **move the pen** at any time by tapping an existing corner, tapping anywhere (1 cm snap), or entering exact `(X, Y)` coordinates.
2. Choose a direction (↑ Up, ↓ Down, ← Left, → Right) and input exact wall lengths in **centimetres** (supporting decimals like `125.5` or `125.25`).
3. Insert **doors** (with optional height and 4-way mirror orientation) and **windows** (with optional height and sill height) directly along the path; tap any existing opening to edit its height, sill, or mirror later.
4. Place **text labels** anywhere using manual input (Arabic/English) or quick-insert presets (`Door`, `Window`, `Bedroom`, `Kitchen`, etc.).
5. **Long-press** anywhere on the sheet (or right-click on desktop / tap **Note**) to drop numbered **📌 note pins** that expand into readable/editable long-form site notes on tap.
6. Save drawings to a cloud account (Firebase Firestore) with automatic v1 → v2 migration and timestamped history.
7. Export production-grade **DXF** (layers `WALL`, `DOOR`, `WINDOW`, `TEXT`, `NOTE`, Unicode/Arabic `\U+XXXX` + `STYLE` table, mirrored swing arcs, height/sill labels) or lossless **JSON (v2)**.

### Target Platforms
- **Web App (PWA)**: Hosted initially on GitHub Pages.
- **Android & iOS Apps**: Native packages for Google Play Store and Apple App Store using **Capacitor**.

### Core Product Principles
1. **Engineering Precision**: Centimetre units with decimal support; output designed for AutoCAD, Revit, and LibreCAD.
2. **Offline-First & Fast**: Works seamlessly in field conditions with spotty or no internet connection.
3. **True Bilingualism**: Native Arabic (RTL) and English (LTR) with runtime switching, zero layout duplication (CSS Logical Properties).
4. **Clean Decoupled Architecture**: Domain geometry, hit-testing, and serialization are 100% pure TypeScript with no DOM, UI, or cloud dependencies.
5. **Mobile-First Responsive UX**: Optimized for phones (portrait and landscape) and tablets, with touch-target ergonomics (≥ 44 px), safe-area insets, haptics adapter, and gesture recognizer (tap, long-press, pan, pinch-zoom).
6. **Guest vs. Account Distinction**: Guest mode enables 100% unrestricted sketching, text/notes, door mirroring, heights, adjustable pen, and DXF/JSON exports; only cloud saving and persistent history require a signed-in Google account.

---

## 2. Tech Stack

| Layer | Technology | Rationale |
|---|---|---|
| **Build & Dev Tool** | **Vite 8** | Sub-second HMR, optimized multi-chunk production bundles |
| **Language** | **TypeScript 6** (Strict Mode) | Strong type safety across domain geometry, state, and serialization |
| **UI Framework** | **Svelte 5** (Runes) | Ultra-lightweight reactive UI, zero virtual DOM overhead, high performance |
| **Canvas Engine** | **HTML5 Canvas 2D (Pure TS)** | Pixel-crisp HiDPI rendering, pan/pinch-zoom, tap/long-press gestures, dynamic CAD grid |
| **Authentication** | **Firebase Auth (Google Provider)** | Fast, secure OAuth sign-in; lazy loaded on demand |
| **Cloud Storage** | **Firebase Firestore** | Real-time multi-device sync, local cache persistence, scoped under `/users/{uid}/plans` |
| **Mobile Runtime** | **Capacitor** | Direct bridge to Android & iOS without rewriting web application logic |
| **Testing** | **Vitest** | Blazing-fast unit and integration testing |
| **Type Checking** | **svelte-check** | Full AST and template type verification |
| **Styling** | **CSS Variables + Logical Properties** | Seamless RTL/LTR layout transitions with zero styling hacks |

---

## 3. Project Directory & File-by-File Usage

```text
E:\khatwa-plan\
├── public/
│   └── icon.svg                          # Vector application brand icon
│
├── src/
│   ├── app/                              # State orchestration & session services
│   │   ├── editor.ts                     # Editor store: ties undo/redo, IDs/timestamps, and plan together
│   │   ├── shortcuts.ts                  # Pure keyboard shortcut table (Arrow, D, W, M, P, T, N, Ctrl+Z…)
│   │   └── tool-mode.ts                  # Canvas interaction mode (navigate, place-pen, place-text, place-note)
│   │
│   ├── auth/                             # Authentication domain & provider adapters
│   │   ├── types.ts                      # AuthUser, AuthState, AuthService interfaces & error types
│   │   ├── store.ts                      # Session state machine (guest vs. signed-in vs. loading)
│   │   ├── firebase-auth-service.ts      # Firebase Google sign-in implementation (lazy-loaded)
│   │   └── index.ts                      # Auth store singleton export
│   │
│   ├── config/                           # Environment & provider configuration
│   │   ├── app.ts                        # Client version stamp for multi-version document metadata
│   │   └── firebase.ts                   # Public Firebase project config (app ID, keys, domain)
│   │
│   ├── core/                             # PURE DOMAIN (Zero DOM, zero Firebase imports)
│   │   ├── plan.ts                       # Plan model: move, jumpTo, openings (height/sill/mirror), annotations
│   │   ├── geometry.ts                   # Opening geometry (4-way door leafs, CCW DXF swing arcs, window glass)
│   │   ├── hit-test.ts                   # Pure world-space hit-testing (notes → texts → openings) & corner snap
│   │   ├── text-presets.ts               # Bilingual common architectural text label presets (EN / AR)
│   │   ├── history.ts                    # Generic immutable undo/redo history stack
│   │   ├── serialization.ts              # StoredPlan schema v2, validation, stats & v1 → v2 migration
│   │   └── export/
│   │       ├── dxf.ts                    # ASCII DXF exporter (WALL, DOOR, WINDOW, TEXT, NOTE + Arabic \U+XXXX)
│   │       └── json.ts                   # Lossless versioned JSON exporter (khatwa-plan v2)
│   │
│   ├── i18n/                             # Internationalization & localization
│   │   ├── index.ts                      # Locale detector, reactive translation store ($t), direction
│   │   └── locales/
│   │       ├── en.ts                     # English master string catalog & MessageKey type
│   │       └── ar.ts                     # Arabic string catalog (strictly typed to match en.ts)
│   │
│   ├── platform/                         # Host environment & mobile abstraction adapters
│   │   ├── storage.ts                    # Safe LocalStorage wrapper (never throws on quota/private mode)
│   │   ├── files.ts                      # Safe cross-platform file download & filename sanitization
│   │   ├── firebase.ts                   # Shared lazy FirebaseApp instance initializer
│   │   ├── haptics.ts                    # Haptic tap wrapper (Web Vibration today; Capacitor Haptics later)
│   │   └── id.ts                         # Cross-platform UUID generator (Web + Android/iOS WebViews)
│   │
│   ├── render/                           # Canvas rendering & viewport math
│   │   ├── viewport.ts                   # World ↔ screen transforms, pan, zoomAt, centeredOn, dynamic grid
│   │   └── renderer.ts                   # Multi-layer painter (grid, walls, openings, text labels, note pins, pen)
│   │
│   ├── storage/                          # Plan persistence abstraction & Firestore implementation
│   │   ├── types.ts                      # PlanRepository, SavedPlanMeta, StorageError interfaces
│   │   ├── firestore-plan-repository.ts  # Firestore CRUD scoped under /users/{userId}/plans
│   │   └── index.ts                      # Storage repository singleton export
│   │
│   ├── ui/                               # Svelte 5 User Interface Components
│   │   ├── App.svelte                    # Root coordinator (loading splash, auth page, or editor)
│   │   ├── gestures.ts                   # Pure pointer gesture recognizer (tap, long-press, pan, pinch)
│   │   ├── toast.ts                      # Transient notification toast message store
│   │   ├── styles/
│   │   │   └── global.css                # Global design tokens, typography, CSS reset, accessibility
│   │   └── components/
│   │       ├── AuthPage.svelte           # Sign-in & account registration tabs with Google button
│   │       ├── GoogleIcon.svelte         # Official Google branding vector SVG
│   │       ├── LanguageSwitcher.svelte   # One-click Arabic/English language toggle button
│   │       ├── Editor.svelte             # Workspace coordinator wiring stores, canvas gestures, and modals
│   │       ├── EditorHeader.svelte       # Top app bar (undo/redo, save, history, DXF, language, account)
│   │       ├── ToolPanel.svelte          # Side/bottom tool panel (status, Move pen, D-pad, openings, annotate)
│   │       ├── ModeBanner.svelte         # Floating banner for active placement tools (pen, text, note)
│   │       ├── PlanCanvas.svelte         # Interactive canvas wrapper (gestures, wheel zoom, pinch, tap/hold)
│   │       ├── AmountDialog.svelte       # Modal dialog for wall movement distances (cm)
│   │       ├── OpeningDialog.svelte      # Door/Window add dialog (width, height, sill, 4-way SVG mirror)
│   │       ├── OpeningSheet.svelte       # Bottom sheet / dialog for editing an existing door or window
│   │       ├── DoorMirrorPicker.svelte   # Live 2×2 SVG door orientation picker along the real wall direction
│   │       ├── CoordsDialog.svelte       # Exact (X, Y) coordinate dialog for Move Pen
│   │       ├── TextDialog.svelte         # Add/edit text label modal with dropdown + quick preset chips
│   │       ├── NoteDialog.svelte         # Add/view/edit long-form note modal opened from pins
│   │       ├── NotesListModal.svelte     # Quick directory of all note pins to jump straight to any pin
│   │       ├── ConfirmDialog.svelte      # Generic confirmation modal (e.g. redraw confirmation)
│   │       ├── SavePlanDialog.svelte     # Save modal with custom plan name input
│   │       ├── SavedPlansModal.svelte    # History modal: lists cloud plans with dates, stats & inline delete
│   │       ├── GuestNoticeDialog.svelte  # Friendly modal prompting guests to sign in for save/history
│   │       ├── HowToUseModal.svelte      # Concise feature-by-feature user guide modal opened from sidebar
│   │       ├── InstallNoticeDialog.svelte# First-run tip for mobile web/PWA installation
│   │       └── Toast.svelte              # Accessible floating notification pill
│   │
│   ├── env.d.ts                          # Vite and Svelte type declarations
│   └── main.ts                           # App bootstrapper (initializes i18n, auth, and mounts App)
│
├── tests/                                # Automated Unit & Integration Tests (Vitest)
│   ├── app/editor.test.ts                # Editor store, jumpTo, mirror cycling, annotations & undo/redo
│   ├── app/shortcuts.test.ts             # Keyboard shortcut mapping tests
│   ├── auth/store.test.ts                # Session state machine, guest mode & sign-in tests
│   ├── core/export.test.ts               # DXF layers (WALL/DOOR/WINDOW/TEXT/NOTE), Arabic & JSON v2 tests
│   ├── core/geometry.test.ts             # All 4 door mirror orientations × 4 wall directions (16 cases)
│   ├── core/history.test.ts              # Immutable history, undo, redo, commit & cap tests
│   ├── core/hit-test.test.ts             # Hit-testing priority, door swing area & pen corner snapping
│   ├── core/plan.test.ts                 # Plan geometry, jumpTo, openings, annotations & decimal accuracy
│   ├── core/serialization.test.ts        # Schema v2 serialization, v1 → v2 migration, stats & bounds
│   ├── core/text-presets.test.ts         # Bilingual preset catalog consistency tests
│   ├── i18n/i18n.test.ts                 # Translation completeness, placeholder & direction tests
│   ├── render/viewport.test.ts           # Zoom anchoring, pan, toWorld round-trip, centeredOn tests
│   └── ui/gestures.test.ts               # Tap, long-press, pan, pinch & cancel gesture tests
│
├── .gitignore                            # Comprehensive ignore rules for secrets, cache, build artifacts
├── .prettierrc                           # Code style formatting rules (with svelte plugin)
├── index.html                            # Single Page Application HTML entry point
├── package.json                          # Dependencies, scripts, and package metadata
├── svelte.config.js                      # Svelte compiler & preprocessor configuration
├── tsconfig.json                         # Strict TypeScript configuration
└── vite.config.ts                        # Vite configuration (relative base for Pages & Capacitor)
```

---

## 4. Key Architectural Features & Flows

### 4.1 Authentication & Guest Mode
- **State Machine**:
  - `loading` → Check if `khatwa.guest === '1'` in local storage.
  - If guest: resolves immediately to `guest` status **without loading Firebase SDK**.
  - If not guest: loads Firebase Auth listener to restore existing Google session.
- **Guest Parity**:
  - Guests have full, unrestricted access to every drawing tool (walls, adjustable pen, door mirroring, opening heights/sills, text labels + presets, long-press notes), keyboard shortcuts, and DXF/JSON exports.
  - Cloud saving and browsing history are restricted. Attempting to click "Save" or "Saved plans" triggers a polite `GuestNoticeDialog` offering instant Google sign-in.

### 4.2 Drawing Engine, Gestures & Canvas Math
- **CAD Coordinate System**:
  - Origin `(0, 0)` is at the center by default; `jumpTo(x, y)` lets engineers continue drawing from any corner or exact coordinate without resetting the sheet.
  - Direction vectors: `up: [0, 1]`, `down: [0, -1]`, `left: [-1, 0]`, `right: [1, 0]`. (+Y is up, standard CAD convention).
- **Door Mirroring (4 Orientations)**:
  - Parameterized relative to the opening axis (`hinge: 'start' | 'end'`, `swing: 'left' | 'right'`).
  - `openingShape()` computes both the canvas polyline and the exact counter-clockwise DXF `ARC` angles (`arcStartDeg`, `arcEndDeg`) uniformly across all 4 wall directions.
- **Touch & Desktop Gestures (`src/ui/gestures.ts`)**:
  - Quick tap (< 8 px movement, < 500 ms) → places an active tool item or selects an existing note/text/opening.
  - Drag on a text label or note pin → smoothly repositions it (preserving grab offset) and commits a single undoable move on release.
  - Long press (≥ 500 ms hold) or desktop right-click → haptic pulse + opens the Note dialog at that world point.
  - Single-pointer drag (> 8 px elsewhere) → pans viewport; two-pointer pinch → `zoomAt` midpoint (`0.15×` to `4.0×`).

### 4.3 DXF & JSON Exporters
- **DXF Export**:
  - Generates standard AutoCAD Release 12 compatible ASCII DXF (`$INSUNITS = 5` Centimetres).
  - Includes `TABLES` (`STYLE` `KHATWA` with `arial.ttf` + `LAYER` definitions for `WALL`, `DOOR`, `WINDOW`, `TEXT`, `NOTE`).
  - Door leaves are rendered as lines, swings as true counter-clockwise `ARC` entities, opening labels include height/sill (`D 90x210 cm`, `W 120x100 S95 cm`), and notes export as numbered `CIRCLE` pins + sanitized `TEXT` lines.
  - Non-ASCII/Arabic text is escaped using AutoCAD `\U+XXXX` Unicode notation; numbers avoid scientific exponent notation.

### 4.4 Cloud Storage & Plan History (Firestore)
- **Multi-Tenant Security Model**:
  - Document Path: `/users/{userId}/plans/{planId}`
  - Ensures no user can query or access another user's plans.
- **Document Payload (Schema v2)**:
  - Top-level metadata: `name`, `savedAt`, `createdAt`, `updatedAt`, `schemaVersion` (`2`), `appVersion`, `stats` (`wallCount`, `openingCount`, `wallLengthCm`, `textCount`, `noteCount`).
  - `plan`: Validated `StoredPlan` object (`schema: 2`, openings with stable `id`/`height`/`sillHeight`/`hinge`/`swing`, `annotations[]`).
  - **Backward Compatibility**: Older `schema: 1` documents are migrated automatically in memory by `migrateV1toV2()` on load and upgraded to `schema: 2` the next time they are saved.
- **Offline Support**:
  - Firestore is configured with `persistentLocalCache()`. Writes made while offline are saved locally and synced automatically when network returns.

---

## 5. Security & Gitignore Guidelines

The `.gitignore` prevents accidental leakage of sensitive keys or unnecessary build artifacts:
- **Secrets & Credentials**: `*serviceAccount*.json`, `*.pem`, `*.key`, `*.keystore`, `*.jks`, `.env*`.
- **Firebase & Build Logs**: `firebase-debug.log*`, `firestore-debug.log*`, `npm-debug.log*`.
- **Android / iOS / Capacitor Artifacts**: `android/app/build/`, `android/.gradle/`, `android/local.properties`, `ios/App/Pods/`.
- **Client Firebase Config**: `src/config/firebase.ts` contains public client connection identifiers protected by Firebase Auth and Firestore Security Rules.

---

## 6. Development & Quality Commands

Always run these commands from `E:\khatwa-plan`:

```bash
# Start local development server (port 5173)
npm run dev

# Run TypeScript & Svelte type checking (svelte-check)
npm run check

# Run all automated tests (Vitest)
npm test

# Build production bundle for deployment
npm run build

# Preview production build locally
npm run preview
```

---

## 7. Next Steps & Roadmap

1. **Android & iOS Setup**: Initialize Capacitor (`@capacitor/core`, `@capacitor/android`, `@capacitor/ios`), configure package ID (`com.khatwaplan.app`), wire `@capacitor/haptics` inside `src/platform/haptics.ts` and `@capacitor/filesystem` / `@capacitor/share` inside `src/platform/files.ts`, and build native store bundles.
2. **Firestore Security Rules**: Deploy strict rules in Firebase Console to enforce user-only access and schema/size validation:
   ```text
   rules_version = '2';
   service cloud.firestore {
     match /databases/{database}/documents {
       match /users/{userId}/plans/{planId} {
         allow read, delete: if request.auth != null && request.auth.uid == userId;
         allow create, update: if request.auth != null && request.auth.uid == userId
           && request.resource.data.plan.schema in [1, 2]
           && (request.resource.data.name == null || request.resource.data.name is string);
       }
     }
   }
   ```
3. **PWA Assets**: Generate 192×192 and 512×512 PNG icons from `icon.svg` for the Web App Manifest and native splash screens.
