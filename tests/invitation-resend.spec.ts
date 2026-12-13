import { resendEligibility } from "../apps/server/src/modules/organisation/application/invitation-resend";

const unconfirmed = {
  email: "pending@example.com",
  emailConfirmedAt: null,
  invitedAt: "2026-12-01T10:00:00Z",
};

describe("resend invitation eligibility", () => {
  it("allows a recent unconfirmed invitation", () => {
    const result = resendEligibility({ membershipStatus: "active", authUser: unconfirmed });
    expect(result).toEqual({
      ok: true,
      email: "pending@example.com",
      invitedAt: "2026-12-01T10:00:00Z",
    });
  });

  it("allows an expired unconfirmed invitation", () => {
    const result = resendEligibility({
      membershipStatus: "active",
      authUser: { ...unconfirmed, invitedAt: "2025-01-01T00:00:00Z" },
    });
    expect(result.ok).toBe(true);
  });

  it("refuses an already accepted account", () => {
    const result = resendEligibility({
      membershipStatus: "active",
      authUser: { ...unconfirmed, emailConfirmedAt: "2026-12-02T10:00:00Z" },
    });
    expect(result).toMatchObject({ ok: false, code: "invitation_already_accepted" });
  });

  it("refuses inactive memberships", () => {
    expect(
      resendEligibility({ membershipStatus: "suspended", authUser: unconfirmed }),
    ).toMatchObject({ ok: false, code: "membership_inactive" });
    expect(resendEligibility({ membershipStatus: "revoked", authUser: unconfirmed })).toMatchObject(
      { ok: false, code: "membership_inactive" },
    );
  });

  it("refuses when no Auth user exists", () => {
    expect(resendEligibility({ membershipStatus: "active", authUser: null })).toMatchObject({
      ok: false,
      code: "auth_user_missing",
    });
    expect(
      resendEligibility({
        membershipStatus: "active",
        authUser: { ...unconfirmed, email: null },
      }),
    ).toMatchObject({ ok: false, code: "auth_user_missing" });
  });
});
