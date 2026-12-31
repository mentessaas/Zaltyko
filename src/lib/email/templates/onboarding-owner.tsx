import { escapeHtml } from "../escape-html";
import { resolveOwnerLocale, type SupportedLocale } from "@/lib/onboarding/template-helpers";
import type { NextPendingKey } from "@/lib/onboarding-owner-integration";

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

type Step = { button: string; name: string; gain: string; how: string[] };

/** The setup path of a club, in order. The words of each button are the ones on its screen. */
const PATH: Record<NextPendingKey, Record<SupportedLocale, Step>> = {
  gymnasts: {
    es: {
      button: "Apuntar a tus gimnastas",
      name: "Tus gimnastas",
      gain: "Con la lista dentro, ya tienes a todas en el móvil y no vuelves a escribir sus nombres.",
      how: ["Copia tu lista de Excel o de WhatsApp y pégala, tal como la tengas.", "Revisa los nombres y grupos que reconocemos y corrige lo que haga falta.", "Marca que has informado a las familias y guarda."],
    },
    en: {
      button: "Add your gymnasts",
      name: "Your gymnasts",
      gain: "With the list in, you have everyone on your phone and never type their names again.",
      how: ["Copy your list from Excel or WhatsApp and paste it as it is.", "Check the names we recognise and fix what you need.", "Confirm you have told the families, and save."],
    },
  },
  group: {
    es: {
      button: "Crear tu primer grupo",
      name: "Tus grupos",
      gain: "El horario, las listas y las cuotas van por grupo: cada uno con su maillot, para reconocerlo de un vistazo.",
      how: ["Ponle nombre como lo llamáis en el pabellón, por ejemplo «Base 1».", "Mete en él a sus gimnastas.", "Repite con los demás: no hace falta hacerlos todos hoy."],
    },
    en: {
      button: "Create your first group",
      name: "Your groups",
      gain: "Timetable, registers and fees go by group, each with its leotard so you spot it at a glance.",
      how: ["Name it as you call it at the gym.", "Put its gymnasts in it.", "Do the others later if you like."],
    },
  },
  timetable: {
    es: {
      button: "Poner el horario de la semana",
      name: "El horario de la semana",
      gain: "Con el horario puesto, al abrir Zaltyko ya está la clase de hoy esperando.",
      how: ["Marca los días de cada grupo.", "Pon a qué hora empieza y termina.", "Pulsa «Guardar el horario». Si un día cambia de hora, lo ajustas después en Horario."],
    },
    en: {
      button: "Set the week's timetable",
      name: "The week's timetable",
      gain: "With the timetable in, today's class is waiting when you open Zaltyko.",
      how: ["Tick the days of each group.", "Set start and end times.", "Save. A day with another time is adjusted later in Horario."],
    },
  },
  list: {
    es: {
      button: "Pasar tu primera lista",
      name: "Tu primera lista",
      gain: "Ves quién falta y quién avisó, sin papeles y sin preguntar.",
      how: ["El día que tengas clase, ábrela en Hoy.", "Todas empiezan como que vienen: toca solo a las que faltan.", "Pulsa «Guardar lista». Sin cobertura se queda en el móvil y se envía sola."],
    },
    en: {
      button: "Take your first register",
      name: "Your first register",
      gain: "You see who is missing and who gave notice, with no paper.",
      how: ["On a day with class, open it in Hoy.", "Everyone starts as present: tap only who is missing.", "Save. With no signal it stays on the phone and is sent later."],
    },
  },
  team: {
    es: {
      button: "Invitar a quien entrena contigo",
      name: "Tu equipo",
      gain: "Cada entrenadora pasa su lista desde su móvil, y no ve las cuotas.",
      how: ["En Club, pulsa «Invitar al equipo».", "Te damos un enlace.", "Pásaselo por WhatsApp."],
    },
    en: {
      button: "Invite who coaches with you",
      name: "Your team",
      gain: "Each coach takes the register on their own phone, and never sees the fees.",
      how: ["In Club, invite your team.", "We give you a link.", "Send it by WhatsApp."],
    },
  },
};

const KEYS = Object.keys(PATH) as NextPendingKey[];

/** One leotard colour for each email (DESIGN.md): frambuesa, esmeralda, cielo. */
const CLOTH: Record<OnboardingOwnerStep, string> = { d0: "#d11a57", d2: "#08754a", d7: "#0868b8" };

export interface OnboardingOwnerTemplateInput {
  step: OnboardingOwnerStep;
  locale?: string | null;
  ownerFirstName: string;
  academyName: string;
  nextStepKey?: NextPendingKey;
  /** What the club already has, to tick it off the path. */
  done?: readonly NextPendingKey[];
  nextStepUrl: string | null;
  preferencesUrl: string;
  unsubscribeUrl: string;
}

export function getOnboardingOwnerCopy(step: OnboardingOwnerStep, locale?: string | null): Copy {
  return COPY[step][resolveOwnerLocale(locale)];
}

export function getOnboardingOwnerSubject(step: OnboardingOwnerStep, locale?: string | null, next?: NextPendingKey): string {
  // Two days later the subject names what is missing: it says more than a greeting.
  if (step === "d2" && next) {
    const language = resolveOwnerLocale(locale);
    const name = PATH[next][language].name;
    return `${language === "es" ? "Tu siguiente paso" : "Your next step"}: ${name.charAt(0).toLowerCase()}${name.slice(1)}`;
  }
  return getOnboardingOwnerCopy(step, locale).subject;
}

export function OnboardingOwnerTemplate(input: OnboardingOwnerTemplateInput): string {
  const locale = resolveOwnerLocale(input.locale);
  const copy = COPY[input.step][locale];
  const shared = SHARED[locale];
  const esc = (value: string) => escapeHtml(value ?? "");
  const title = "font-family:Gabarito,'Trebuchet MS',Arial,sans-serif";
  const name = input.ownerFirstName.trim();
  const next = input.nextStepKey ? PATH[input.nextStepKey][locale] : null;
  const text = "margin:0 0 16px;font-size:17px;line-height:1.5";
  const heading = `margin:28px 0 12px;${title};font-size:22px;line-height:1.2`;
  const path = KEYS.map((key) => {
    const done = input.done?.includes(key);
    const now = key === input.nextStepKey;
    const mark = done ? "&#10003;" : now ? "&#8594;" : "&#9675;";
    const note = done ? (locale === "es" ? "hecho" : "done") : now ? (locale === "es" ? "ahora" : "now") : "";
    return `<tr><td width="28" style="padding:8px 0;font-size:18px;color:${done ? "#08754a" : now ? "#2340d9" : "#5a5f80"}">${mark}</td><td style="padding:8px 0;font-size:16px;${now ? "font-weight:bold" : ""}${done ? "color:#5a5f80" : ""}">${esc(PATH[key][locale].name)}${note ? ` <span style="font-weight:normal;color:#5a5f80">· ${note}</span>` : ""}</td></tr>`;
  }).join("");
  const action = next && input.nextStepUrl
    ? `<p style="${text}">${esc(copy.intro)}</p><h2 style="${heading}">${esc(next.name)}</h2><p style="${text}">${esc(next.gain)}</p><ol style="margin:0 0 24px;padding-left:20px;font-size:16px;line-height:1.6">${next.how.map((line) => `<li style="margin:0 0 6px">${esc(line)}</li>`).join("")}</ol><p style="margin:0"><a href="${esc(input.nextStepUrl)}" style="display:inline-block;background:#2340d9;color:#ffffff;text-decoration:none;font-size:17px;font-weight:bold;padding:16px 24px;border-radius:14px">${esc(next.button)}</a></p><h2 style="${heading}">${locale === "es" ? "Tu club, paso a paso" : "Your club, step by step"}</h2><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 24px">${path}</table>`
    : `<p style="${text}">${esc(shared.done)} <strong>${esc(input.academyName)}</strong>.</p>`;
  const small = "font-size:13px;line-height:1.6;color:#5a5f80";
  return `<!doctype html><html lang="${locale}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(copy.subject)}</title></head><body style="margin:0;padding:0;background:#f1f1f7;font-family:Figtree,'Segoe UI',Arial,sans-serif;color:#161a3a"><div style="display:none;max-height:0;overflow:hidden">${esc(copy.preheader)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;word-break:break-word;background:#f1f1f7"><tr><td align="center" style="padding:32px 16px"><table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="table-layout:fixed;word-break:break-word;overflow-wrap:anywhere;max-width:520px;background:#ffffff;border-radius:26px;overflow:hidden"><tr><td bgcolor="${CLOTH[input.step]}" style="background:${CLOTH[input.step]};padding:28px;color:#ffffff;border-radius:26px 26px 0 0"><p style="margin:0 0 20px;${title};font-size:20px;font-weight:bold">Zaltyko</p><h1 style="margin:0;${title};font-size:31px;line-height:1.15">${esc(copy.headline)}</h1><p style="margin:8px 0 0;font-size:16px">${esc(input.academyName)}</p></td></tr><tr><td style="padding:28px"><p style="margin:0 0 12px;font-size:17px">${shared.hello}${name ? ` ${esc(name)}` : ""},</p>${action}<p style="margin:0;font-size:15px;line-height:1.5;color:#5a5f80">${esc(copy.closing)}</p></td></tr></table><p style="margin:20px 0 0;${small}">${esc(shared.about)}<br>${esc(shared.help)} <a href="mailto:hola@zaltyko.com" style="color:#5a5f80">hola@zaltyko.com</a><br><a href="${esc(input.preferencesUrl)}" style="color:#5a5f80">${esc(shared.preferences)}</a> · <a href="${esc(input.unsubscribeUrl)}" style="color:#5a5f80">${esc(shared.unsubscribe)}</a></p></td></tr></table></body></html>`;
}
