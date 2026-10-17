# PDF Worker

A Python microservice built with FastAPI and `pdfplumber` to extract transactions from bank statement PDFs.

## Setup Locally

If you don't want to run this service via Docker, you can run it natively with Python 3.11+.

1. **Create a virtual environment (optional but recommended):**
   ```bash
   python -m venv venv
   source venv/bin/activate
   ```

2. **Install dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

3. **Run the server:**
   ```bash
   uvicorn app:app --reload --port 8000
   ```

The service will be available at `http://localhost:8000`.

## Docker Setup

To build and run via Docker:
```bash
docker build -t ledger-pdf-worker .
docker run -p 8000:8000 ledger-pdf-worker
```
