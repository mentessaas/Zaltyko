# La cuenta propia de la entrenadora

- **Estado:** parte A construida y apagada (`ZALTYKO_COACH_ACCOUNT_ENABLED`). Necesita la candidata
  `20261224170000_coach_accounts_candidate.sql`, **sin aplicar**. Decisión: ADR-0036.
- **Para quién:** una entrenadora sin club en Zaltyko, o que está en uno y quiere guardar lo suyo aparte.

## Qué puede hacer

1. **Entrar sin invitación.** «Crea tu cuenta» → «Abre tu cuenta de entrenadora» → nombre, qué entrena, país y zona.
2. **Hacer planes de clase** por partes (calentamiento, técnica…), con minutos, disciplina y aparato. Un plan nuevo
   empieza con cuatro partes y 90 minutos; lo que se hace en cada una lo escribe ella.
3. **Poner elementos de la biblioteca** en un plan, si son de ese aparato. Rítmica se puede planificar, pero todavía no
   tiene biblioteca, y la pantalla lo dice.
4. **Leerlo en el gimnasio** en el móvil, con letra grande, o imprimirlo.
5. **Cambiar su ficha y borrar su espacio** sin pedírselo a nadie.

## Reglas

- **Es suyo, no del club.** Al salir de un club lo conserva. Al borrarlo, en el club no cambia nada.
- **No hay gimnastas.** Ni campo donde ponerlas. Los planes son texto libre y se le recuerda que no escriba nombres.
- **Un club siempre va primero:** quien dirige, entrena en uno o es familia entra donde siempre. Su espacio está en el
  menú de su cuenta («Mi espacio de entrenadora»).
- **Mayor de edad.** Lo declara al empezar. Una ayudante de 16 años sigue entrando por invitación de su club.
- **El certificado de delitos sexuales** no se guarda aquí: lo pide y lo custodia cada club.

## Antes de encenderlo

Aplicar la candidata; que quien acepta una invitación con una cuenta anterior tenga que demostrar que es ella; el texto
legal de la cuenta personal; captcha del registro en Supabase. Detalle en el ADR.

## Lo que falta de la fase 2

Perfil, currículum y trabajos confirmados por un club (parte B); llevar un plan propio a la clase de un club (parte C);
elementos de rítmica, en tandas que revisa Elvis (parte D).

## Pruebas

`tests/coach-account.test.tsx`, `tests/coach-account-pg.test.ts` (base de datos de usar y tirar) y
`tests/owner-continuity-routing.test.ts` (quién entra adónde).
