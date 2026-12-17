"use client";

import { Button } from "@/components/ui";

export function OfflineRetryButton() {
  return (
    <Button
      type="button"
      variant="coral"
      size="md"
      onClick={() => window.location.reload()}
    >
      Coba lagi
    </Button>
  );
}
