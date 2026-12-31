import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { authErrorWords } from "@/lib/auth/auth-error-words";

describe("what a person reads when sign-in or sign-up fails", () => {
  it.each([
    [{ code: "invalid_credentials", message: "Invalid login credentials" }, "El correo o la contraseña no coinciden."],
    [{ code: "email_not_confirmed", message: "Email not confirmed" }, /confirmar tu correo/],
    [{ code: "user_already_exists", message: "User already registered" }, /ya tiene cuenta/],
    [{ code: "over_email_send_rate_limit", message: "For security purposes, you can only request this after 40 seconds." }, /minuto/],
    [{ code: "over_request_rate_limit", status: 429, message: "signup_limit_reached" }, /una hora/],
    [{ status: 429 }, /minuto/],
    [{ status: 429, message: "Too many requests" }, /minuto/],
    [{ code: "weak_password", message: "Password should be at least 8 characters" }, /contraseña/],
    // Older answers of the server carry no code.
    [{ message: "Invalid login credentials" }, "El correo o la contraseña no coinciden."],
    [{ message: "User already registered" }, /ya tiene cuenta/],
  ])("%o", (error, words) => {
    expect(authErrorWords(error)).toMatch(words);
  });

  it("never passes on words it does not know", () => {
    expect(authErrorWords({ message: "Database error saving new user" })).toBe("No hemos podido hacerlo. Vuelve a intentarlo en un momento.");
  });

  it.each(["src/components/login-form.tsx", "src/components/RegisterForm.tsx", "src/components/register-form.tsx"])(
    "%s does not show the server's own words",
    (file) => {
      expect(readFileSync(file, "utf8")).not.toMatch(/(description|:)\s*:?\s*error\.message,/);
    }
  );
});
