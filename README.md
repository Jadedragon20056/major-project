# Face Recognition With Attendance System (FaceTrack Pro)

A modern, full-stack, biometric web-based attendance management platform built strictly in accordance with the Product Requirements Document (PRD).

Employees can register their facial signature once and subsequently mark their check-in and check-out attendance with sub-second browser-based facial recognition. The system features duplicate attendance prevention, late status detection, high-fidelity audio chimes and voice synthesis, comprehensive employee records, calendar histories, analytics, and configurable administrative rules.

---

## 🚀 Key Features

* **Biometric Face Recognition Engine**: Uses local browser-accelerated deep learning models (`Tiny Face Detector`, `Face Landmark 68 Net`, and `Face Recognition Net`) to generate 128-dimensional facial biometric descriptors.
* **100% Offline Biometric Models**: Neural model weights are pre-bundled directly in the app (`client/public/models`), with zero CDN or external dependency downtime.
* **Location Tracking & 1 km Geofencing**:
  * Configurable office site geofence and per-employee personal work areas.
  * Direct Google Maps integration: paste any Google Maps share link (`maps.app.goo.gl` or `google.com/maps`), search place names, or use current device GPS.
  * Live embedded Google Maps pin preview in admin settings and employee cards.
  * Real-time GPS distance verification with blocking dialog if scanning is attempted outside the allowed 1 km radius.
* **Interactive Camera & Kiosk View**:
  * Live camera feed with oval face guide silhouette.
  * Real-time lighting quality gauge (detects inadequate or excessive glare).
  * High-tech animated laser scan line and corner bracket HUD.
  * Instantaneous recognition feedback with celebratory confetti and Web Audio API chimes.
  * Text-to-speech voice announcements ("*Welcome Rahul Sharma, attendance marked successfully*").
  * **Test Simulator & Photo Upload Mode**: Built-in simulator allows testing and demonstrating full biometric enrollment and recognition even on machines without a physical webcam!
* **Duplicate Attendance Prevention**: Automatically stops accidental duplicate check-ins on the same day and displays the exact time the employee previously checked in.
* **Check-In & Check-Out Modes**: Supports both arrival check-in and evening check-out with automatic overtime and duration tracking.
* **Configurable Attendance Rules**:
  * Configurable office start time (default `09:30 AM`), late threshold time (default `09:45 AM`), and end time (default `06:30 PM`).
  * Configurable working days (Monday – Saturday).
  * Configurable biometric Euclidean distance match threshold (0.35 - 0.65).
* **Admin Dashboard**:
  * Real-time metrics: Total Employees, Present Today, Absent Today, Late Today, Attendance Rate %.
  * Live activity stream of today's check-ins with employee avatars and confidence score.
  * Department turnout analytics.
  * 7-day attendance trend visualization.
* **User & Biometric Management**:
  * Employee directory with active/inactive status toggle and personal Google Maps attendance zones.
  * Admin-managed employee portal logins (`role='employee'`) for scanning attendance.
  * Optional email on registration (works with or without employee email address).
  * **Face Re-Registration**: Dedicated re-enrollment flow to update facial signatures if an employee's appearance changes or recognition needs resetting.
  * **Attendance History with Interactive Calendar View**: Summary cards (Present, Late, Absent, Attendance %) with color-coded daily calendar dots (🟢 Present, 🟡 Late, 🔴 Absent, ⚪ Weekend) and one-click manual presence adjustments.
* **Attendance Records Table & Reports**:
  * Search by employee name, ID, or email.
  * Filter by specific date, date range, department, and status.
  * Daily and Monthly aggregated reports with advance salary tracking.
  * Location coordinates and distance in meters recorded on every check-in/out and included in reports.
  * One-click CSV and printable report exports with UTF-8 BOM encoding.
* **Security & Privacy**:
  * Biometric vectors stored as mathematical embeddings rather than raw photos.
  * SQLite database with WAL mode and foreign key constraints using Node's built-in `node:sqlite`.
  * Passwords securely hashed with `bcryptjs`.
  * JWT session authentication.

---

## 🛠️ Technology Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite, Tailwind CSS, Framer Motion, Lucide React, Canvas-Confetti, Web Audio API |
| **Biometric AI** | `@vladmandic/face-api` (128-dimensional Euclidean descriptor embedding) |
| **Backend** | Node.js (v24), Express.js, CORS, Morgan, JWT, bcryptjs |
| **Database** | SQLite via built-in high-performance `node:sqlite` (DatabaseSync) |

---

## 🏁 Quickstart Guide

### 1. Development Demo Credentials
The following accounts are seeded only in development. Production requires a unique administrator email and password during initial setup; the shared employee kiosk account is disabled in production.

* **Development admin:** `admin@attendance.com` / `admin123`
* **Development employee kiosk:** `employee@attendance.com` / `employee123`

### 2. First-Time Installation
Install all backend and frontend dependencies in one command from the project root:

```bash
npm run install:all
```

### 3. Running Locally
Start the development API and Vite frontend together:

```bash
npm run dev
```

Open `http://localhost:3000`. The development launcher generates a temporary JWT secret automatically.

---

## 📂 Project Directory Structure

```text
Attendance/
├── client/
│   ├── public/
│   │   └── models/          # 14 offline Face-API neural network models
│   ├── src/
│   │   ├── components/      # FaceCamera, Navbar, Sidebar, StatCard, Modal, CalendarView
│   │   ├── context/         # AuthContext
│   │   ├── pages/           # Login, Dashboard, MarkAttendance, FaceRegistration, AttendanceRecords, UserManagement, Reports, Settings
│   │   ├── services/        # api.js, faceRecognition.js, soundEffects.js
│   │   ├── App.jsx
│   │   └── index.css
│   ├── package.json
│   ├── tailwind.config.js
│   └── vite.config.js
├── server/
│   ├── data/                # attendance.db (SQLite database)
│   ├── src/
│   │   ├── middleware/      # auth.js (JWT validation)
│   │   ├── routes/          # auth, users, face, attendance, dashboard, reports, settings
│   │   ├── db.js            # SQLite schema initialization and seeding
│   │   ├── seed.js          # Deterministic biometric enrollment seed
│   │   └── index.js         # Express app entrypoint & static client hosting
│   └── package.json
├── package.json             # Root workspace scripts
├── run-dev.js               # Concurrent dev runner
└── README.md
```

---

## ✅ PRD Acceptance Criteria Checklist

- [x] Administrators authenticate with configured credentials; development demo accounts are not seeded in production.
- [x] Admin can register a new employee with auto-generated Employee ID (`EMP001`, `EMP002`, ...).
- [x] Employee face can be captured through the browser camera or built-in test simulator.
- [x] System successfully stores the employee's 128-dimensional facial recognition embedding in SQLite.
- [x] Registered employee face is matched in real time via Euclidean distance.
- [x] Recognized employee attendance is recorded with date, time, and status.
- [x] Same employee cannot accidentally mark duplicate attendance for the same day.
- [x] Unknown faces are rejected with friendly notification.
- [x] Multiple faces are detected and alerted.
- [x] Admin can view attendance records in a filterable and searchable table.
- [x] Admin can filter by date, date range, department, and status.
- [x] Admin can view employee attendance history with summary metrics and calendar dots.
- [x] Admin can edit, deactivate, or delete employees.
- [x] Face re-registration flow allows resetting and updating face biometric signatures.
- [x] Configurable office start time, late threshold, working days, and face match sensitivity.
- [x] Daily and monthly reports with direct CSV export.
- [x] Responsive on desktop and mobile screens.

## Attendance help chatbot

After signing in as an employee or administrator, select **Attendance help** in the bottom-right corner. Try “Why did my second scan say already checked in?” and expand **Source** to see the rule behind the answer.

The assistant helps explain common attendance decisions. It retrieves a passage from a bundled guide using weighted keyword overlap and inverse document frequency. Ambiguous or weak matches prompt the user to rephrase. Each question is searched independently. The feature runs in the browser, requires no model download or API key, and does not read personal attendance records. To revise answers when rules change, edit client/src/help/attendance-guide.md.

### Render deployment

The root `render.yaml` defines a Node web service on a persistent disk mounted at `/var/data`. Connect this repository to Render as a Blueprint and deploy the Blueprint. Render generates `JWT_SECRET`; enter a unique `INITIAL_ADMIN_EMAIL` and a strong `INITIAL_ADMIN_PASSWORD` (at least 12 characters) when prompted. SQLite data and uploaded files are stored on the persistent disk. Because SQLite is a single-writer database on a mounted disk, keep this service at one instance; do not scale it horizontally.

For a local production-mode launch, install dependencies and build the client with `npm run install:all` and `npm run build`, then set `JWT_SECRET`, `INITIAL_ADMIN_EMAIL`, and `INITIAL_ADMIN_PASSWORD` before running `npm start`. Production startup refuses to create the first administrator without those credentials.
