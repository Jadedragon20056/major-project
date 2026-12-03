# FaceTrack Pro — System & Software Requirements

This document details all hardware, software, runtime, network, browser, and package requirements needed to build, run, and host the **Face Recognition Attendance System**.

---

## 1. Runtime & Environment Prerequisites

| Component | Minimum Version | Recommended Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Node.js** | `>= 22.5.0` | `v22.x` or `v24.x LTS` | Required for native `node:sqlite` (DatabaseSync) and modern ES Modules |
| **npm** | `>= 10.0.0` | `10.8.x` or higher | Package management and workspace scripts |
| **Git** | `>= 2.30.0` | Latest | Version control and deployment |

---

## 2. Hardware & Infrastructure Requirements

### Development / Local Machine
* **CPU:** Dual-core 2.0 GHz or higher (Intel Core i3 / AMD Ryzen 3 / Apple Silicon / equivalent)
* **RAM:** Minimum 2 GB (4 GB+ recommended)
* **Storage:** 1 GB free disk space
* **Camera:** Integrated or USB webcam (or use built-in simulator mode)

### Production / Cloud Server (AWS EC2 / VPS / Dedicated)
* **Instance Type:** `t3.small` (2 GB RAM) or `t3.medium` (4 GB RAM)
  * *Note for `t2.micro` (1 GB RAM):* Add a 2 GB swap file (`sudo fallocate -l 2G /swapfile`) so Vite frontend build completes without out-of-memory errors.
* **Storage (EBS / Disk):** 10 GB+ SSD (general purpose gp3) with persistent disk mounting
* **Operating System:**
  * Ubuntu 22.04 LTS / 24.04 LTS (Recommended)
  * Debian 11 / 12
  * Amazon Linux 2023
  * Windows Server 2019 / 2022
  * macOS 12+

---

## 3. Network & Security Requirements

| Port | Protocol | Scope | Purpose |
| :--- | :--- | :--- | :--- |
| **80** | TCP / HTTP | Public (`0.0.0.0/0`) | Standard web ingress & Let's Encrypt SSL validation |
| **443** | TCP / HTTPS | Public (`0.0.0.0/0`) | Secure encrypted web traffic (mandatory for Camera & GPS) |
| **5000** | TCP / HTTP | Local (`127.0.0.1`) | Express backend application server |
| **3000** | TCP / HTTP | Local (`127.0.0.1`) | Vite live development server (dev mode only) |
| **22** | TCP / SSH | Administrator IP | Secure remote management |

### 🔒 Mandatory HTTPS Requirement
Modern web browsers (Chrome, Safari, Edge, Firefox) enforce strict security boundaries:
* **Camera Access (`getUserMedia`):** Only allowed over `https://` or `http://localhost`.
* **Geolocation (`navigator.geolocation`):** Only allowed over `https://` or `http://localhost`.
* **Production Deployment:** Must have an SSL certificate configured (e.g. via Nginx + Certbot / Cloudflare).

---

## 4. Software & Package Dependencies

### Root Orchestration
* `node run-dev.js` — Concurrent runner executing backend (`--watch`) and Vite dev server.

### Backend Dependencies (`server/package.json`)
```json
{
  "dependencies": {
    "bcryptjs": "^2.4.3",        // One-way password hashing (salt rounds: 10)
    "cors": "^2.8.5",            // Cross-Origin Resource Sharing middleware
    "express": "^4.21.2",        // Fast, unopinionated HTTP web framework
    "jsonwebtoken": "^9.0.2",    // Signed JWT session tokens
    "morgan": "^1.10.0",         // HTTP request logger
    "multer": "^1.4.5-lts.1"     // Multipart form-data handling for file uploads
  }
}
```
* **Built-in Node.js Modules Utilized:**
  * `node:sqlite` (`DatabaseSync`) — High-performance embedded SQLite database in WAL mode
  * `node:fs` — Filesystem manipulation
  * `node:path` — Cross-platform path resolution
  * `node:url` — ESM URL resolution (`fileURLToPath`)
  * `node:child_process` — Process orchestration

### Frontend Dependencies (`client/package.json`)
```json
{
  "dependencies": {
    "@vladmandic/face-api": "^1.7.14", // Client-side TensorFlow.js face recognition models
    "canvas-confetti": "^1.9.4",        // Success celebration animations
    "framer-motion": "^11.18.2",        // Fluid UI micro-interactions & modals
    "lucide-react": "^0.475.0",         // Modern feather-style SVG icon set
    "react": "^18.3.1",                 // Component-based UI library
    "react-dom": "^18.3.1"              // React DOM renderer
  },
  "devDependencies": {
    "@vitejs/plugin-basic-ssl": "^2.3.0", // HTTPS certificates for local mobile testing
    "@vitejs/plugin-react": "^4.3.4",     // Fast Refresh React plugin for Vite
    "autoprefixer": "^10.4.20",          // CSS vendor prefixer
    "postcss": "^8.5.1",                 // CSS transformation pipeline
    "tailwindcss": "^3.4.17",            // Utility-first CSS styling framework
    "vite": "^5.4.14"                    // Next-generation frontend bundler
  }
}
```

### Pre-bundled Neural Network Models (`client/public/models/`)
The repository includes 14 neural network weights and manifest files (~13 MB total) for **100% offline biometric operation**:
1. `tiny_face_detector_model` — High-speed sub-second facial bounding box detector
2. `face_landmark_68_model` & `tiny` — 68-point facial contour & alignment detection
3. `face_recognition_model` — 128-dimensional Euclidean feature vector extractor
4. `face_expression_model` — Facial expression inference
5. `age_gender_model` — Age and gender classification

---

## 5. Client Browser Compatibility

| Browser | Supported Desktop | Supported Mobile |
| :--- | :---: | :---: |
| **Google Chrome** | Version 90+ | Android Chrome 90+ |
| **Microsoft Edge** | Version 90+ | Edge Mobile |
| **Mozilla Firefox** | Version 88+ | Firefox Mobile |
| **Apple Safari** | Version 14.1+ (macOS) | iOS Safari 14.5+ |

### Required Browser Permissions
* **Camera Access** (`android.permission.CAMERA` / iOS Camera / Desktop browser webcam)
* **Location Access** (`navigator.geolocation` for 1 km geofencing verification)
* **Web Audio API** (Audio chime feedback & SpeechSynthesis for voice greeting)

---

## 6. Quick Installation & Verification Commands

```bash
# 1. Clone repository
git clone https://github.com/TechGimmick/Attendance-System.git
cd Attendance-System

# 2. Install all dependencies across server and client
npm run install:all

# 3. Production build
npm run build

# 4. Start production server (serves both API & Frontend on port 5000)
npm start

# OR Start development mode with hot-reload (ports 5000 & 3000)
npm run dev
```
