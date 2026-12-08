package com.audio.transcribe;

import org.junit.jupiter.api.Test;
import org.springframework.ai.retry.autoconfigure.SpringAiRetryProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;

import java.time.Duration;

import static org.assertj.core.api.Assertions.assertThat;

// A dummy key lets the context start without real credentials (e.g. in CI).
@SpringBootTest(properties = "spring.ai.openai.api-key=test-key")
class AudioTranscribeApplicationTests {

	@Autowired
	private SpringAiRetryProperties retryProperties;

	@Test
	void retriesFailFastInsteadOfSpringAiDefaults() {
		assertThat(retryProperties.getMaxAttempts()).isEqualTo(2);
		assertThat(retryProperties.getBackoff().getMaxInterval()).isEqualTo(Duration.ofSeconds(10));
	}

}
