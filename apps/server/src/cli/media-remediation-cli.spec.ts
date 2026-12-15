import { parseMediaRemediationArgs, runMediaRemediationCli } from "./media-remediation-cli";

describe("legacy media remediation CLI safety options", () => {
  it("defaults to dry-run", () => {
    expect(parseMediaRemediationArgs([])).toEqual({
      mode: "dry_run",
      reportPath: undefined,
      limit: 500,
      confirmPublicBucket: undefined,
    });
  });

  it("requires explicit bucket confirmation for apply mode", () => {
    expect(() => parseMediaRemediationArgs(["--apply"])).toThrow(/confirm-public-bucket/);
    expect(
      parseMediaRemediationArgs([
        "--apply",
        "--confirm-public-bucket",
        "bomi-public-bucket",
        "--report=/tmp/report.json",
        "--limit",
        "50",
      ]),
    ).toEqual({
      mode: "apply",
      reportPath: "/tmp/report.json",
      limit: 50,
      confirmPublicBucket: "bomi-public-bucket",
    });
  });

  it("rejects conflicting or unknown flags and invalid limits", () => {
    expect(() => parseMediaRemediationArgs(["--apply", "--dry-run"])).toThrow(/either/);
    expect(() => parseMediaRemediationArgs(["--unknown"])).toThrow(/Unknown/);
    expect(() => parseMediaRemediationArgs(["--limit", "0"])).toThrow(/limit/);
    expect(() => parseMediaRemediationArgs(["--limit", "2001"])).toThrow(/limit/);
    expect(() => parseMediaRemediationArgs(["--report"])).toThrow(/report/);
    expect(parseMediaRemediationArgs(["--orphan-inventory"])).toEqual({
      mode: "orphan_inventory",
      reportPath: undefined,
      limit: 500,
      confirmPublicBucket: undefined,
    });
    expect(() => parseMediaRemediationArgs(["--orphan-inventory", "--apply"])).toThrow(
      /dry-run only/,
    );
  });

  it("refuses apply without owner approval/confirmation and dry-run without admin DB URL", async () => {
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const baseEnv = {
        COMMERCE_PUBLIC_MEDIA_BUCKET: "bomi-public-media",
        R2_BUCKET: "bomi-evidence-dev",
        DATABASE_ADMIN_URL: "postgresql://127.0.0.1:1/not-connected",
      };
      await expect(
        runMediaRemediationCli(
          ["--apply", "--confirm-public-bucket", "bomi-public-media"],
          baseEnv,
        ),
      ).resolves.toBe(2);
      expect(String(errorSpy.mock.calls.at(-1)?.[0])).toContain("HOSTED_EXECUTION_APPROVED");
      await expect(
        runMediaRemediationCli(["--dry-run"], {
          COMMERCE_PUBLIC_MEDIA_BUCKET: "bomi-public-media",
          R2_BUCKET: "bomi-evidence-dev",
        }),
      ).resolves.toBe(2);
      expect(String(errorSpy.mock.calls.at(-1)?.[0])).toContain("DATABASE_ADMIN_URL");
    } finally {
      errorSpy.mockRestore();
    }
  });
});
