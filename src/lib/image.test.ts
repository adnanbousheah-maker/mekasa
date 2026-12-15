import { afterEach, describe, expect, it, vi } from "vitest";
import { compressImage, fitWithin, photoFileName } from "./image";

describe("fitWithin", () => {
  it("scales the longest side down and keeps the ratio", () => {
    expect(fitWithin(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(3000, 4000, 2000)).toEqual({ width: 1500, height: 2000 });
  });

  it("never enlarges a small photo", () => {
    expect(fitWithin(800, 600, 2000)).toEqual({ width: 800, height: 600 });
  });
});

describe("compressImage", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("draws the photo smaller, and falls back to JPEG when the phone cannot make WebP", async () => {
    const close = vi.fn();
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 4000, height: 3000, close }));
    const drawImage = vi.fn();
    const out = new Blob(["x"], { type: "image/jpeg" });
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as never);
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation(function (
      this: HTMLCanvasElement,
      cb,
    ) {
      cb(out);
    });

    await expect(compressImage(new Blob(["raw"]))).resolves.toBe(out);
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 1600, 1200);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), "image/webp", 0.72);
    expect(toBlob).toHaveBeenCalledWith(expect.any(Function), "image/jpeg", 0.72);
    expect(close).toHaveBeenCalled();
  });

  it("keeps the WebP when the phone makes one", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 10, height: 10, close: vi.fn() }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as never);
    const webp = new Blob(["w"], { type: "image/webp" });
    const toBlob = vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => cb(webp));
    await expect(compressImage(new Blob(["raw"]), 1280, 0.65)).resolves.toBe(webp);
    expect(toBlob).toHaveBeenCalledTimes(1);
  });

  it("fails clearly when the photo cannot be encoded", async () => {
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 10, height: 10, close: vi.fn() }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toBlob").mockImplementation((cb) => cb(null));
    await expect(compressImage(new Blob(["raw"]))).rejects.toThrow("Could not encode the photo");
  });
});

describe("photoFileName", () => {
  it("names the file by its type", () => {
    expect(photoFileName("photo", "image/webp")).toBe("photo.webp");
    expect(photoFileName("photo", "image/jpeg")).toBe("photo.jpg");
  });
});
