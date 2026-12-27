"use client";

import { clubScope } from "@/components/club/ClubRoot";
import { useOfflineStatus } from "@/hooks/useOfflineStatus";
import { WifiOff } from "lucide-react";

export function OfflineBanner() {
  const { isOnline } = useOfflineStatus();

  if (isOnline) {
    return null;
  }

  // Not an error: she can go on working. It is painted by itself, outside any frame.
  return (
    <div className={clubScope}>
      <div
        data-offline-strip=""
        role="status"
        className="fixed left-0 right-0 top-0 z-50 flex items-center justify-center gap-2 bg-[#ffd08a] px-4 py-2 text-[15px] font-semibold text-[#161a3a]"
      >
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        Sin conexión a internet
      </div>
    </div>
  );
}

// Compact version for embedding in other banners
export function OfflineIndicator() {
  const { isOnline } = useOfflineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div className="inline-flex items-center gap-1.5 text-sm">
      <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
      <span>Offline</span>
    </div>
  );
}
