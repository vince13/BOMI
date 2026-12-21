"use client";

import { useEffect, useState } from "react";

export function OfflineNotice() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener("online", sync);
    window.addEventListener("offline", sync);
    return () => {
      window.removeEventListener("online", sync);
      window.removeEventListener("offline", sync);
    };
  }, []);

  if (!offline) return null;

  return (
    <p
      role="status"
      className="sticky top-0 z-[60] bg-[#0e1a24] px-4 py-2 text-center text-sm text-[#f7f3ec]"
    >
      BOMI needs a network connection. Edits are saved only after an online save succeeds.
    </p>
  );
}
