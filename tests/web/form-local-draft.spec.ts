/** @jest-environment jsdom */

import {
  clearLocalFormDraft,
  localFormDraftKey,
  readLocalFormDraft,
  writeLocalFormDraft,
} from "../../apps/web/src/lib/form-local-draft";

describe("form local draft storage", () => {
  const formId = "11111111-1111-4111-8111-111111111111";

  beforeEach(() => {
    clearLocalFormDraft(formId);
  });

  it("round-trips draft data in localStorage", () => {
    writeLocalFormDraft({
      formId,
      revision: 2,
      data: { items: [{ description: "Rice" }] },
      savedAt: Date.now(),
    });
    const draft = readLocalFormDraft(formId);
    expect(draft?.revision).toBe(2);
    expect(draft?.data).toEqual({ items: [{ description: "Rice" }] });
    clearLocalFormDraft(formId);
    expect(readLocalFormDraft(formId)).toBeNull();
    expect(localFormDraftKey(formId)).toContain(formId);
  });
});