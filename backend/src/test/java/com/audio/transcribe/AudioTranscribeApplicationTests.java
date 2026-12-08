package com.audio.transcribe;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;

// A dummy key lets the context start without real credentials (e.g. in CI).
@SpringBootTest(properties = "spring.ai.openai.api-key=test-key")
class AudioTranscribeApplicationTests {

	@Test
	void contextLoads() {
	}

}
