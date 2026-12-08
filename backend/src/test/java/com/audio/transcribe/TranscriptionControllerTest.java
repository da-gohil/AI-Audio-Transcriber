package com.audio.transcribe;

import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.ai.audio.transcription.AudioTranscription;
import org.springframework.ai.audio.transcription.AudioTranscriptionPrompt;
import org.springframework.ai.audio.transcription.AudioTranscriptionResponse;
import org.springframework.ai.openai.OpenAiAudioTranscriptionModel;
import org.springframework.ai.openai.OpenAiAudioTranscriptionOptions;
import org.springframework.ai.retry.NonTransientAiException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.io.File;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(TranscriptionController.class)
class TranscriptionControllerTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private OpenAiAudioTranscriptionModel transcriptionModel;

    private static MockMultipartFile audio(String filename, byte[] content) {
        return new MockMultipartFile("file", filename, "audio/mpeg", content);
    }

    @Test
    void returnsTranscriptAndDeletesTempFile() throws Exception {
        when(transcriptionModel.call(any(AudioTranscriptionPrompt.class)))
                .thenReturn(new AudioTranscriptionResponse(new AudioTranscription("hello world")));

        mockMvc.perform(multipart("/api/transcribe").file(audio("clip.MP3", new byte[]{1, 2, 3})).param("language", "en"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.text").value("hello world"));

        ArgumentCaptor<AudioTranscriptionPrompt> prompt = ArgumentCaptor.forClass(AudioTranscriptionPrompt.class);
        verify(transcriptionModel).call(prompt.capture());
        File sent = prompt.getValue().getInstructions().getFile();
        assertThat(sent.getName()).endsWith(".mp3");
        assertThat(((OpenAiAudioTranscriptionOptions) prompt.getValue().getOptions()).getLanguage()).isEqualTo("en");
        assertThat(sent).doesNotExist();
    }

    @Test
    void deletesTempFileWhenTranscriptionFails() throws Exception {
        ArgumentCaptor<AudioTranscriptionPrompt> prompt = ArgumentCaptor.forClass(AudioTranscriptionPrompt.class);
        when(transcriptionModel.call(prompt.capture())).thenThrow(new NonTransientAiException("401 Unauthorized"));

        mockMvc.perform(multipart("/api/transcribe").file(audio("clip.wav", new byte[]{1})))
                .andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.detail").value("The transcription service failed. Please try again."));

        assertThat(prompt.getValue().getInstructions().getFile()).doesNotExist();
    }

    @Test
    void rejectsEmptyFile() throws Exception {
        mockMvc.perform(multipart("/api/transcribe").file(audio("clip.mp3", new byte[0])))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("Uploaded file is empty."));

        verify(transcriptionModel, never()).call(any(AudioTranscriptionPrompt.class));
    }

    @Test
    void rejectsUnsupportedExtension() throws Exception {
        mockMvc.perform(multipart("/api/transcribe").file(audio("notes.txt", new byte[]{1})))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value(
                        "Unsupported file type. Supported: flac, m4a, mp3, mp4, mpeg, mpga, oga, ogg, wav, webm"));

        verify(transcriptionModel, never()).call(any(AudioTranscriptionPrompt.class));
    }

    @Test
    void rejectsInvalidLanguage() throws Exception {
        mockMvc.perform(multipart("/api/transcribe").file(audio("clip.mp3", new byte[]{1})).param("language", "english"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.detail").value("language must be a 2-letter ISO-639-1 code, e.g. \"en\"."));

        verify(transcriptionModel, never()).call(any(AudioTranscriptionPrompt.class));
    }

    @Test
    void allowsConfiguredCorsOrigin() throws Exception {
        when(transcriptionModel.call(any(AudioTranscriptionPrompt.class)))
                .thenReturn(new AudioTranscriptionResponse(new AudioTranscription("ok")));

        mockMvc.perform(multipart("/api/transcribe").file(audio("clip.mp3", new byte[]{1}))
                        .header("Origin", "http://localhost:5173"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", "http://localhost:5173"));
    }
}
