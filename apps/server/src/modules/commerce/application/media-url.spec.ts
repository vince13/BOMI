import { normalizeMediaContentType, validateExternalMediaUrl } from "./media-url";

describe("external media URL validation", () => {
  it("accepts public HTTPS raster image URLs and rejects unsafe schemes", () => {
    expect(validateExternalMediaUrl("https://images.example.com/dish.jpg")).toMatchObject({
      ok: true,
    });
    expect(validateExternalMediaUrl("https://cdn.example.com/path/image.webp?v=2")).toMatchObject({
      ok: true,
    });
    for (const value of [
      "http://images.example.com/dish.jpg",
      "javascript:alert(1)",
      "data:image/png;base64,AAAA",
      "file:///etc/passwd",
      "ftp://images.example.com/dish.jpg",
      "",
      "not a url",
      "https://user:pass@images.example.com/dish.jpg",
    ]) {
      expect(validateExternalMediaUrl(value).ok).toBe(false);
    }
  });

  it("rejects loopback, private, local, IP literal and non-default-port destinations", () => {
    for (const value of [
      "https://localhost/dish.jpg",
      "https://foo.localhost/dish.jpg",
      "https://something.local/dish.jpg",
      "https://metadata.google.internal/latest",
      "https://127.0.0.1/dish.jpg",
      "https://10.0.0.5/dish.jpg",
      "https://172.16.0.1/dish.jpg",
      "https://192.168.1.5/dish.jpg",
      "https://169.254.169.254/latest/meta-data",
      "https://[::1]/dish.jpg",
      "https://[fc00::1]/dish.jpg",
      "https://8.8.8.8/dish.jpg",
      "https://images.example.com:8443/dish.jpg",
      "https://singlelabel/dish.jpg",
    ]) {
      expect(validateExternalMediaUrl(value).ok).toBe(false);
    }
    expect(validateExternalMediaUrl("https://images.example.com:443/dish.jpg").ok).toBe(true);
  });

  it("only allows supported raster image content types", () => {
    expect(normalizeMediaContentType("image/jpeg")).toBe("image/jpeg");
    expect(normalizeMediaContentType("IMAGE/PNG")).toBe("image/png");
    for (const value of ["image/svg+xml", "image/bmp", "text/html", "application/pdf", ""]) {
      expect(normalizeMediaContentType(value)).toBeNull();
    }
  });
});
