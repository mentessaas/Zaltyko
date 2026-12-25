# ADR-0037 — An invitation asks for the mailbox again

- **Status:** proposed on 2026-12-24, with its code. No SQL and no new variable. One change of settings in Supabase is left as a candidate.
- **Related:** ADR-0036 (it lists this as a condition before opening accounts for coaches), `docs/producto/invitaciones-equipo.md`,
  `docs/producto/familias-acceso-y-avisos.md`, `docs/auth/google-and-password-recovery.md`.

## The hole

Anybody can open an account with somebody else's email and a password of his own. If the owner of that mailbox opens the confirmation link, or the
scanner of her mail does, the account is confirmed and **keeps his password**. When a club invites that email later, the invitation only asked whether
the mailbox had been confirmed once. She accepted in that same account, often through "Entrar con Google", and he read data of minors with his password.

The team and the families had the same gap: each had its own copy of the same check. Both are reproduced in `tests/canonical-team-access-pg.test.ts`
and `tests/family-access-pg.test.ts`.

Two more ways in were found on the way. In both he opens the account with **his own** mailbox or Google and then changes its email to hers, which her
scanner confirms too:

- his Google stays linked, and keeps opening the account;
- or he opens it with a link sent to his mailbox. It may have no password at all, and his session stays open. The security review found this one, and it
  was reproduced against a real Supabase Auth. So "has no password" proves nothing.

## Decision

### 1. Who is asked

When the invitation is opened, and again inside the transaction that accepts it, the server reads the account from `auth.users` and `auth.identities`:

| The account | What happens |
|---|---|
| Opened **before** the link was issued, with a password or with an identity of email | Asked for the proof. A Google next to it does not spare it |
| Only Google with that same verified email: no password and no identity of email | As before |
| Was opened after the link was issued | As before |
| Can be entered with a Google of another email, a phone or any other provider | Refused with the generic answer. A new password would not close that door |

"Issued" is `updated_at` of the pending invitation: a link sent again is a new link, and in the families it may even go to a corrected email.

### 2. What a fresh proof is

She opens the recovery email that Supabase sends to **the current email of the account**, and from there she chooses **a new password**. Not one or the
other: reading the mailbox does not take his password away, and a new password without the mailbox proves nothing.

Who only entered with links by email has no password yet: she chooses her first one the same way.

1. The invitation shows "Mándame el correo". `POST /api/auth/password-recovery` asks Supabase for the recovery email. The address comes from the
   session, never from the page.
2. The link in that email carries a **seal**: the time and an HMAC of the email and that time. It is not in any answer, so only who reads that mailbox
   has it. It lasts one hour. `/auth/callback` moves it to an `HttpOnly` cookie, so it never reaches a page or its telemetry. No route makes a seal in
   exchange for a link or a code: the code of Supabase is short and can be guessed. **With the emails of today the link itself lasts less**: Supabase
   counts five minutes from when it was asked for, as it already did. With the ones that wait in section 6 it lasts what its codes last, an hour.
3. `POST /api/auth/new-password` checks the session, the seal against the email the account has **at that moment**, and changes the password. The new
   one cannot be the old one: Supabase refuses it. Being signed in is not enough to open `/reset-password` any more; with a link that is late or used
   up, she reads so and asks for another with one press.
4. Every other session is closed, by us and again by Supabase in the same transaction that changes the password. Links already sent from that account
   (to change its email, for example) stop working too.
5. Only then is the proof written down.

Why a seal and not the way of signing in that Supabase writes in the session (`amr`): he can recover his own account in his own mailbox and change its
email afterwards. His session would still say "recovery". The seal names the mailbox.

"He olvidado la contraseña" goes through the same two routes, so whoever has just done it is not asked twice.

### 3. How it is recorded

In `auth.users.raw_app_meta_data`, as `mailbox_proof: { email, at }`. Only the server can write it, with the service role; nobody can from a session.
It needs no table and no SQL, and it goes away with the account. The invitation accepts it when the email is the one invited and `at` is not before the
link. One proof is good for every invitation that was waiting.

The club never learns any of this: neither the list of the team, nor the audit, nor an answer says that the account existed.

### 4. If the emails do not go out

Nobody gets in without the proof: there is no other way and support has none. The invitation is not used up. She reads that the email could not be sent
and that her invitation is still good; if it expires, the club sends another. Supabase sends these emails through Brevo's SMTP with a key of
its own, not the one that fails today for the notices, and on 2026-12-23 they were arriving. If the whole account of Brevo stops, these stop too. Who
cannot wait can be invited at another email.

### 5. Without telling whether an account exists

`/api/auth/password-recovery` answers the same for any address, also when Supabase refuses, because it only refuses for accounts that exist. The reason
is only in our log, without the address. Whoever is asked for the proof is already inside that account, so she learns nothing new. Limits: per network,
and per address without storing it; who is signed in has her own, so that nobody uses it up from outside. What we cannot hide is Supabase's own public
address, which refuses a second email too soon only for accounts that exist, nor how long an email takes to go out.

### 6. The links of the emails, and the scanners

`/auth/confirm` used to confirm with a GET, so a scanner could do it. It now keeps the link in an `HttpOnly` cookie and shows a button in
`/confirmar-correo`; only the button confirms, ten times at most in ten minutes per network. It accepts the confirmation of a new account and the
recovery, nothing else. It carries the seal that came in the email and never makes one.

**That alone changes nothing in production**: the emails of today do not point there. They point to Supabase (`{{ .ConfirmationURL }}`), which also
confirms with a GET. `supabase/templates/candidates/` has the two emails that point to our button. They are set by hand in Supabase, **only with
Elvis's yes**. Until then a scanner can still confirm an account, which by itself no longer gets into a club that invites that email later, and can use
up a recovery link, which then has to be asked for again. The address inside them comes out encoded: checked in a real email of Supabase Auth 2.188.1,
to be looked at once more in the test email of production.

## What is left out

- An account opened by somebody else **after** the link was issued, in the days it is valid and before her. It would need to know about the invitation.
  When she tries to open her account she cannot, recovers the password and closes it; not if she enters with Google or with a link by email. Asking
  everybody would close it, at the price of one more email for each new coach and each family.
- Who already entered a club before this change is not asked again.
- **A second step (TOTP)** that he adds to the account: Supabase then refuses the new password. She does not get in and he does not either; she is told
  to write to us. The app has no second step, so turning it off in Supabase (Authentication, Multi-Factor) avoids it. Not done.
- The key of a closed session is refused by our server at once, because it asks Supabase each time, but Supabase's own API takes it until it runs out,
  an hour at most.
- Passkeys, linking accounts by hand and phone sign-in come turned off in Supabase; nobody has looked at the panel of production for this change, and it
  has to be looked at. Passkeys are not an identity, so this check would not see them; and with linking by hand whoever is inside an account can remove
  its identity of email and make it look as if it only opened with Google. Read this again before turning any of them on.
- If the captcha of Supabase is turned on, `/api/auth/password-recovery` has to pass it, like every other form.
