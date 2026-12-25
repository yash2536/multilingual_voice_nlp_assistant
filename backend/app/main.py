import os
import json
import tempfile
from pathlib import Path
from typing import Optional

import whisper
import requests
from groq import Groq
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask
from gtts import gTTS
from pydantic import BaseModel, Field
from transformers import pipeline
from dotenv import load_dotenv

load_dotenv()

app = FastAPI(
    title="Multilingual Voice-to-Text + NLP Assistant",
    description="Speech recognition, translation, sentiment, summarization and TTS.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "https://multilingual-voice-nlp-assistant.vercel.app",],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

WHISPER_MODEL_NAME = os.getenv("WHISPER_MODEL", "base")
MAX_UPLOAD_MB = int(os.getenv("MAX_UPLOAD_MB", "20"))

# Lazy-loaded models avoid a long wait when the API server starts.
_whisper_model = None
_sentiment_pipeline = None
_summarizer_pipeline = None

LANGUAGES = [
    {"code": "en", "name": "English"},
    {"code": "hi", "name": "Hindi"},
    {"code": "bn", "name": "Bengali"},
    {"code": "ta", "name": "Tamil"},
    {"code": "te", "name": "Telugu"},
    {"code": "mr", "name": "Marathi"},
    {"code": "gu", "name": "Gujarati"},
    {"code": "pa", "name": "Punjabi"},
    {"code": "ur", "name": "Urdu"},
    {"code": "es", "name": "Spanish"},
    {"code": "fr", "name": "French"},
    {"code": "de", "name": "German"},
    {"code": "ja", "name": "Japanese"},
    {"code": "zh-CN", "name": "Chinese (Simplified)"},
    {"code": "ar", "name": "Arabic"},
]

class TextRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=12000)
    target_language: Optional[str] = "en"
    language: Optional[str] = "en"

def get_whisper():
    global _whisper_model
    if _whisper_model is None:
        _whisper_model = whisper.load_model(WHISPER_MODEL_NAME)
    return _whisper_model

def get_sentiment():
    global _sentiment_pipeline
    if _sentiment_pipeline is None:
        _sentiment_pipeline = pipeline(
            "sentiment-analysis",
            model="lxyuan/distilbert-base-multilingual-cased-sentiments-student",
        )
    return _sentiment_pipeline

def get_summarizer():
    global _summarizer_pipeline
    if _summarizer_pipeline is None:
        _summarizer_pipeline = pipeline(
            "summarization",
            model="sshleifer/distilbart-cnn-12-6",
        )
    return _summarizer_pipeline

def translate_text(text: str, target: str, source: str = "auto") -> str:
    try:
        api_key = os.getenv("GROQ_API_KEY")

        if not api_key:
            raise HTTPException(
                status_code=500,
                detail="Groq API key is missing"
            )

        client = Groq(api_key=api_key)

        completion = client.chat.completions.create(
            model="openai/gpt-oss-120b",
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are a professional translator. "
                        "Translate the user's text into the requested "
                        "language. Return only the translated text."
                    )
                },
                {
                    "role": "user",
                    "content": f"Target language code: {target}\nText: {text}"
                }
            ],
            temperature=0
        )

        return completion.choices[0].message.content.strip()

    except HTTPException:
        raise

    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Translation service failed: {exc}"
        )



@app.get("/")
def root():
    return {"message": "Multilingual Voice-to-Text + NLP Assistant API", "docs": "/docs"}

@app.get("/api/health")
def health():
    return {"status": "ok", "whisper_model": WHISPER_MODEL_NAME}

@app.get("/api/languages")
def languages():
    return LANGUAGES

@app.post("/api/transcribe")
async def transcribe_audio(file: UploadFile = File(...)):
    allowed = {".wav", ".mp3", ".m4a", ".ogg", ".webm", ".mp4", ".mpeg", ".mpga", ".flac"}
    suffix = Path(file.filename or "audio.webm").suffix.lower()
    if suffix not in allowed:
        raise HTTPException(status_code=400, detail="Unsupported audio format.")
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="The uploaded audio file is empty.")
    if len(content) > MAX_UPLOAD_MB * 1024 * 1024:
        raise HTTPException(status_code=413, detail=f"File exceeds {MAX_UPLOAD_MB} MB limit.")

    temp_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as temp:
            temp.write(content)
            temp_path = temp.name
        result = get_whisper().transcribe(temp_path, fp16=False)
        return {
            "text": result.get("text", "").strip(),
            "language": result.get("language", "unknown"),
            "segments": [
                {"start": s.get("start"), "end": s.get("end"), "text": s.get("text", "").strip()}
                for s in result.get("segments", [])
            ],
        }
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Transcription failed: {exc}")
    finally:
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)

@app.post("/api/translate")
def translate(request: TextRequest):
    target = request.target_language or "en"
    return {"translated_text": translate_text(request.text, target)}

@app.post("/api/sentiment")
def sentiment(request: TextRequest):
    try:
        client = Groq(api_key=os.getenv("GROQ_API_KEY"))

        completion = client.chat.completions.create(
            model="openai/gpt-oss-120b",
            messages=[
                {
                    "role": "system",
                    "content": (
                        "Analyze the sentiment of the given text. "
                        "Return only valid JSON with these fields: "
                        "label (positive, negative, or neutral) "
                        "and score (confidence between 0 and 1)."
                    )
                },
                {
                    "role": "user",
                    "content": request.text[:5000]
                }
            ],
            temperature=0
        )

        result = json.loads(
            completion.choices[0].message.content.strip()
        )

        return {
            "label": result["label"].lower(),
            "score": round(float(result["score"]), 4),
            "model": "groq"
        }

    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Sentiment analysis failed: {exc}"
        )
@app.post("/api/summarize")
def summarize(request: TextRequest):
    try:
        if not os.getenv("GROQ_API_KEY"):
            raise HTTPException(
                status_code=500,
                detail="Groq API key is missing"
            )

        client = Groq(api_key=os.getenv("GROQ_API_KEY"))

        completion = client.chat.completions.create(
            model="openai/gpt-oss-120b",
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You are a professional summarization assistant. "
                        "Summarize the provided text clearly and accurately. "
                        "Write the summary in the requested language. "
                        "Return only the summary."
                    )
                },
                {
                    "role": "user",
                    "content": (
                        f"Target language: {request.language or 'en'}\n"
                        f"Text: {request.text}"
                    )
                }
            ],
            temperature=0
        )

        summary = completion.choices[0].message.content.strip()

        return {
            "summary": summary,
            "summary_english": summary
        }

    except HTTPException:
        raise

    except Exception as exc:
        raise HTTPException(
            status_code=502,
            detail=f"Summarization failed: {exc}"
        )
@app.post("/api/tts")
def text_to_speech(request: TextRequest):
    language = request.language or "en"
    supported = {item["code"] for item in LANGUAGES}
    if language not in supported:
        raise HTTPException(status_code=400, detail="Unsupported TTS language code.")
    output_path = None
    try:
        with tempfile.NamedTemporaryFile(delete=False, suffix=".mp3") as temp:
            output_path = temp.name
        gTTS(text=request.text, lang=language, slow=False).save(output_path)
        return FileResponse(
            output_path,
            media_type="audio/mpeg",
            filename="speech.mp3",
            background=BackgroundTask(os.remove, output_path),
        )
    except Exception as exc:
        if output_path and os.path.exists(output_path):
            os.remove(output_path)
        raise HTTPException(status_code=502, detail=f"Text-to-speech failed: {exc}")
