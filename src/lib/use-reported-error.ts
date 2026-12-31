"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";

import { logger, redactError, redactSensitive } from "@/lib/logger";
import { reportScreenError } from "@/lib/report-screen-error";

/** What every error screen does with the error it shows: log it and send it, without personal data. */
export function useReportedError(error: Error & { digest?: string }): void {
  useEffect(() => {
    reportScreenError(error);
    // Log the error using logger and Sentry
    logger.error("Application error", error, {
      digest: error.digest,
      component: "ErrorBoundary",
    });

    // Capture to Sentry
    Sentry.captureException(redactError(error), {
      tags: {
        component: "ErrorBoundary",
        digest: error.digest,
      },
      extra: redactSensitive({
        component: "ErrorBoundary",
        digest: error.digest,
      }),
    });
  }, [error]);
}
