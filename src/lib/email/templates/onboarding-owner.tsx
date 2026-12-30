import { escapeHtml } from "../escape-html";
import { resolveOwnerLocale, type SupportedLocale } from "@/lib/onboarding/template-helpers";
import type { ChecklistKey } from "@/lib/onboarding-utils";

export type OnboardingOwnerStep = "d0" | "d2" | "d7";

type Copy = {
  subject: string;
  preheader: string;
  headline: string;
  intro: string;
  closing: string;
};

const COPY: Record<OnboardingOwnerStep, Record<SupportedLocale, Copy>> = {
  d0: {
    es: {
      subject: "Tu club ya está en Zaltyko",
      preheader: "Empieza por una cosa pequeña.",
      headline: "Tu club ya está dentro",
      intro: "No hace falta hacerlo todo hoy. Empieza por esto:",
      closing: "Lo que hagas se queda guardado. Sigue cuando tengas un rato.",
    },
    en: {
      subject: "Your club is on Zaltyko",
      preheader: "Start with one small thing.",
      headline: "Your club is in",
      intro: "No need to do it all today. Start with this:",
      closing: "Everything you do is saved. Carry on when you have a moment.",
    },
  },
  d2: {
    es: {
      subject: "¿Seguimos con tu club?",
      preheader: "Te queda el siguiente paso.",
      headline: "¿Seguimos?",
      intro: "Entre clases hay poco tiempo, así que solo te proponemos una cosa:",
      closing: "Son unos minutos, y lo que ya hiciste sigue ahí.",
    },
    en: {
      subject: "Shall we carry on with your club?",
      preheader: "Your next step is waiting.",
      headline: "Shall we carry on?",
      intro: "There is little time between classes, so here is just one thing:",
      closing: "It takes a few minutes, and what you did is still there.",
    },
  },
  d7: {
    es: {
      subject: "¿Te echamos una mano con tu club?",
      preheader: "Si algo se te ha atascado, escríbenos.",
      headline: "¿Te echamos una mano?",
      intro: "Si algo se te ha atascado, escríbenos y te ayudamos. Lo siguiente sería esto:",
      closing: "Es el último correo de este tipo que te enviamos.",
    },
    en: {
      subject: "Need a hand with your club?",
      preheader: "If something is in the way, write to us.",
      headline: "Need a hand?",
      intro: "If something is in the way, write to us and we will help. Next would be this:",
      closing: "This is the last email of this kind we send you.",
    },
  },
};

const SHARED: Record<SupportedLocale, { hello: string; done: string; preferences: string; unsubscribe: string; about: string; help: string }> = {
  es: {
    hello: "Hola",
    done: "Ya tienes lo básico preparado en",
    preferences: "Preferencias de notificación",
    unsubscribe: "No recibir más estos correos",
    about: "Zaltyko, software para clubes de gimnasia.",
    help: "¿Dudas? Escríbenos a",
  },
  en: {
    hello: "Hi",
    done: "You have the basics ready in",
    preferences: "Notification preferences",
    unsubscribe: "Stop these emails",
    about: "Zaltyko, software for gymnastics clubs.",
    help: "Questions? Write to us at",
  },
};

/** The words of the gym for each pending task; the checklist labels speak of academies and athletes. */
const BUTTON: Record<ChecklistKey, Record<SupportedLocale, string>> = {
  add_5_athletes: { es: "Apuntar a tus gimnastas", en: "Add your gymnasts" },
  create_first_group: { es: "Crear tu primer grupo", en: "Create your first group" },
  setup_weekly_schedule: { es: "Poner el horario de la semana", en: "Set the week's timetable" },
  invite_first_coach: { es: "Invitar a quien entrena contigo", en: "Invite who coaches with you" },
  enable_payments: { es: "Preparar las cuotas", en: "Set up the fees" },
  send_first_communication: { es: "Mandar un aviso a las familias", en: "Send a notice to families" },
  login_again: { es: "Volver a tu club", en: "Back to your club" },
};

/** One leotard colour for each email (DESIGN.md): frambuesa, esmeralda, cielo. */
const CLOTH: Record<OnboardingOwnerStep, string> = { d0: "#d11a57", d2: "#08754a", d7: "#0868b8" };

export interface OnboardingOwnerTemplateInput {
  step: OnboardingOwnerStep;
  locale?: string | null;
  ownerFirstName: string;
  academyName: string;
  nextStepKey?: string;
  nextStepLabel: string;
  nextStepUrl: string | null;
  preferencesUrl: string;
  unsubscribeUrl: string;
}

export function getOnboardingOwnerCopy(step: OnboardingOwnerStep, locale?: string | null): Copy {
  return COPY[step][resolveOwnerLocale(locale)];
}

export function getOnboardingOwnerSubject(step: OnboardingOwnerStep, locale?: string | null): string {
  return getOnboardingOwnerCopy(step, locale).subject;
}

export function OnboardingOwnerTemplate(input: OnboardingOwnerTemplateInput): string {
  const locale = resolveOwnerLocale(input.locale);
  const copy = COPY[input.step][locale];
  const shared = SHARED[locale];
  const esc = (value: string) => escapeHtml(value ?? "");
  const title = "font-family:Gabarito,'Trebuchet MS',Arial,sans-serif";
  const label = BUTTON[input.nextStepKey as ChecklistKey]?.[locale] ?? input.nextStepLabel;
  const name = input.ownerFirstName.trim();
  const action = input.nextStepUrl
    ? `<p style="margin:0 0 24px;font-size:17px;line-height:1.5">${esc(copy.intro)}</p><p style="margin:0 0 24px"><a href="${esc(input.nextStepUrl)}" style="display:inline-block;background:#2340d9;color:#ffffff;text-decoration:none;font-size:17px;font-weight:bold;padding:16px 24px;border-radius:14px">${esc(label)}</a></p>`
    : `<p style="margin:0 0 24px;font-size:17px;line-height:1.5">${esc(shared.done)} <strong>${esc(input.academyName)}</strong>.</p>`;
  const small = "font-size:13px;line-height:1.6;color:#5a5f80";
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(copy.subject)}</title></head><body style="margin:0;padding:0;background:#f1f1f7;font-family:Figtree,'Segoe UI',Arial,sans-serif;color:#161a3a"><div style="display:none;max-height:0;overflow:hidden">${esc(copy.preheader)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f1f7"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:26px;overflow:hidden"><tr><td bgcolor="${CLOTH[input.step]}" style="background:${CLOTH[input.step]};padding:28px;color:#ffffff;border-radius:26px 26px 0 0"><p style="margin:0 0 20px;${title};font-size:20px;font-weight:bold">Zaltyko</p><h1 style="margin:0;${title};font-size:31px;line-height:1.15">${esc(copy.headline)}</h1><p style="margin:8px 0 0;font-size:16px">${esc(input.academyName)}</p></td></tr><tr><td style="padding:28px"><p style="margin:0 0 12px;font-size:17px">${shared.hello}${name ? ` ${esc(name)}` : ""},</p>${action}<p style="margin:0;font-size:15px;line-height:1.5;color:#5a5f80">${esc(copy.closing)}</p></td></tr></table><p style="margin:20px 0 0;${small}">${esc(shared.about)}<br>${esc(shared.help)} <a href="mailto:hola@zaltyko.com" style="color:#5a5f80">hola@zaltyko.com</a><br><a href="${esc(input.preferencesUrl)}" style="color:#5a5f80">${esc(shared.preferences)}</a> · <a href="${esc(input.unsubscribeUrl)}" style="color:#5a5f80">${esc(shared.unsubscribe)}</a></p></td></tr></table></body></html>`;
}
