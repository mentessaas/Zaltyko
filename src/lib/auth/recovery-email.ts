/**
 * Asks for the email to choose a new password. Without an address it goes to
 * the account that is signed in. No Auth SDK: an invitation page does not load one.
 */
export async function askForRecoveryEmail(input: {
  email?: string;
  next: string;
}): Promise<"asked" | "wait" | "failed"> {
  try {
    const response = await fetch("/api/auth/password-recovery", {
      method: "POST",
      cache: "no-store",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    if (response.ok) return "asked";
    return response.status === 429 ? "wait" : "failed";
  } catch {
    return "failed";
  }
}
