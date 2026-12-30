# La cuenta propia de la entrenadora

- **Estado:** partes A, B y C construidas y apagadas (`ZALTYKO_COACH_ACCOUNT_ENABLED`). La A necesita la candidata
  `20261224170000_coach_accounts_candidate.sql`; la B, además, `20261224200000_coach_profile_candidate.sql`. **Ninguna
  aplicada en producción**; las dos, solo en staging. Sin la segunda, no hay perfil y todo lo demás funciona. Decisión: ADR-0036.
- **Para quién:** una entrenadora sin club en Zaltyko, o que está en uno y quiere guardar lo suyo aparte.

## Qué puede hacer

1. **Entrar sin invitación.** «Crea tu cuenta» → «Abre tu cuenta de entrenadora» → nombre, qué entrena, país y zona.
2. **Hacer planes de clase** por partes (calentamiento, técnica…), con minutos, disciplina y aparato. Un plan nuevo
   empieza con cuatro partes y 90 minutos; lo que se hace en cada una lo escribe ella.
3. **Poner elementos de la biblioteca** en un plan, si son de ese aparato. En rítmica, los saltos valen con cualquier
   aparato (parte D). Donde aún no esté aplicada su semilla, se planifica igual y la pantalla dice que no hay biblioteca.
4. **Leerlo en el gimnasio** en el móvil, con letra grande, o imprimirlo.
5. **Cambiar su ficha y borrar su espacio** sin pedírselo a nadie.
6. **Contar lo que ha hecho** en «Tu perfil»: trabajos, titulaciones, cursos, competiciones y eventos, con el año o el mes.
7. **Pedir a su club que confirme** que entrena o entrenó allí.
8. **Sacar su currículum**: una hoja para imprimir o guardar en PDF desde el navegador. No se guarda ningún archivo.
9. **Empezar la clase de un club con uno de sus planes.** En «Plan de la clase» ve los suyos, elige uno, lo repasa y lo guarda.
   Es una copia: el club se queda con la suya y ella con la suya. El nombre que le puso y sus «notas para ti» no se copian. Del club a su espacio no vuelve nada.

## Quién confirma un trabajo

- **Solo la dirección del club** (decisión de Elvis, 24-12-2026). La pregunta le llega a la campana y a la página Club.
- Contesta sí o no, sin escribir nada. Si dice que sí, sale en el currículum con el nombre del club y las fechas que tiene
  Zaltyko. Si dice que no, solo lo ve ella.
- El club no ve nada más de su perfil, ni sabe que tiene cuenta hasta que ella pregunta.
- **Solo clubs que Zaltyko ha comprobado.** Se marcan en Super admin → Plan Fundadores → «Marcar como comprobado».
- Puede preguntar al mismo club tres veces al mes.

## Reglas

- **Es suyo, no del club.** Al salir de un club lo conserva. Al borrarlo, en el club no cambia nada.
- **No hay gimnastas.** Ni campo donde ponerlas. Los planes son texto libre y se le recuerda que no escriba nombres.
- **Un club siempre va primero:** quien dirige, entrena en uno o es familia entra donde siempre. Su espacio está en el
  menú de su cuenta («Mi espacio de entrenadora»).
- **Mayor de edad.** Lo declara al empezar. Una ayudante de 16 años sigue entrando por invitación de su club.
- **El certificado de delitos sexuales** no se guarda aquí: lo pide y lo custodia cada club.

## Antes de encenderlo

Aplicar las dos candidatas; comprobar los clubs que ya hay; publicar el texto legal de la cuenta personal (`/terminos` §15 y `/politica-privacidad` §3 y §4, escrito por una IA el 30-12-2026 y no leído por ningún abogado; al publicarlo, `LEGAL_TEXTS_DATE` es ese día); captcha del registro en Supabase. Detalle en el ADR.
Hecho: quien acepta una invitación con una cuenta anterior demuestra que es ella (ADR-0037).

## Lo que falta de la fase 2

Enseñar el perfil a otros (interruptor aparte, espera el texto legal). La parte D, la rítmica, está completa (`docs/producto/biblioteca-de-elementos.md`, «Rítmica»).

## Pruebas

`tests/coach-account.test.tsx`, `tests/coach-account-pg.test.ts`, `tests/coach-profile.test.tsx`, `tests/class-plan.test.tsx`, `tests/class-plan-page.test.tsx`, `tests/coach-profile-pg.test.ts` (las `-pg`, con una
base de datos de usar y tirar) y
`tests/owner-continuity-routing.test.ts` (quién entra adónde).
