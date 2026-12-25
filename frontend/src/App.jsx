import { useEffect, useRef, useState } from "react";
import { AudioLines, Languages, Mic, MicOff, Sparkles, Volume2, WandSparkles } from "lucide-react";

const API = import.meta.env.VITE_API_URL || "http://127.0.0.1:8000";
const LANGS = [
  ["en", "English"], ["hi", "Hindi"], ["bn", "Bengali"], ["ta", "Tamil"],
  ["te", "Telugu"], ["mr", "Marathi"], ["gu", "Gujarati"], ["pa", "Punjabi"],
  ["ur", "Urdu"], ["es", "Spanish"], ["fr", "French"], ["de", "German"],
  ["ja", "Japanese"], ["zh-CN", "Chinese"], ["ar", "Arabic"]
];

export default function App() {
  const [text, setText] = useState("");
  const [target, setTarget] = useState("hi");
  const [speechLang, setSpeechLang] = useState("en");
  const [file, setFile] = useState(null);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [transcriptLang, setTranscriptLang] = useState("");
  const [translation, setTranslation] = useState("");
  const [sentiment, setSentiment] = useState(null);
  const [summary, setSummary] = useState("");
  const [audioUrl, setAudioUrl] = useState("");
  const recorderRef = useRef(null);
  const chunksRef = useRef([]);

  useEffect(() => () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
  }, [audioUrl]);

  async function request(path, options = {}) {
    const response = await fetch(`${API}${path}`, options);
    if (!response.ok) {
      let message = `Request failed (${response.status})`;
      try { message = (await response.json()).detail || message; } catch {}
      throw new Error(message);
    }
    return response;
  }

  async function transcribe(selectedFile = file) {
    if (!selectedFile) return setError("Please record or choose an audio file first.");
    setBusy("transcribe"); setError(""); setNotice("");
    try {
      const data = new FormData();
      data.append("file", selectedFile, selectedFile.name || "recording.webm");
      const response = await request("/api/transcribe", { method: "POST", body: data });
      const result = await response.json();
      setText(result.text || "");
      setTranscriptLang(result.language || "unknown");
      const detected = result.language === "zh" ? "zh-CN" : result.language;
      if (LANGS.some(([code]) => code === detected)) setSpeechLang(detected);
      setNotice("Audio transcribed successfully.");
    } catch (e) { setError(e.message); }
    finally { setBusy(""); }
  }

  async function startRecording() {
    setError(""); setNotice("");
    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Audio recording is unavailable. Use localhost/HTTPS and a supported browser."); return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus") ? "audio/webm;codecs=opus" : "";
      const recorder = new MediaRecorder(stream, mime ? { mimeType: mime } : {});
      chunksRef.current = [];
      recorder.ondataavailable = (event) => { if (event.data.size) chunksRef.current.push(event.data); };
      recorder.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        const recorded = new File([blob], "recording.webm", { type: blob.type });
        setFile(recorded);
        stream.getTracks().forEach(track => track.stop());
        setRecording(false);
        transcribe(recorded);
      };
      recorderRef.current = recorder;
      recorder.start();
      setRecording(true);
    } catch (e) { setError(`Microphone error: ${e.message}`); }
  }

  function stopRecording() {
    if (recorderRef.current?.state === "recording") recorderRef.current.stop();
  }

  async function runNlp(kind) {
    if (!text.trim()) { setError("Enter text or transcribe audio first."); return; }
    setBusy(kind); setError(""); setNotice("");
    try {
      const payload = { text, target_language: target, language: speechLang };
      const response = await request(`/api/${kind}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (kind === "translate") setTranslation((await response.json()).translated_text);
      if (kind === "sentiment") setSentiment(await response.json());
      if (kind === "summarize") setSummary((await response.json()).summary);
      setNotice("Done.");
    } catch (e) { setError(e.message); }
    finally { setBusy(""); }
  }

  async function makeSpeech() {
    if (!text.trim()) { setError("Enter text first."); return; }
    setBusy("tts"); setError(""); setNotice("");
    try {
      const response = await request("/api/tts", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language: speechLang })
      });
      const blob = await response.blob();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
      setAudioUrl(URL.createObjectURL(blob));
      setNotice("Audio generated.");
    } catch (e) { setError(e.message); }
    finally { setBusy(""); }
  }

  const disabled = Boolean(busy);

  return (
    <main className="page">
      <header className="topbar">
        <div className="brand"><div className="brand-icon"><AudioLines /></div><div><b>VoxNLP</b><span>Multilingual Voice Assistant</span></div></div>
        <span className="status"><i /> AI workspace</span>
      </header>

      <section className="hero">
        <div className="eyebrow"><Sparkles size={15}/> SPEECH • LANGUAGE • INTELLIGENCE</div>
        <h1>Your voice, <em>understood.</em></h1>
        <p>Speak naturally, convert speech into text, and explore it with powerful NLP tools.</p>
      </section>

      <section className="workspace">
        <div className="panel input-panel">
          <div className="panel-head"><div><span className="step">01</span><h2>Voice input</h2></div><span className="muted">Record or upload</span></div>
          <div className="record-area">
            <button className={`record-button ${recording ? "recording" : ""}`} onClick={recording ? stopRecording : startRecording} disabled={disabled}>
              {recording ? <MicOff size={25}/> : <Mic size={25}/>}
            </button>
            <b>{recording ? "Recording… click to stop" : "Record your voice"}</b>
            <span>Allow microphone access when prompted</span>
          </div>
          <div className="or"><span>OR UPLOAD AUDIO</span></div>
          <label className="upload">
            <input type="file" accept="audio/*,.mp3,.wav,.m4a,.ogg,.webm" onChange={e => setFile(e.target.files?.[0] || null)}/>
            <span>{file ? file.name : "Choose an audio file"}</span><small>WAV, MP3, M4A, OGG, WEBM · max 20 MB</small>
          </label>
          <button className="primary full" onClick={() => transcribe()} disabled={disabled || !file}>
            {busy === "transcribe" ? "Transcribing…" : "Transcribe audio"}
          </button>
          {transcriptLang && <p className="hint">Detected speech language: <b>{transcriptLang}</b></p>}
        </div>

        <div className="panel text-panel">
          <div className="panel-head"><div><span className="step">02</span><h2>Transcript & text</h2></div><span className="muted">{text.length} characters</span></div>
          <textarea value={text} onChange={e => setText(e.target.value)} placeholder="Your transcript will appear here. You can also type or paste text…" />
          <div className="settings-row">
            <label>Speech / TTS language
              <select value={speechLang} onChange={e => setSpeechLang(e.target.value)}>
                {LANGS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
            </label>
            <label>Translate into
              <select value={target} onChange={e => setTarget(e.target.value)}>
                {LANGS.map(([code, name]) => <option key={code} value={code}>{name}</option>)}
              </select>
            </label>
          </div>
          <button className="secondary full" onClick={() => {setText("");setTranslation("");setSentiment(null);setSummary("");setTranscriptLang("");setError("");setNotice("");}} disabled={disabled}>Clear workspace</button>
        </div>
      </section>

      <section className="tools-section">
        <div className="section-title"><div><span className="step">03</span><h2>NLP tools</h2></div><p>Choose what you want to do with your text.</p></div>
        <div className="tool-grid">
          <Tool icon={<Languages/>} title="Translation" desc="Translate your text into another language." action="Translate text" loading={busy === "translate"} disabled={disabled || !text.trim()} onClick={() => runNlp("translate")}/>
          <Tool icon={<Sparkles/>} title="Sentiment analysis" desc="Classify the tone as positive, neutral, or negative." action="Analyze sentiment" loading={busy === "sentiment"} disabled={disabled || !text.trim()} onClick={() => runNlp("sentiment")}/>
          <Tool icon={<WandSparkles/>} title="Summarization" desc="Create a concise summary of longer text." action="Summarize text" loading={busy === "summarize"} disabled={disabled || !text.trim()} onClick={() => runNlp("summarize")}/>
          <Tool icon={<Volume2/>} title="Text-to-speech" desc="Generate spoken audio from your text." action="Generate speech" loading={busy === "tts"} disabled={disabled || !text.trim()} onClick={makeSpeech}/>
        </div>
      </section>

      {(translation || sentiment || summary || audioUrl || error || notice) && <section className="results">
        <div className="section-title"><div><span className="step">04</span><h2>Results</h2></div></div>
        {error && <div className="alert error">{error}</div>}
        {notice && <div className="alert success">{notice}</div>}
        {translation && <Result title="Translation" text={translation}/>}
        {sentiment && <div className="result-card"><h3>Sentiment analysis</h3><div className="sentiment"><b>{sentiment.label}</b><span>Confidence: {(sentiment.score * 100).toFixed(1)}%</span></div></div>}
        {summary && <Result title="Summary" text={summary}/>}
        {audioUrl && <div className="result-card"><h3>Generated speech</h3><audio controls src={audioUrl}/><a className="download" href={audioUrl} download="assistant-speech.mp3">Download MP3</a></div>}
      </section>}
      <footer>VoxNLP · Educational AI project · FastAPI + React</footer>
    </main>
  );
}

function Tool({icon,title,desc,action,onClick,disabled,loading}) {
  return <article className="tool-card"><div className="tool-icon">{icon}</div><h3>{title}</h3><p>{desc}</p><button className="secondary" onClick={onClick} disabled={disabled}>{loading ? "Processing…" : action}</button></article>;
}
function Result({title,text}) {
  return <div className="result-card"><h3>{title}</h3><p>{text}</p></div>;
}
