package com.audio.transcribe;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.ai.audio.transcription.AudioTranscriptionPrompt;
import org.springframework.ai.openai.OpenAiAudioTranscriptionModel;
import org.springframework.ai.openai.OpenAiAudioTranscriptionOptions;
import org.springframework.ai.retry.NonTransientAiException;
import org.springframework.ai.retry.TransientAiException;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.client.RestClientException;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;

/** Transcribes uploaded audio files with OpenAI Whisper. */
@RestController
@RequestMapping("/api/transcribe")
public class TranscriptionController {

    /** File types accepted by the Whisper API. */
    static final List<String> SUPPORTED_EXTENSIONS =
            List.of("flac", "m4a", "mp3", "mp4", "mpeg", "mpga", "oga", "ogg", "wav", "webm");

    private static final Logger log = LoggerFactory.getLogger(TranscriptionController.class);

    private final OpenAiAudioTranscriptionModel transcriptionModel;

    public TranscriptionController(OpenAiAudioTranscriptionModel transcriptionModel) {
        this.transcriptionModel = transcriptionModel;
    }

    public record TranscriptionResponse(String text) {}

    /**
     * @param language optional ISO-639-1 code (e.g. "en"); Whisper auto-detects when omitted
     */
    @PostMapping
    public TranscriptionResponse transcribe(@RequestParam("file") MultipartFile file,
                                            @RequestParam(required = false) String language) throws IOException {
        if (file.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Uploaded file is empty.");
        }
        if (language != null && !language.matches("[a-z]{2}")) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "language must be a 2-letter ISO-639-1 code, e.g. \"en\".");
        }
        String extension = StringUtils.getFilenameExtension(file.getOriginalFilename());
        if (extension == null || !SUPPORTED_EXTENSIONS.contains(extension.toLowerCase(Locale.ROOT))) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Unsupported file type. Supported: " + String.join(", ", SUPPORTED_EXTENSIONS));
        }

        // Whisper detects the audio format from the file extension, so keep the original one.
        Path tempFile = Files.createTempFile("audio-", "." + extension.toLowerCase(Locale.ROOT));
        try {
            file.transferTo(tempFile);
            var options = OpenAiAudioTranscriptionOptions.builder()
                    .language(language)
                    .temperature(0f)
                    .build();
            var response = transcriptionModel.call(
                    new AudioTranscriptionPrompt(new FileSystemResource(tempFile), options));
            return new TranscriptionResponse(response.getResult().getOutput());
        } finally {
            Files.deleteIfExists(tempFile);
        }
    }

    @ExceptionHandler({NonTransientAiException.class, TransientAiException.class, RestClientException.class})
    ProblemDetail handleTranscriptionFailure(RuntimeException e) {
        log.error("Transcription request to OpenAI failed", e);
        return ProblemDetail.forStatusAndDetail(HttpStatus.BAD_GATEWAY,
                "The transcription service failed. Please try again.");
    }
}
