# Let's Get Placed (HireTrack AI)

[![React](https://img.shields.io/badge/React-19.3-61DAFB?logo=react&logoColor=white)](#frontend)
[![Vite](https://img.shields.io/badge/Vite-8.4-646CFF?logo=vite&logoColor=white)](#frontend)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4.3-06B6D4?logo=tailwindcss&logoColor=white)](#frontend)
[![Python](https://img.shields.io/badge/Python-3.10+-3776AB?logo=python&logoColor=white)](#backend)
[![PostgreSQL](https://img.shields.io/badge/Database-Neon_PostgreSQL-00E599?logo=postgresql&logoColor=black)](#backend)

A full-stack campus placement and AI resume-intelligence platform connecting **Students**, **Recruiters**, and **Placement Admins** with ATS scoring, resume parsing, AI-plagiarism detection, and Neon PostgreSQL persistence.

## Table of Contents

- [Overview](#overview)
- [Frontend](#frontend)
- [Backend](#backend)
- [Installation](#installation)
- [Usage](#usage)
- [Contributing](#contributing)
- [License](#license)

---

## Overview

The repository separates presentation and API concerns into independent top-level `frontend/` and `backend/` directories:

```text
hiretrack-ai/
├── frontend/                         # React + Vite single-page application
│   ├── public/                       # Static assets served at the app root (images, icons)
│   ├── src/
│   │   ├── assets/                   # Bundled visual assets
│   │   ├── components/               # Role portals & shared layout views
│   │   │   ├── ui/                   # Reusable UI primitives (Primitives.jsx)
│   │   │   ├── AdminPortal.jsx       # Placement admin analytics & controls
│   │   │   ├── AuthView.jsx          # Login, registration, and session view
│   │   │   ├── RecruiterPortal.jsx   # Company drive, assessment & shortlisting portal
│   │   │   ├── RecruiterSlider.jsx   # Candidate drawer & detail inspector
│   │   │   ├── StudentPortal.jsx     # AI Resume Tailor, ATS score & interview prep
│   │   │   └── TopBar.jsx            # Global navigation header & logout action
│   │   ├── data/                     # Seed & fallback reference data (mockData.js)
│   │   ├── utils/                    # Client-side matching engine & phone utilities
│   │   ├── App.jsx                   # Root application router & state coordinator
│   │   ├── App.css                   # Application component styles
│   │   ├── index.css                 # Tailwind CSS entry stylesheet
│   │   └── main.jsx                  # React DOM mount entrypoint
│   ├── .oxlintrc.json                # Oxlint linter configuration
│   ├── index.html                    # Vite HTML shell
│   ├── package.json                  # Frontend dependencies & scripts (dev, build, lint)
│   ├── package-lock.json             # Locked npm dependency tree
│   └── vite.config.js                # Vite config & /api proxy to port 8001
├── backend/                          # Python API server & Neon database layer
│   ├── database/
│   │   ├── init_neon.py              # Neon SQL-over-HTTP schema & seed initializer
│   │   └── schema.sql                # PostgreSQL DDL for users, drives, matches & logs
│   ├── server/
│   │   ├── email_server.py           # ThreadingHTTPServer REST API, GSTWT sessions & AI endpoints (port 8001)
│   │   └── resume_pipeline.py        # Pure-Python PDF/DOCX extraction & resume chunking pipeline
│   └── requirements.txt              # Optional Python dependencies for extended PDF/text processing
├── .gitignore                        # Excludes node_modules, dist, .env, and __pycache__
└── README.md                         # Project documentation
```

---

## Frontend

Built as an isolated SPA under [`frontend/`](frontend/) that communicates with the backend via `/api/*` (proxied to `http://127.0.0.1:8001` in development).

| Technology | Role |
| :--- | :--- |
| **React 19** (`^19.3.1`) | Component-based portals for Students, Recruiters, and Admins |
| **Vite 8** (`^8.4.0`) | Fast HMR dev server, production bundler, and `/api` dev proxy |
| **Tailwind CSS v4** (`^4.3.5`) | Utility-first styling via `@tailwindcss/vite` |
| **Lucide React** (`^1.88.0`) | Crisp vector iconography across dashboards and cards |
| **Oxlint** (`^1.94.0`) | Fast static linting (`npm run lint`) |

Key capabilities include the Student AI Resume Tailor (ATS circular score visualization, chunking, AI-plagiarism scanning and red-line highlighting), Recruiter Portal (drive creation, online assessment scheduling, match inspection), and session-guarded authentication.

---

## Backend

Located under [`backend/`](backend/), combining a Python HTTP microservice (`backend/server/`) with a Neon PostgreSQL database schema and initializer (`backend/database/`).

| Component | Purpose |
| :--- | :--- |
| **`email_server.py`** | Multi-threaded HTTP API (`ThreadingHTTPServer` on port `8001`) handling GSTWT token sessions, Neon SQL HTTP queries, resume analysis, AI-plagiarism checks, and SMTP notifications |
| **`resume_pipeline.py`** | Document text extraction and chunking across `.pdf` and `.docx` uploads |
| **`schema.sql`** | PostgreSQL schema definitions managed on Neon |
| **`init_neon.py`** | Idempotent Neon HTTP SQL bootstrapper for initializing database tables |
| **`requirements.txt`** | Optional packages (`certifi`, `pypdf`, `pdfminer.six`, `pdfplumber`, `PyPDF2`, `langchain-text-splitters`, `langchain-core`) enhancing PDF parsing and TLS verification |

---

## Installation

### Prerequisites

- **Node.js** `>= 18` and **npm**
- **Python** `>= 3.10`
- A **Neon PostgreSQL** connection string (`DATABASE_URL` or `NEON_CONNECTION_STRING`) stored in a local `.env` file at the repository root (never committed to Git)

### 1. Clone the repository

```bash
git clone https://github.com/DSITAGMAILCOM/Lets-Get-Placed-Website.git
cd Lets-Get-Placed-Website
```

### 2. Configure environment variables

Create a `.env` file at the repository root:

```env
DATABASE_URL="postgresql://<user>:<password>@<neon-host>/<db>?sslmode=require"
```

### 3. Install Backend dependencies (optional packages)

```bash
cd backend
python3 -m pip install -r requirements.txt
```

Initialize the Neon database schema (first-time setup):

```bash
python3 database/init_neon.py
```

### 4. Install Frontend dependencies

```bash
cd ../frontend
npm install
```

---

## Usage

Run the backend and frontend servers in two terminals from the repository root:

### Start the Backend API Server (`port 8001`)

```bash
python3 backend/server/email_server.py
```

### Start the Frontend Dev Server (`port 5173`)

```bash
cd frontend
npm run dev
```

Open `http://localhost:5173` in your browser. Vite automatically forwards `/api/*` requests to `http://127.0.0.1:8001`.

### Build & Lint Checks

```bash
cd frontend
npm run lint
npm run build
```

---

## Contributing

Contributions are welcome! To propose changes:

1. Fork the repository and create a feature branch (`git checkout -b feat/your-feature`).
2. Keep frontend updates isolated inside `frontend/` and backend/database updates inside `backend/`.
3. Verify `npm run lint` and `npm run build` pass inside `frontend/`, and confirm the Python API starts cleanly without committing `.env` files.
4. Open a Pull Request describing the changes and verification steps.

---

## License

This project is distributed under the MIT License. See the repository metadata or contact the maintainers for licensing inquiries.
