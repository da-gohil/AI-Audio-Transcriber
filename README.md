# AI Audio Transcriber

[![CI](https://github.com/da-gohil/AI-Audio-Transcriber/actions/workflows/ci.yml/badge.svg)](https://github.com/da-gohil/AI-Audio-Transcriber/actions/workflows/ci.yml)

Upload an audio file in the browser and get a text transcript back, powered by OpenAI Whisper. Copy it or download it as a `.txt` file.

![Transcript result screen](docs/screenshot.png)

```
React (Vite)  ── multipart POST /api/transcribe ──▶  Spring Boot  ──▶  OpenAI Whisper
 frontend/     ◀──────── { "text": "..." } ────────   backend/          (via Spring AI)
```

| Part | Stack |
|------|-------|
| `frontend/` | React 19, Vite, Axios, Vitest + Testing Library |
| `backend/` | Java 25, Spring Boot 3.5, Spring AI 1.0 (OpenAI), JUnit 5 + MockMvc |

## Running locally

**Prerequisites:** JDK 25, Node 22+, and an [OpenAI API key](https://platform.openai.com/api-keys).

```bash
# 1. Backend (http://localhost:8080)
cd backend
export OPENAI_API_KEY=sk-...
./mvnw spring-boot:run

# 2. Frontend (http://localhost:5173), in a second terminal
cd frontend
npm ci
npm run dev
```

## API

`POST /api/transcribe` (`multipart/form-data`)

| Field | Required | Description |
|-------|----------|-------------|
| `file` | yes | Audio file, max 25 MB: flac, m4a, mp3, mp4, mpeg, mpga, oga, ogg, wav, webm |
| `language` | no | ISO-639-1 code such as `en`. Whisper auto-detects it when omitted. |

```bash
curl -F file=@clip.mp3 http://localhost:8080/api/transcribe
# 200 {"text":"Hello world."}
```

Errors are returned as [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) problem details, e.g. `400 {"status":400,"detail":"Uploaded file is empty.", ...}`.

| Status | When |
|--------|------|
| 400 | Empty file, unsupported file type, or invalid `language` |
| 413 | File larger than 25 MB |
| 502 | OpenAI request failed (bad key, outage, timeout) |

## Configuration

| Variable | Default | Used by |
|----------|---------|---------|
| `OPENAI_API_KEY` | (required) | backend |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | backend; comma-separated |
| `VITE_API_URL` | `http://localhost:8080` | frontend, at build time |

## Tests

```bash
cd backend && ./mvnw test                               # controller + context tests, no API key needed
cd frontend && npm test && npm run lint && npm run build
```

CI runs both suites on every push and pull request ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

## Design notes

- Uploads are written to a temp file that keeps the original extension (Whisper detects the format from it) and is deleted in a `finally` block, even when the OpenAI call fails.
- Upstream failures are logged on the server and returned to the client as a generic 502, so provider error details are never shown to users.
- File type and size are checked in the browser for quick feedback, and again on the server, which is the check that counts.

## Known limitations

- **No authentication or rate limiting.** Anyone who can reach the backend can spend your OpenAI credit. Put it behind auth and a rate limiter before deploying it publicly.
- **Synchronous requests.** Each transcription holds a request thread until Whisper responds. A job queue with polling or WebSockets would scale better for long files.
- **25 MB cap** (OpenAI's limit). Longer recordings would need to be split into chunks.
