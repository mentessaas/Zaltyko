/** Supabase answers in English; whoever signs in reads Spanish. Anything unknown gets a plain sentence, never the raw text. */
const WORDS: Array<[codes: string[], text: RegExp, words: string]> = [
  [["invalid_credentials"], /invalid login credentials/i, "El correo o la contraseña no coinciden."],
  [["email_not_confirmed"], /email not confirmed/i, "Falta confirmar tu correo: abre el enlace que te enviamos al crear la cuenta."],
  [["user_already_exists", "email_exists"], /already (been )?registered/i, "Ese correo ya tiene cuenta. Inicia sesión o recupera la contraseña."],
  [["over_email_send_rate_limit", "over_request_rate_limit"], /security purposes|rate limit|too many requests/i, "Demasiados intentos seguidos. Espera un minuto y vuelve a probar."],
  [["weak_password"], /password should/i, "Esa contraseña es fácil de adivinar. Prueba con otra más larga."],
  [["email_address_invalid"], /email address .* invalid|unable to validate email/i, "Ese correo no parece correcto. Revísalo."],
];

export function authErrorWords(error: { code?: string; status?: number; message?: string }): string {
  const known = WORDS.find(([codes, text]) => (error.code ? codes.includes(error.code) : false) || text.test(error.message ?? ""));
  if (known) return known[2];
  if (error.status === 429) return WORDS[3][2];
  return "No hemos podido hacerlo. Vuelve a intentarlo en un momento.";
}
