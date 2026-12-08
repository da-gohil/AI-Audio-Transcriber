# AI Audio Transcriber

[![CI](https://github.com/da-gohil/AI-Audio-Transcriber/actions/workflows/ci.yml/badge.svg)](https://github.com/da-gohil/AI-Audio-Transcriber/actions/workflows/ci.yml)

Upload an audio file in the browser and get a text transcript back, powered by OpenAI Whisper. Copy it or download it as a `.txt` file.

![Transcript result screen (sample transcript)](docs/screenshot.png)

```
React (Vite)  ── multipart POST /api/transcribe ──▶  Spring Boot  ──▶  OpenAI Whisper
 frontend/     ◀──────── { "text": "..." } ────────   backend/          (via Spring AI)
```

| Part | Stack |
|------|-------|
| `frontend/` | React 19, Vite, Vitest + Testing Library |
| `backend/` | Java 25, Spring Boot 3.5, Spring AI 1.0 (OpenAI), JUnit 5 + MockMvc |

## Features

- Upload flac, m4a, mp3, mp4, mpeg, mpga, oga, ogg, wav or webm files up to 25 MB. Whisper detects the language automatically.
- Copy the transcript to the clipboard, or download it as `<audio-name>.txt`.
- Every state is handled: no file yet, invalid file, transcribing (with a loading skeleton), result, no speech detected, server error and network error.
- Accessible: labelled controls, visible focus rings, a logical tab order, errors announced to screen readers, and reduced motion respected.
- Responsive single-column layout, tested at 375 px and 1440 px.

## Running locally

**Prerequisites:** JDK 25, Node 22+, and an [OpenAI API key](https://platform.openai.com/api-keys).

```bash
# 1. Backend (http://localhost:8080)
cd backend
export OPENAI_API_KEY=sk-...
./mvnw spring-boot:run

# 2. Frontend (http://localhost:5173), in a second terminal from the repo root
cd frontend
npm ci
npm run dev
```

## API

`POST /api/transcribe` (`multipart/form-data`)

| Field | Required | Description |
|-------|----------|-------------|
| `file` | yes | Audio file, max 25 MB: flac, m4a, mp3, mp4, mpeg, mpga, oga, ogg, wav, webm |
| `language` | no | 2-letter ISO-639-1 code such as `en`. Whisper auto-detects the language when omitted. |

```bash
curl -F file=@clip.mp3 http://localhost:8080/api/transcribe
# 200 {"text":"Hello world."}
```

Errors are returned as [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457) problem details, e.g. `400 {"status":400,"detail":"Uploaded file is empty.", ...}`.

| Status | When |
|--------|------|
| 400 | Empty file, unsupported file type, or invalid `language` |
| 413 | File larger than 25 MB |
| 502 | OpenAI request failed (bad key, outage, rate limit, timeout) |

## Configuration

| Variable | Default | Used by |
|----------|---------|---------|
| `OPENAI_API_KEY` | (required) | backend |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:5173` | backend; comma-separated list of allowed frontends |
| `VITE_API_URL` | `http://localhost:8080` | frontend, read at build time, e.g. `VITE_API_URL=https://api.example.com npm run build` |

## Project layout

```
backend/
  src/main/java/com/audio/transcribe/
    TranscriptionController.java   # endpoint: validation, temp file, Whisper call, error mapping
    WebConfig.java                 # CORS from configuration
  src/main/resources/application.properties
  src/test/java/...                # MockMvc controller tests + context/config test
frontend/
  src/AudioUploader.jsx            # the whole UI: upload, states, copy/download
  src/AudioUploader.test.jsx       # Vitest + Testing Library tests
  src/App.css                      # design tokens and styles
.github/workflows/ci.yml           # backend verify + frontend lint/test/build
```

## Tests

```bash
(cd backend && ./mvnw verify)                                    # no API key needed; OpenAI is mocked
(cd frontend && npm ci && npm run lint && npm test && npm run build)
```

- **Backend:** checks success, temp-file deletion on both success and failure, extension handling, empty or unsupported files, invalid `language`, the mapping of OpenAI failures to 502, CORS, and that the retry limits are applied.
- **Frontend:** checks validation, the upload request, the loading lock, no-speech, server and network errors, copy (success and failure), download, and that cancelling the file picker keeps the current result.

CI runs both suites on every push to `main` and on every pull request ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

## Design notes

- Uploads are written to a temp file that keeps the original extension (Whisper detects the format from it) and is deleted in a `finally` block, even when the OpenAI call fails.
- Calls to OpenAI fail fast. They are tried at most twice with a backoff of up to 10 s, and have a 10 s connect timeout and a 120 s read timeout. Spring AI's defaults (10 attempts with up to 3-minute waits) could hold a single request for about 19 minutes.
- Upstream failures are logged on the server and returned to the client as a generic 502, so provider error details are never shown to users.
- File type and size are checked in the browser for quick feedback, and again on the server, which is the check that counts. The frontend's list of allowed types has a comment pointing at the backend list, which must stay in sync with it.
- The frontend has no runtime dependencies besides React. It uses the browser's built-in `fetch` instead of an HTTP client library.

## Known limitations

- **No authentication or rate limiting.** Anyone who can reach the backend can spend your OpenAI credit. Put it behind auth and a rate limiter before deploying it publicly.
- **Synchronous requests.** Each transcription holds a request thread until Whisper responds. A job queue with polling or WebSockets would scale better for long files.
- **25 MB cap** (OpenAI's limit). Longer recordings would need to be split into chunks.
- **120 s read timeout.** It has not been tested against very long recordings close to 25 MB. Raise `spring.http.client.read-timeout` if those time out.
- **Copy needs HTTPS or localhost.** Browsers only expose the Clipboard API on secure origins. Elsewhere, the button shows "Copy failed" and Download still works.
