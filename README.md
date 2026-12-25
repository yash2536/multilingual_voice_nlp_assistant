# Multilingual Voice-to-Text + NLP Assistant

Advanced college project with a React frontend and FastAPI backend.

## Features
- Record audio in the browser or upload an audio file.
- Multilingual speech recognition using OpenAI Whisper.
- Translate recognized or typed text using `deep-translator` (Google Translate service).
- Multilingual sentiment analysis using a Hugging Face model.
- Summarization using DistilBART. Non-English text is translated to English for summarization and translated back.
- Text-to-speech audio generation using gTTS.

> Notes: First use downloads ML models and can take several minutes. Whisper and Transformers work best with a GPU but can run on CPU more slowly. Translation and gTTS require an internet connection. Do not upload private or sensitive recordings to an untrusted server.

## 1. Requirements
- Python 3.10 or 3.11 recommended
- Node.js 18+ and npm
- FFmpeg installed and available on PATH (required by Whisper)

### Install FFmpeg
- Windows: install FFmpeg and add its `bin` directory to PATH.
- macOS: `brew install ffmpeg`
- Ubuntu/Debian: `sudo apt update && sudo apt install ffmpeg`

Check: `ffmpeg -version`

## 2. Backend setup
Open a terminal in `backend/`:

### Windows PowerShell
```powershell
py -3.11 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn app.main:app --reload
```

### macOS / Linux
```bash
python3.11 -m venv .venv
source .venv/bin/activate
python -m pip install --upgrade pip
pip install -r requirements.txt
uvicorn app.main:app --reload
```

Backend runs at http://127.0.0.1:8000
API docs: http://127.0.0.1:8000/docs

If your machine has limited RAM, start with `WHISPER_MODEL=tiny` in `backend/.env` (copy `.env.example` to `.env`). The default is `base`.

## 3. Frontend setup
Open another terminal in `frontend/`:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (normally http://localhost:5173).

## 4. How to use
1. Start the backend.
2. Start the frontend.
3. Record a voice clip or choose an audio file, then click **Transcribe audio**.
4. Or type/paste text in the text box.
5. Choose a target language and run translation, sentiment, summarization, or text-to-speech.

## 5. API endpoints
- `GET /api/health` — health check
- `GET /api/languages` — supported UI language choices
- `POST /api/transcribe` — multipart audio upload
- `POST /api/translate` — JSON `{ "text": "...", "target_language": "hi" }`
- `POST /api/sentiment` — JSON `{ "text": "..." }`
- `POST /api/summarize` — JSON `{ "text": "...", "target_language": "auto" }`
- `POST /api/tts` — JSON `{ "text": "...", "language": "hi" }`, returns an MP3 file

## 6. Troubleshooting
- **FFmpeg not found:** install FFmpeg and restart the terminal/IDE.
- **Torch install issues:** use the official PyTorch install selector for your OS and CPU/GPU configuration.
- **Slow first request:** models are downloaded and loaded on first use.
- **Translation/TTS network errors:** check internet access; these services are online.
- **Browser microphone denied:** allow microphone permission and use localhost or HTTPS.
- **CORS/network error:** keep the backend on port 8000 and frontend on port 5173, or update `allow_origins` in `backend/app/main.py`.

## 7. Academic note
This is a working educational prototype, not a certified transcription or translation service. Model outputs may contain mistakes. Add authentication, rate limiting, file-size limits, retention controls, and deployment secrets before public deployment.
