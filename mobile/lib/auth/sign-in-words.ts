import type { AuthError } from '@supabase/supabase-js';

/** Why she could not come in. A no of the server is only blamed on her password when the server says so. */
export function signInWords(error: Pick<AuthError, 'name' | 'code' | 'status'> | null): string {
  if (error?.name === 'AuthRetryableFetchError') return 'No hay conexión. Vuelve a intentarlo cuando la tengas.';
  if (error?.code === 'email_not_confirmed') {
    return 'Antes tienes que confirmar tu correo: te enviamos un mensaje al crear la cuenta.';
  }
  if (error?.status === 429) return 'Demasiados intentos seguidos. Espera unos minutos y vuelve a probar.';
  if (error?.code === 'invalid_credentials') {
    // Whoever opened her account with Google has no password until she sets one, and the app only asks for a password.
    return 'El correo o la contraseña no coinciden. ¿Entras en la web con Google? Pulsa «He olvidado la contraseña» y ponte una para la app.';
  }
  return 'No hemos podido entrar. Vuelve a intentarlo.';
}
