# KadaiKural / கடைக்குரல்

A voice-first Tamil-English transaction assistant for Indian small shopkeepers.
The project is being built to record customer credit and payments with a
review-and-confirm step before saving each voice transaction.

## Stage 1: Project foundation

- React 18 and Vite frontend with Tailwind CSS, served on port 3000.
- Flask backend and `/api/health` endpoint on port 5000.
- Vite proxies `/api` requests to Flask, so browser requests need no paid API or
  separate CORS configuration.
- Decimal-based balance calculation foundation and automated backend tests.
- Docker Compose configuration with a named volume for persistent SQLite data.
- No paid API keys are needed to run this stage.

Voice capture, editable transcripts, transaction storage, and explicit
confirmation flows will be implemented in later stages. Tamil-English mixed
language interaction is a primary design goal. Browser speech-recognition
language support varies by browser and device; the project will retain editable
transcripts and manual text entry as essential alternatives.

## Requirements

- Node.js 22 and npm
- Python 3.11
- Docker Desktop for Windows with the WSL 2 backend, for container-based runs

## Run locally without Docker

Open two PowerShell terminals from the project root.

Backend terminal:

```powershell
python -m venv backend\.venv
backend\.venv\Scripts\Activate.ps1
python -m pip install -r backend\requirements.txt
$env:PYTHONPATH = "backend"
python backend\run.py
```

Frontend terminal:

```powershell
Set-Location frontend
npm install
npm run dev
```

Open <http://localhost:3000>. The backend health endpoint is available at
<http://localhost:5000/api/health>.

## Run with Docker Compose

Install and start Docker Desktop first. From the project root:

```powershell
docker compose up --build
```

Open <http://localhost:3000>. The API is available at
<http://localhost:5000/api/health>. Stop the services with `Ctrl+C`, or run
`docker compose down`. The named `kadaikural_data` volume preserves SQLite data
when containers are stopped or recreated. To intentionally remove that data,
run `docker compose down --volumes`.

## Run backend tests

From the project root, after installing the backend requirements:

```powershell
$env:PYTHONPATH = "backend"
python -m pytest backend\tests -q
```

Tests cover the health API and initial credit/payment balance arithmetic.

## Planned development stages

1. Establish the React, Tailwind, Flask, API, and Docker foundation.
2. Add customer and transaction models, persistent SQLite storage, and
   transaction API endpoints with calculation tests.
3. Build customer lookup, account history, and credit/payment workflows.
4. Add Tamil-English voice capture, editable transcript review, manual text
   fallback, and explicit confirmation before every save.
5. Improve mobile usability, error handling, documentation, and public GitHub
   release readiness.

## License

No license has been selected yet. Choose one before publishing this repository
as public if you want to grant others explicit reuse rights.
