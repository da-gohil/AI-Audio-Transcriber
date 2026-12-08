import { useState } from "react";
import axios from "axios";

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

export default function AudioUploader() {
  const [file, setFile] = useState(null);
  const [transcript, setTranscript] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleFileChange = (e) => {
    const selected = e.target.files[0] ?? null;
    const validationError = selected && validate(selected);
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
      const { data } = await axios.post(`${API_URL}/api/transcribe`, formData);
      setTranscript(data.text);
    } catch (err) {
      setError(err.response?.data?.detail ?? "Could not reach the transcription server.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="simple-app-container">
      <h1>Audio to Text Transcriber</h1>

      <div className="file-input-wrapper">
        <label htmlFor="audio-file">Audio file (max {MAX_FILE_SIZE_MB} MB)</label>
        <input id="audio-file" type="file" accept={ACCEPT} onChange={handleFileChange} disabled={loading} />
      </div>

      <button
        onClick={handleTranscribe}
        disabled={loading || !file}
        className="transcribe-button-simple"
      >
        {loading ? "Transcribing..." : "Upload and Transcribe"}
      </button>

      {file && (
        <p className="file-name-display">
          File selected: <strong>{file.name}</strong>
        </p>
      )}

      {error && (
        <p role="alert" className="error-message">
          {error}
        </p>
      )}

      <h2 className="result-title-simple">Transcription Result</h2>
      <div className="transcript-box-simple" aria-live="polite">
        {transcript === null ? (
          <span className="placeholder">The transcript will appear here.</span>
        ) : (
          transcript || <span className="placeholder">(No speech detected)</span>
        )}
      </div>
    </main>
  );
}
