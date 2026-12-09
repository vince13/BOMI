"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { EntityOption } from "../lib/entity-options";
import { useToast } from "./ToastProvider";

export function WorkforceMemberLinkForm({
  memberOptions,
  userOptions,
}: {
  memberOptions: readonly EntityOption[];
  userOptions: readonly EntityOption[];
}) {
  const router = useRouter();
  const toast = useToast();
  const [memberId, setMemberId] = useState(memberOptions[0]?.id ?? "");
  const [userId, setUserId] = useState(userOptions[0]?.id ?? "");
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");

  async function link() {
    if (!memberId || !userId) return;
    setLoading(true);
    setMessage("");
    try {
      const response = await fetch(`/api/bomi/workforce/members/${memberId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json", "x-bomi-request": "1" },
        body: JSON.stringify({ userAccountId: userId }),
      });
      const result = (await response.json()) as { message?: string };
      if (!response.ok) {
        setMessage(result.message ?? "Link failed.");
        return;
      }
      setMessage("Login linked to staff record.");
      toast.success("Login linked to staff record.");
      router.refresh();
    } catch {
      setMessage("Link could not be completed.");
    } finally {
      setLoading(false);
    }
  }

  if (memberOptions.length === 0) {
    return (
      <p className="text-sm text-[var(--bomi-muted)]">
        All visible staff records already have a linked login, or none exist yet.
      </p>
    );
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <div>
        <label htmlFor="link-member" className="block text-sm font-medium">
          Staff without login
        </label>
        <select
          id="link-member"
          className="mt-1 w-full rounded border border-[var(--bomi-line)] bg-white px-2 py-2 text-sm"
          value={memberId}
          onChange={(event) => setMemberId(event.target.value)}
        >
          {memberOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="link-user" className="block text-sm font-medium">
          Tenant user account
        </label>
        <select
          id="link-user"
          className="mt-1 w-full rounded border border-[var(--bomi-line)] bg-white px-2 py-2 text-sm"
          value={userId}
          onChange={(event) => setUserId(event.target.value)}
        >
          {userOptions.map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      </div>
      <button
        type="button"
        className="w-fit rounded bg-[var(--bomi-ink)] px-4 py-2 text-sm text-white disabled:opacity-50 sm:col-span-2"
        disabled={loading || userOptions.length === 0}
        onClick={() => void link()}
      >
        {loading ? "Linking…" : "Link login"}
      </button>
      {message ? (
        <p className="text-sm sm:col-span-2" role="status">
          {message}
        </p>
      ) : null}
    </div>
  );
}