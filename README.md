# SAKSHAM 🚀

**SAKSHAM** (formerly VyaparPulse) is a next-generation business intelligence platform built for informal merchants. SAKSHAM does not merely record transactions; it turns business evidence into economic understanding and actionable decisions.

*Built for the iQOO Smartphone Hackathon.*

---

## 🌟 Key Features

*   **📊 Deterministic Economic Engine:** An offline-first, pure TypeScript engine that computes demand trends, stockout risks, profit margins, and reorder recommendations locally without relying on expensive cloud computations.
*   **📸 Scan Evidence (On-Device OCR):** Merchants can scan supplier invoices using their camera. The app extracts product names, quantities, and prices securely on the device, updating the economic memory instantly.
*   **🧠 Economic Memory & What-If Simulator:** SAKSHAM remembers price changes and demand spikes. Before committing to a purchase, merchants can use the What-If Simulator to evaluate cost, inventory coverage, and risk levels dynamically.
*   **🗣️ Ask SAKSHAM:** A localized intelligence interface where merchants can type or speak queries (e.g., *"What should I buy tomorrow?"*). SAKSHAM responds with deterministic answers driven by the Economic Engine, preventing LLM hallucinations on business math.
*   **📱 UI/UX Pro Max Mobile Experience:** A polished, premium native app experience built with Capacitor, featuring a high-impact "Business Pulse" dashboard that communicates critical alerts within a 5-second window.

---

## 🏗️ Architecture

SAKSHAM relies on a clean, scalable architecture:

1.  **React/Vite Frontend:** Cross-platform web application compiled to Android native via Capacitor. Handles offline modes, the deterministic Economic Engine, complex state, and the premium UI.
2.  **Teammate Backend:** FastAPI + SQLAlchemy system managing centralized data and serving endpoints for intelligence synchronization. *(Runs on Port 8000)*
3.  **Local Reasoner / AI Integrations:** Provides natural language understanding for the "Ask SAKSHAM" feature, ensuring intent is captured while core calculations remain in the TypeScript engine.

---

## 🚀 Getting Started

To run the full stack locally or via an Android emulator, you will need Node.js and Python installed.

### 1. Start the Backend
```bash
cd teammate-backend
# Activate your virtual environment
.\venv\Scripts\activate
# Install requirements if running for the first time
pip install -r requirements.txt
# Start the FastAPI server
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

### 2. Start the Frontend (Web)
```bash
cd frontend
npm install
npm run dev
```
The app will be available at `http://localhost:5173`.

---

## 📱 Android Build & Setup

SAKSHAM is built to run natively on Android. If you are using an Android Studio Emulator, configure `10.0.2.2` to route traffic to your host machine's backend.

1. Navigate to the `frontend` directory.
2. Build the assets and sync to Capacitor:
   ```bash
   npm run build
   npx cap sync android
   ```
3. Open the project in Android Studio:
   ```bash
   npx cap open android
   ```
4. Run the app on your selected Android device or AVD!

---

## 🛠️ Technology Stack
*   **Frontend:** React, TypeScript, Vite, TailwindCSS, Framer Motion, Capacitor.
*   **Backend:** Python, FastAPI, SQLite, SQLAlchemy.
*   **Intelligence:** Deterministic TypeScript Engine, Web Speech API, On-Device OCR.

---
**Built for the iQOO Smartphone Hackathon.**
