import { useState } from "react";

const API_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8080";
const MAX_FILE_SIZE_MB = 25;
// Must match TranscriptionController.SUPPORTED_EXTENSIONS on the backend.
const SUPPORTED_EXTENSIONS = ["flac", "m4a", "mp3", "mp4", "mpeg", "mpga", "oga", "ogg", "wav", "webm"];
const ACCEPT = SUPPORTED_EXTENSIONS.map((ext) => `.${ext}`).join(",");

function validate(file) {
  const extension = file.name.split(".").pop().toLowerCase();
  if (!SUPPORTED_EXTENSIONS.includes(extension)) {
    return `Unsupported file type. Supported: ${SUPPORTED_EXTENSIONS.join(", ")}.`;
  }
  if (file.size > MAX_FILE_SIZE_MB * 1024 * 1024) {
    return `File is larger than ${MAX_FILE_SIZE_MB} MB.`;
  }
  return null;
}

const formatSize = (bytes) =>
  bytes < 1024 * 1024 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export default function AudioUploader() {
  const [file, setFile] = useState(null);
  const [transcript, setTranscript] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [copyLabel, setCopyLabel] = useState("Copy");

  const handleFileChange = (e) => {
    const selected = e.target.files[0];
    // Some browsers clear the selection when the picker is cancelled; keep the current file and transcript.
    if (!selected) return;
    const validationError = validate(selected);
    setError(validationError ?? "");
    setFile(validationError ? null : selected);
    setTranscript(null);
  };

  const handleTranscribe = async () => {
    const formData = new FormData();
    formData.append("file", file);

    setLoading(true);
    setError("");
    setTranscript(null);
    try {
      const response = await fetch(`${API_URL}/api/transcribe`, { method: "POST", body: formData });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        setTranscript(data.text);
      } else {
        setError(data.detail ?? "Something went wrong on the server. Please try again.");
      }
    } catch {
      setError("Could not reach the transcription server.");
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(transcript);
      setCopyLabel("Copied");
    } catch {
      // The Clipboard API is missing on plain-HTTP origins and can be blocked by the browser.
      setCopyLabel("Copy failed");
    }
    setTimeout(() => setCopyLabel("Copy"), 2000);
  };

  const handleDownload = () => {
    const url = URL.createObjectURL(new Blob([transcript], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${file.name.replace(/\.[^.]+$/, "")}.txt`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <>
      <header className="topbar">
        <span className="wordmark">Transcribe</span>
      </header>

      <main className="page">
        <h1>Turn audio into text.</h1>
        <p className="lede">Upload a recording and get a transcript back in seconds, powered by OpenAI Whisper.</p>

        <section className="panel">
          <input
            id="audio-file"
            className="visually-hidden"
            type="file"
            accept={ACCEPT}
            onChange={handleFileChange}
            disabled={loading}
          />
          <label htmlFor="audio-file" className="file-picker">
            <span className="file-picker-title">
              <span className="visually-hidden">Audio file: </span>
              {file ? file.name : "Choose an audio file"}
            </span>
            <span className="file-picker-hint">
              {file
                ? `${formatSize(file.size)} · Click to change`
                : `MP3, WAV, M4A, FLAC and more · up to ${MAX_FILE_SIZE_MB} MB`}
            </span>
          </label>

          {error && (
            <p role="alert" className="error-message">
              {error}
            </p>
          )}

          <button className="primary-button" onClick={handleTranscribe} disabled={loading || !file}>
            {loading && <span className="spinner" aria-hidden="true" />}
            {loading ? "Transcribing..." : "Transcribe"}
          </button>
        </section>

        <section className="panel" aria-labelledby="transcript-title" aria-busy={loading}>
          <div className="result-header">
            <h2 id="transcript-title">Transcript</h2>
            {transcript && (
              <div className="actions">
                <button className="secondary-button" onClick={handleCopy}>
                  {copyLabel}
                </button>
                <button className="secondary-button" onClick={handleDownload}>
                  Download .txt
                </button>
              </div>
            )}
          </div>

          <div className="transcript" aria-live="polite">
            {loading ? (
              <div className="skeleton" aria-label="Transcribing">
                <span />
                <span />
                <span />
              </div>
            ) : transcript === null ? (
              <span className="placeholder">Your transcript will appear here.</span>
            ) : (
              transcript || <span className="placeholder">(No speech detected)</span>
            )}
          </div>
        </section>

        <p className="footnote">Uploads are deleted from the server as soon as the transcript is ready.</p>
      </main>
    </>
  );
}
