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

const transcribeButton = () => screen.getByRole("button", { name: /^transcribe$/i });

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

  const transcribeClip = async () => {
    axios.post.mockResolvedValue({ data: { text: "hello world" } });
    render(<AudioUploader />);
    selectFile(new File(["x"], "meeting.notes.mp3", { type: "audio/mpeg" }));
    fireEvent.click(transcribeButton());
    await screen.findByText("hello world");
  };

  it("copies the transcript to the clipboard", async () => {
    const writeText = vi.fn().mockResolvedValue();
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    await transcribeClip();

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));

    expect(await screen.findByRole("button", { name: "Copied" })).toBeInTheDocument();
    expect(writeText).toHaveBeenCalledWith("hello world");
    vi.unstubAllGlobals();
  });

  it("shows on the button when copying fails", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn().mockRejectedValue(new Error("denied")) } });
    await transcribeClip();

    fireEvent.click(screen.getByRole("button", { name: "Copy" }));

    expect(await screen.findByRole("button", { name: "Copy failed" })).toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("downloads the transcript as a .txt named after the audio file", async () => {
    URL.createObjectURL = vi.fn(() => "blob:transcript");
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function () {
      expect(this.download).toBe("meeting.notes.txt");
      expect(this.href).toBe("blob:transcript");
    });
    await transcribeClip();

    fireEvent.click(screen.getByRole("button", { name: "Download .txt" }));

    expect(click).toHaveBeenCalledOnce();
    expect(await URL.createObjectURL.mock.calls[0][0].text()).toBe("hello world");
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:transcript");
  });

  it("hides copy and download until there is a transcript", () => {
    render(<AudioUploader />);
    expect(screen.queryByRole("button", { name: "Copy" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Download .txt" })).not.toBeInTheDocument();
  });
});
