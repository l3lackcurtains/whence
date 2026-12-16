import { describe, expect, it } from "vitest";
import { mimeFor } from "./mime";

describe("mimeFor", () => {
  it("prefers the extension", () => {
    expect(mimeFor("photo.JPG", "")).toBe("image/jpeg");
    expect(mimeFor("clip.mp4", "application/octet-stream")).toBe("video/mp4");
    expect(mimeFor("story.txt", "")).toBe("text/plain");
    expect(mimeFor("README.md", "")).toBe("text/markdown");
  });
  it("falls back to a supported declared type", () => {
    expect(mimeFor("noext", "image/png")).toBe("image/png");
  });
  it("refuses unknown types", () => {
    expect(mimeFor("notes.docx", "application/zip")).toBeNull();
    expect(mimeFor("a", "")).toBeNull();
  });
});
