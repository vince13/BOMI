export interface ResendAuthUser {
  email: string | null;
  emailConfirmedAt: string | null;
  invitedAt: string | null;
}

export type ResendEligibility =
  | { ok: true; email: string; invitedAt: string | null }
  | { ok: false; code: string; message: string };

/**
 * Confirmed accounts are already accepted; only an existing unconfirmed account
 * is eligible. Expired invitations remain eligible for a new invite.
 */
export function resendEligibility(input: {
  membershipStatus: string;
  authUser: ResendAuthUser | null;
}): ResendEligibility {
  if (input.membershipStatus !== "active") {
    return {
      ok: false,
      code: "membership_inactive",
      message: "Reactivate the membership before resending an invitation.",
    };
  }
  if (!input.authUser?.email) {
    return {
      ok: false,
      code: "auth_user_missing",
      message: "No Supabase Auth user exists for this membership.",
    };
  }
  if (input.authUser.emailConfirmedAt) {
    return {
      ok: false,
      code: "invitation_already_accepted",
      message: "This account has already been accepted. Use password reset instead.",
    };
  }
  return { ok: true, email: input.authUser.email, invitedAt: input.authUser.invitedAt };
}
