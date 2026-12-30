import { describe, expect, it } from 'vitest';

import { signInWords } from './sign-in-words';

const no = (code: string | undefined, status: number, name = 'AuthApiError') => ({ name, code, status });

describe('why she could not come in', () => {
  it('tells whoever uses Google on the web how to get a password', () => {
    expect(signInWords(no('invalid_credentials', 400))).toMatch(/Google.*«He olvidado la contraseña»/u);
  });
  it.each([
    ['no signal', no(undefined, 0, 'AuthRetryableFetchError'), /conexión/u],
    ['an address to confirm', no('email_not_confirmed', 400), /confirmar tu correo/u],
    ['too many tries', no('over_request_rate_limit', 429), /Demasiados intentos/u],
    ['anything else', no('unexpected_failure', 500), /No hemos podido entrar/u],
    ['nothing at all', null, /No hemos podido entrar/u],
  ])('does not blame the password for %s', (_, error, words) => {
    expect(signInWords(error)).toMatch(words);
    expect(signInWords(error)).not.toMatch(/no coinciden/u);
  });
});
