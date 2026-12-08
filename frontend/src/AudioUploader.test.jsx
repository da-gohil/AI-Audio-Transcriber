import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import axios from "axios";
import AudioUploader from "./AudioUploader";

vi.mock("axios");

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

const selectFile = (file) =>
  fireEvent.change(screen.getByLabelText(/audio file/i), { target: { files: [file] } });

const transcribeButton = () => screen.getByRole("button", { name: /upload and transcribe/i });

describe("AudioUploader", () => {
  it("disables the button until a file is chosen", () => {
    render(<AudioUploader />);
    expect(transcribeButton()).toBeDisabled();
  });

  it("rejects unsupported file types", () => {
    render(<AudioUploader />);
    selectFile(new File(["x"], "notes.txt", { type: "text/plain" }));

    expect(screen.getByRole("alert")).toHaveTextContent(/unsupported file type/i);
    expect(transcribeButton()).toBeDisabled();
  });

  it("uploads the file and shows the transcript", async () => {
    axios.post.mockResolvedValue({ data: { text: "hello world" } });
    render(<AudioUploader />);
    selectFile(new File(["x"], "clip.mp3", { type: "audio/mpeg" }));
    fireEvent.click(transcribeButton());

    expect(await screen.findByText("hello world")).toBeInTheDocument();
    const [url, body] = axios.post.mock.calls[0];
    expect(url).toBe("http://localhost:8080/api/transcribe");
    expect(body.get("file").name).toBe("clip.mp3");
  });

  it("locks the file input while transcribing", async () => {
    let finish;
    axios.post.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    render(<AudioUploader />);
    selectFile(new File(["x"], "clip.mp3", { type: "audio/mpeg" }));
    fireEvent.click(transcribeButton());

    expect(screen.getByLabelText(/audio file/i)).toBeDisabled();
    finish({ data: { text: "done" } });
    expect(await screen.findByText("done")).toBeInTheDocument();
    expect(screen.getByLabelText(/audio file/i)).toBeEnabled();
  });

  it("says when no speech was detected", async () => {
    axios.post.mockResolvedValue({ data: { text: "" } });
    render(<AudioUploader />);
    selectFile(new File(["x"], "silence.wav", { type: "audio/wav" }));
    fireEvent.click(transcribeButton());

    expect(await screen.findByText("(No speech detected)")).toBeInTheDocument();
  });

  it("shows the server's error detail", async () => {
    axios.post.mockRejectedValue({ response: { data: { detail: "Uploaded file is empty." } } });
    render(<AudioUploader />);
    selectFile(new File(["x"], "clip.wav", { type: "audio/wav" }));
    fireEvent.click(transcribeButton());

    expect(await screen.findByRole("alert")).toHaveTextContent("Uploaded file is empty.");
  });
});
