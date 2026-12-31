"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/components/ui/toast-provider";
import { AuthPageShell } from "@/components/auth/AuthPageShell";
import { useNewUi } from "@/lib/club-ui/new-ui";
import { isValidEmail, normalizeEmail } from "@/lib/validation/email-utils";
import { authErrorWords } from "@/lib/auth/auth-error-words";
import { checkPwnedPassword, PWNED_PASSWORD_MESSAGE } from "@/lib/security/pwned-password";
import { getRegistrationContinuationPath } from "@/lib/auth/registration-paths";
import { getNextRegistrationRoleIndex } from "@/lib/auth/registration-role-navigation";
import type { InvitationPath } from "@/lib/auth/kept-invitation";
import { useHydrated } from "@/lib/auth/use-hydrated";

  const ROLE_OPTIONS = [
  {
    value: "owner",
    label: "Dueño de academia",
    description: "Crear y gestionar una academia.",
  },
  {
    value: "coach",
    label: "Entrenador",
    description: "Tener perfil profesional y aceptar academias.",
  },
  {
    value: "parent",
    label: "Padre / tutor",
    description: "Seguir hijos y academias vinculadas.",
  },
  {
    value: "athlete",
    label: "Atleta",
    description: "Acceder a progreso, avisos e invitaciones.",
  },
  {
    value: "provider",
    label: "Proveedor",
    description: "Publicar productos o servicios en marketplace.",
  },
] as const;

type RegisterRole = (typeof ROLE_OPTIONS)[number]["value"];

const LEGAL_CONSENT_PROOF = "signup:register-form-v1";

export function RegisterForm({
  ownerEntry = false,
  coachEntry = false,
  coachAccounts = false,
  invitedTo,
  ownerConsentPolicyVersion = null,
  directoryDiscoveryEnabled = false,
  directoryClaimsEnabled = false,
}: {
  ownerEntry?: boolean;
  /** A coach opens an account of her own (ADR-0036). The server decides what comes next. */
  coachEntry?: boolean;
  /** Whether that account can be opened: the other door is shown. */
  coachAccounts?: boolean;
  /** The invitation she comes from and goes back to: no club, no trial and no terms of a club. */
  invitedTo?: InvitationPath;
  ownerConsentPolicyVersion?: string | null;
  directoryDiscoveryEnabled?: boolean;
  directoryClaimsEnabled?: boolean;
} = {}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const isHydrated = useHydrated();
  const directoryNext = isHydrated
    ? new URLSearchParams(window.location.search).get("next")
    : null;
  const directoryRegistration = !ownerEntry && !coachEntry && !invitedTo && Boolean(
    directoryNext && /^\/(academias|events|directorio)\//.test(directoryNext) &&
    !directoryNext.includes('\\')
  );
  const [role, setRole] = useState<RegisterRole>(
    coachEntry || invitedTo === "/staff/accept" ? "coach" : invitedTo ? "parent" : "owner"
  );
  const loginNext = directoryRegistration ? directoryNext : (invitedTo ?? null);
  const loginHref = loginNext ? `/auth/login?next=${encodeURIComponent(loginNext)}` : "/auth/login";
  const ownerConsentPolicyUnavailable =
    !directoryRegistration && role === "owner" && !ownerConsentPolicyVersion;
  const [termsAccepted, setTermsAccepted] = useState(false);
  const roleButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [signupOutcomeUnknown, setSignupOutcomeUnknown] = useState(false);
  const newUi = useNewUi();
  const router = useRouter();
  const supabase = createClient();
  const toast = useToast();

  /** What is wrong, next to where it is put right. The previous screens say it in a notice. */
  const [problem, setProblem] = useState<{ field: "fullName" | "email" | "password" | "termsAccepted"; text: string } | null>(null);
  const refuse = (field: NonNullable<typeof problem>["field"], title: string, text: string) => {
    if (!newUi) return toast.pushToast({ title, description: text, variant: "error" });
    setProblem({ field, text });
    document.querySelector<HTMLInputElement>(`input[name="${field}"]`)?.focus();
  };
  const wrong = (field: NonNullable<typeof problem>["field"]) =>
    problem?.field === field ? { "aria-invalid": true, "aria-describedby": `${field}-problem` } : {};
  const whatIsWrong = (field: NonNullable<typeof problem>["field"]) =>
    problem?.field === field ? (
      <p id={`${field}-problem`} role="alert" className="font-semibold text-club-due">
        {problem.text}
      </p>
    ) : null;

  const handleRoleKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    currentIndex: number
  ) => {
    const nextIndex = getNextRegistrationRoleIndex(
      event.key,
      currentIndex,
      ROLE_OPTIONS.length
    );
    if (nextIndex === null) return;

    event.preventDefault();
    const nextRole = ROLE_OPTIONS[nextIndex].value;
    setRole(nextRole);
    roleButtonRefs.current[nextIndex]?.focus();
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setProblem(null);

    if (ownerConsentPolicyUnavailable) {
      toast.pushToast({
        title: "No se pudo verificar la política vigente",
        description:
          "No crearemos la cuenta de dirección hasta poder comprobar los términos actuales. Inténtalo de nuevo más tarde.",
        variant: "error",
      });
      return;
    }

    if (!fullName.trim()) {
      refuse("fullName", "Nombre requerido", "Necesitamos tu nombre para crear la cuenta.");
      return;
    }

    if (!isValidEmail(email)) {
      refuse("email", "Correo inválido", "Usa un correo válido para continuar.");
      return;
    }

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) {
      refuse("email", "Correo inválido", "No pudimos interpretar ese correo.");
      return;
    }

    if (password.trim().length < 8) {
      refuse("password", "Contraseña demasiado corta", "Usa al menos 8 caracteres.");
      return;
    }

    if (!termsAccepted) {
      refuse("termsAccepted", "Aceptación necesaria", "Lee y acepta los términos y la política de privacidad para crear tu cuenta.");
      return;
    }

    // Verificar que la contraseña no aparezca en filtraciones públicas conocidas
    // (HaveIBeenPwned, k-anonymity). Falla en abierto si la API no responde —
    // el helper registra el caso y deja pasar al usuario.
    try {
      const pwned = await checkPwnedPassword(password);
      if (pwned.pwned) {
        refuse("password", "Contraseña comprometida", PWNED_PASSWORD_MESSAGE);
        return;
      }
    } catch {
      // Nunca bloquear el signup por un fallo del check (la API externa puede
      // estar caída); la política fail-open del helper ya cubre este caso,
      // pero un try/catch adicional protege contra errores inesperados.
    }

    setLoading(true);
    let signupPhase: "request_pending" | "account_created" | "session_confirmed" =
      "request_pending";
    try {
      const emailRedirectTo =
        typeof window !== "undefined"
          ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(loginNext ?? "/auth/redirect")}`
          : undefined;

      const { data, error } = await supabase.auth.signUp({
        email: normalizedEmail,
        password,
        options: {
          data: {
            full_name: fullName.trim(),
            initial_role: directoryRegistration ? undefined : role,
            directory_account: directoryRegistration,
            // Metadata is only a hand-off for the server-side consent record;
            // authorization must never rely on user-editable user_metadata.
            ...(!directoryRegistration &&
            role === "owner" &&
            ownerConsentPolicyVersion
              ? {
                  legal_consent_version: ownerConsentPolicyVersion,
                  legal_consent_proof: LEGAL_CONSENT_PROOF,
                }
              : {}),
          },
          emailRedirectTo,
        },
      });

      if (error) {
        toast.pushToast({
          title: "No pudimos crear la cuenta",
          description: authErrorWords(error),
          variant: "error",
          // It says what to do now: four seconds are not enough to read it.
          persistent: true,
        });
        return;
      }
      // With confirmation by e-mail on, a known address is no error: Supabase answers with
      // a made-up user without identities and sends nothing. Nobody should wait for that e-mail.
      if (!data.session && data.user?.identities?.length === 0) {
        refuse("email", "Ese correo ya tiene cuenta", authErrorWords({ code: "user_already_exists" }));
        return;
      }
      signupPhase = "account_created";

      // Signed in, the next screen says what comes now; a notice on top of it covers its button.
      if (!(newUi && data.session)) toast.pushToast({
        title: directoryRegistration ? "Cuenta del directorio creada" : role === "owner" ? "Cuenta creada; falta tu academia" : "Cuenta creada",
        description: directoryRegistration ? "Puedes consultar tus fichas y solicitar representación; no se ha creado una academia ni una suscripción." : data.session
          ? role === "owner"
            ? "Ahora configuraremos tu academia para que puedas empezar."
            : "Vamos a llevarte a tu espacio en Zaltyko."
          : role === "owner"
            ? "Revisa tu correo; después configuraremos tu academia."
            : "Revisa tu correo para confirmar la cuenta y entrar a tu espacio en Zaltyko.",
        variant: "success",
      });

      if (data.session) {
        signupPhase = "session_confirmed";
        if (directoryRegistration) {
          router.push(directoryNext!);
          return;
        }
        if (invitedTo) {
          router.push(invitedTo);
          return;
        }

        if (role === "owner") {
          const {
            data: { user },
            error: verificationError,
          } = await supabase.auth.getUser();
          if (verificationError || !user) {
            toast.pushToast({
              title: "Cuenta creada; configuración pendiente",
              description:
                "No pudimos confirmar tu sesión. Inicia sesión para continuar con la configuración.",
              variant: "warning",
              persistent: true,
            });
            router.push("/auth/login?profile_setup=retry");
            return;
          }

          router.push("/owner/setup");
          return;
        }

        if (coachEntry) {
          router.push("/auth/redirect");
          return;
        }

        const profileResponse = await fetch("/api/onboarding/profile", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name: fullName.trim(), role }),
        });
        if (!profileResponse.ok) {
          const profileError = await profileResponse.json().catch(() => null);
          toast.pushToast({
            title: "Cuenta creada, configuración pendiente",
            description:
              profileError?.message ??
              "No pudimos preparar tu perfil. Puedes reintentarlo al entrar.",
            variant: "warning",
            persistent: true,
          });
          router.push("/auth/login?profile_setup=retry");
          return;
        }
        router.push(getRegistrationContinuationPath(role));
      } else {
        router.push(`/auth/login?registered=1${loginNext ? `&next=${encodeURIComponent(loginNext)}` : ""}`);
      }
    } catch {
      if (signupPhase === "request_pending") {
        setSignupOutcomeUnknown(true);
      } else if (signupPhase === "session_confirmed") {
        if (directoryRegistration) {
          router.push(directoryNext!);
        } else {
          toast.pushToast({
            title: "Cuenta creada; configuración pendiente",
            description:
              "No pudimos completar la configuración. Inicia sesión para reintentarla.",
            variant: "warning",
            persistent: true,
          });
          router.push("/auth/login?profile_setup=retry");
        }
      } else {
        router.push(
          `/auth/login?registered=1${loginNext ? `&next=${encodeURIComponent(loginNext)}` : ""}`
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignUp = async () => {
    if (ownerConsentPolicyUnavailable) {
      toast.pushToast({
        title: "No se pudo verificar la política vigente",
        description:
          "No crearemos la cuenta de dirección hasta poder comprobar los términos actuales. Inténtalo de nuevo más tarde.",
        variant: "error",
      });
      return;
    }

    if (!termsAccepted) {
      toast.pushToast({
        title: "Aceptación necesaria",
        description: "Lee y acepta los términos y la política de privacidad para crear tu cuenta.",
        variant: "error",
      });
      return;
    }

    setGoogleLoading(true);
    try {
      const next = loginNext
        ? loginNext
        : `/auth/redirect?initial_role=${encodeURIComponent(role)}`;
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("next", next);
      if (
        !directoryRegistration &&
        role === "owner" &&
        ownerConsentPolicyVersion
      ) {
        callbackUrl.searchParams.set(
          "legal_consent_version",
          ownerConsentPolicyVersion
        );
        callbackUrl.searchParams.set(
          "legal_consent_proof",
          LEGAL_CONSENT_PROOF
        );
      }
      if (directoryRegistration) {
        callbackUrl.searchParams.set("directory_account", "1");
      }
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: callbackUrl.toString(),
          // Keep the identity scopes required by Supabase to create or link
          // the account with the user's email and basic profile.
          scopes: "openid email profile",
          // Navegamos explícitamente después de recibir la URL. Esto evita
          // que navegadores embebidos o bloqueadores de popup dejen el CTA
          // permanentemente en estado "Conectando...".
          skipBrowserRedirect: true,
        },
      });
      if (error) {
        toast.pushToast({
          title: "Error al continuar con Google",
          description: authErrorWords(error),
          variant: "error",
        });
        setGoogleLoading(false);
        return;
      }
      if (!data?.url) {
        toast.pushToast({
          title: "No pudimos iniciar Google",
          description: "El proveedor no devolvió una URL de autenticación. Inténtalo de nuevo.",
          variant: "error",
        });
        setGoogleLoading(false);
        return;
      }

      window.location.assign(data.url);
    } catch {
      toast.pushToast({
        title: "Error inesperado",
        description: "No se pudo continuar con Google",
        variant: "error",
      });
      setGoogleLoading(false);
    }
  };

  return (
    <AuthPageShell
      title={coachEntry ? "Tu cuenta de entrenadora" : "Crea tu cuenta"}
      description={coachEntry
        ? "Es gratis y es tuya: tus planes se quedan contigo aunque cambies de club."
        : ownerEntry
        ? "Primero crearás tu cuenta personal; después, configurarás tu academia."
        : "Crea tu acceso personal y elige cómo quieres usar Zaltyko."}
      brief={invitedTo
        ? `Con el correo al que te invitaron. ${invitedTo === "/staff/accept" ? "Al terminar, entras en el equipo de tu club." : "Al terminar, ves a tu gimnasta."}`
        : coachEntry ? "Gratis y tuya, aunque cambies de club." : ownerEntry ? "Primero, tu cuenta. Después, tu club." : undefined}
      footer={
        <>
          ¿Ya tienes cuenta?{" "}
          <Link href={loginHref} className="font-semibold text-zaltyko-primary hover:underline">
            Inicia sesión
          </Link>
          {coachEntry || coachAccounts ? (
            <span className="mt-2 block">
              {coachEntry ? "¿Diriges un club? " : "¿Entrenas y no diriges un club? "}
              <Link
                href={coachEntry ? "/auth/register" : "/auth/register?role=coach"}
                className="font-semibold text-zaltyko-primary hover:underline"
              >
                {coachEntry ? "Crea tu club" : "Abre tu cuenta de entrenadora"}
              </Link>
            </span>
          ) : null}
        </>
      }
      sideTitle={ownerEntry ? "Empieza por tu academia" : "Una cuenta, varios vínculos"}
      sideDescription={ownerEntry
        ? "Crea tu cuenta de dirección y después configura el espacio de tu academia."
        : "Tu cuenta es tuya. Luego puedes crear una academia, aceptar invitaciones o publicar como proveedor."}
      highlights={ownerEntry
        ? [
            "Primero crearás el acceso personal.",
            "Después configurarás la academia en un formulario breve.",
            "Podrás organizar gimnastas, clases y cuotas con pagos manuales.",
          ]
        : [
            "Familias, gimnastas, entrenadoras y proveedores pueden tener cuenta propia.",
            "Las academias se vinculan por invitación o solicitud aceptada.",
            "Si sales de una academia, conservas tu cuenta global.",
          ]}
    >
      <form onSubmit={handleRegister} className="space-y-4">
        <div className="space-y-2">
          {!directoryRegistration && !ownerEntry && !coachEntry && !invitedTo && <Label>Tipo de cuenta</Label>}
          {ownerEntry && !newUi && (
            <p className="rounded-lg border border-zaltyko-teal/30 bg-zaltyko-teal/5 px-3 py-2 text-sm font-semibold text-foreground">
              Cuenta de dirección de academia
            </p>
          )}
          {!ownerEntry && !coachEntry && !invitedTo && <div style={directoryRegistration ? { display: "none" } : undefined} className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo de cuenta">
            {ROLE_OPTIONS.map((option, index) => (
              <button
                key={option.value}
                type="button"
                disabled={!isHydrated}
                ref={(element) => {
                  roleButtonRefs.current[index] = element;
                }}
                onClick={() => setRole(option.value)}
                onKeyDown={(event) => handleRoleKeyDown(event, index)}
                role="radio"
                aria-checked={role === option.value}
                tabIndex={role === option.value ? 0 : -1}
                className={`min-h-[82px] rounded-xl border px-3 py-2.5 text-left transition sm:px-4 sm:py-3 ${
                  role === option.value
                    ? "border-zaltyko-teal bg-zaltyko-teal/10 text-foreground"
                    : "border-border bg-background text-muted-foreground hover:border-zaltyko-teal/50"
                }`}
              >
                <span className="block text-sm font-semibold">{option.label}</span>
                <span className="mt-1 block text-xs">{option.description}</span>
              </button>
            ))}
          </div>}
          {role === "owner" && !directoryRegistration && directoryDiscoveryEnabled && (
            <div className="rounded-lg border border-zaltyko-teal/30 bg-zaltyko-teal/5 px-3 py-2 text-xs text-muted-foreground">
              <span className="font-semibold text-foreground">¿Tu academia ya está en Zaltyko?</span> Búscala antes de crear otro espacio.
              <p className="mt-2">
                {directoryDiscoveryEnabled && directoryClaimsEnabled
                  ? "Si tiene una ficha pública, podrás solicitar su reclamación gratuita. Requiere revisión y no da acceso al espacio privado."
                  : "Solo aparecen fichas públicas. Si no encuentras la tuya, pide una invitación a su responsable."}
              </p>
              <Link href="/academias" className="mt-2 block font-semibold underline">
                Buscar academias públicas
              </Link>
            </div>
          )}
        </div>
        <div className="space-y-2">
          <Label htmlFor="fullName">Nombre completo</Label>
          <Input
            id="fullName"
            disabled={!isHydrated}
            name="fullName"
            type="text"
            value={fullName}
            onChange={(e) => {
              setFullName(e.target.value);
              setProblem(null);
            }}
            aria-required="true"
            autoComplete="name"
            placeholder="María García"
            {...wrong("fullName")}
          />
          {whatIsWrong("fullName")}
        </div>
        <div className="space-y-2">
          <Label htmlFor="email">Correo electrónico</Label>
          <Input
            id="email"
            disabled={!isHydrated}
            name="email"
            type="email"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              setProblem(null);
            }}
            aria-required="true"
            autoComplete="email"
            placeholder="tu@email.com"
            {...wrong("email")}
          />
          {whatIsWrong("email")}
        </div>
        <div className="space-y-2">
          <Label htmlFor="password">Contraseña</Label>
          <Input
            id="password"
            disabled={!isHydrated}
            name="password"
            type="password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              setProblem(null);
            }}
            aria-required="true"
            autoComplete="new-password"
            placeholder="Mínimo 8 caracteres"
            {...wrong("password")}
          />
          {whatIsWrong("password")}
        </div>
        <label className="flex items-start gap-3 rounded-lg border border-border bg-muted/20 px-3 py-3 text-sm leading-relaxed">
          <input
            type="checkbox"
            name="termsAccepted"
            disabled={!isHydrated}
            checked={termsAccepted}
            onChange={(event) => {
              setTermsAccepted(event.target.checked);
              setProblem(null);
            }}
            aria-required="true"
            {...wrong("termsAccepted")}
            className="mt-1 h-4 w-4 shrink-0 rounded border-border accent-zaltyko-teal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-zaltyko-teal focus-visible:ring-offset-2"
          />
          <span>
            Acepto los{" "}
            <Link href="/terminos" target="_blank" rel="noreferrer" className="font-semibold text-zaltyko-primary underline hover:text-zaltyko-primary-dark">
              términos y condiciones
            </Link>
            {/* Only who opens a club decides about its data: nobody else signs that contract. */}
            {role === "owner" && !directoryRegistration ? (
              <>
                {" "}
                y el{" "}
                <Link href="/contrato-datos" target="_blank" rel="noreferrer" className="font-semibold text-zaltyko-primary underline hover:text-zaltyko-primary-dark">
                  contrato de datos
                </Link>
                ,
              </>
            ) : null}{" "}
            y he leído la{" "}
            <Link href="/politica-privacidad" target="_blank" rel="noreferrer" className="font-semibold text-zaltyko-primary underline hover:text-zaltyko-primary-dark">
              política de privacidad
            </Link>
            .
          </span>
        </label>
        {whatIsWrong("termsAccepted")}
        {ownerConsentPolicyUnavailable && (
          <p
            id="owner-consent-policy-unavailable"
            role="alert"
            className="rounded-md border border-signal/30 bg-signal-wash px-3 py-2 text-sm text-signal-ink"
          >
            No podemos comprobar ahora los términos vigentes para crear una
            academia. No se creará la cuenta de dirección; vuelve a intentarlo
            más tarde.
          </p>
        )}
        <Button
          type="submit"
          className="w-full"
          disabled={
            !isHydrated ||
            loading ||
            googleLoading ||
            signupOutcomeUnknown ||
            ownerConsentPolicyUnavailable
          }
        >
          {signupOutcomeUnknown ? (
            "Alta pendiente de confirmar"
          ) : loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Creando cuenta...
            </>
          ) : (
            "Crear cuenta"
          )}
        </Button>
      </form>

      {signupOutcomeUnknown && (
        <div
          role="alert"
          className="mt-4 rounded-md border border-signal/30 bg-signal-wash p-4 text-sm text-mat-night"
        >
          <p className="font-semibold">
            No podemos confirmar si tu cuenta se creó. No repitas el alta todavía.
          </p>
          <p className="mt-2">
            Prueba a iniciar sesión o recuperar la contraseña para comprobarlo.
          </p>
          <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
            <Link
              href={
                directoryRegistration
                  ? `/auth/login?next=${encodeURIComponent(directoryNext!)}`
                  : "/auth/login"
              }
              className="font-semibold underline"
            >
              Iniciar sesión
            </Link>
            <Link
              href={
                directoryRegistration
                  ? `/auth/forgot-password?next=${encodeURIComponent(directoryNext!)}`
                  : "/auth/forgot-password"
              }
              className="font-semibold underline"
            >
              Recuperar contraseña
            </Link>
          </div>
        </div>
      )}

      <div className="mt-4">
        {!termsAccepted && (
          <p
            id="google-signup-consent-hint"
            className="mb-2 text-center text-xs text-muted-foreground"
          >
            Para continuar con Google, acepta primero los términos y la política
            de privacidad.
          </p>
        )}
        <Button
          type="button"
          formNoValidate
          onClick={handleGoogleSignUp}
          variant="outline"
          className="w-full"
          disabled={
            !isHydrated ||
            googleLoading ||
            loading ||
            !termsAccepted ||
            ownerConsentPolicyUnavailable ||
            signupOutcomeUnknown
          }
          aria-busy={!isHydrated || googleLoading}
          aria-describedby={
            !termsAccepted
              ? "google-signup-consent-hint"
              : ownerConsentPolicyUnavailable
                ? "owner-consent-policy-unavailable"
                : undefined
          }
        >
          {googleLoading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Conectando...
            </>
          ) : !isHydrated ? (
            "Preparando Google..."
          ) : (
            "Crear cuenta con Google"
          )}
        </Button>
      </div>

      {(role === "owner" || directoryRegistration) && (
        <p className="mt-4 text-center text-xs text-muted-foreground">
          {directoryRegistration ? "Consultar y reclamar fichas es gratis. No activa ninguna suscripción." : "Prueba Club durante 30 días · Sin tarjeta"}
        </p>
      )}
    </AuthPageShell>
  );
}
