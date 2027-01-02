import {
  buildStoredMomentsZip,
  crc32,
  extensionForContentType,
  safeZipEntryName,
} from "./moments-downloads";

describe("Moments bulk download zip writer", () => {
  it("builds a valid stored zip with safe unique filenames", () => {
    const bytesA = Buffer.from("alpha-jpeg-bytes", "utf8");
    const bytesB = Buffer.from("beta-png-bytes", "utf8");
    const zip = buildStoredMomentsZip([
      { name: "../MOM-A1A1A1A1A1.jpg", bytes: bytesA },
      { name: "MOM-B2B2B2B2B2.png", bytes: bytesB },
    ]);
    expect(zip.subarray(0, 4).toString("hex")).toBe("504b0304");
    expect(zip.includes(Buffer.from("MOM-A1A1A1A1A1.jpg"))).toBe(true);
    expect(zip.includes(Buffer.from("MOM-B2B2B2B2B2.png"))).toBe(true);
    expect(zip.includes(bytesA)).toBe(true);
    expect(zip.includes(bytesB)).toBe(true);
    expect(zip.subarray(-22, -18).toString("hex")).toBe("504b0506");
    expect(crc32(bytesA)).toBe(crc32(Buffer.from(bytesA)));
    expect(safeZipEntryName("../../evil name?.jpg")).toBe("evil_name_.jpg");
    expect(extensionForContentType("image/png")).toBe("png");
    expect(extensionForContentType("image/webp")).toBe("webp");
    expect(extensionForContentType("image/jpeg")).toBe("jpg");
  });

  it("rejects empty, duplicate and oversized zip entry lists", () => {
    expect(() => buildStoredMomentsZip([])).toThrow("zip_requires_files");
    expect(() =>
      buildStoredMomentsZip([
        { name: "same.jpg", bytes: Buffer.from("a") },
        { name: "same.jpg", bytes: Buffer.from("b") },
      ]),
    ).toThrow("zip_duplicate_name");
    expect(() =>
      buildStoredMomentsZip(
        Array.from({ length: 501 }, (_, index) => ({
          name: `photo-${index}.jpg`,
          bytes: Buffer.from("a"),
        })),
      ),
    ).toThrow("zip_too_many_files");
  });
});
