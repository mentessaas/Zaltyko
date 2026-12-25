# Evaluación de impacto (EIPD) del ayudante de IA

> **Borrador generado por IA, no es asesoramiento jurídico; requiere revisión por abogado o servicio jurídico antes de usarse.**
>
> - Estado: BORRADOR PARA VALIDACIÓN, 24-12-2026. Nadie lo ha aprobado ni firmado.
> - Tratamiento evaluado: el ayudante incluido de Zaltyko (ADR-0035, puerta 1), **sin la foto de una lista**.
> - Hoy está **apagado en producción**. Solo funciona en staging, con datos inventados. Nadie real lo ha usado.
> - Lo marcado **[DECIDIR]** corresponde al abogado o a Elvis. Lo marcado **[NO VERIFICADO]** no se ha podido comprobar.
> - Las afirmaciones técnicas citan el archivo del que salen.

> **25-12-2026:** se separa una primera versión, con avisos y botones de preguntas, que no necesita nombres de menores. Su análisis
> está en `evaluacion-ayudante-primera-version.md`. Todo lo de aquí sigue valiendo para listas, notas, preguntas escritas y foto,
> que quedan apagadas con otro interruptor (`ZALTYKO_ASSISTANT_NAMES_ENABLED`).

## 1. Resumen para quien decide

El personal de un club escribe un texto y el ayudante propone un aviso, una lista ordenada, una nota o la pantalla que
contesta a una pregunta. Para eso, el texto se envía a Anthropic, en Estados Unidos. Una persona lee la propuesta y decide.

- **Lo más delicado:** en una lista pegada salen de la UE nombres, apellidos y grupos de menores. En las demás funciones
  también sale cualquier nombre que alguien escriba.
- **Lo que lo limita:** no sale ningún dato guardado; se quitan muchos contactos; hay un filtro de salud, con huecos; la IA no
  puede consultar, guardar ni enviar nada; el club lo acepta antes y lo puede apagar.
- **Propuesta de conclusión: no debe encenderse todavía con datos reales.** El riesgo de que salga un dato de salud (R3) ha
  bajado mucho, pero sigue siendo **alto** en la escala de la AEPD: el filtro no reconoce todo. Faltan además los puntos del
  apartado 9. **[DECIDIR]**

**Las cinco preguntas para el abogado**

1. ¿Vale esta evaluación, hecha por Zaltyko como encargado, para que cada club la adopte como responsable? (apartado 3)
2. ¿Son suficientes las cláusulas contractuales tipo para enviar a EE. UU. nombres de menores, y quién firma el análisis de
   esa transferencia? (apartado 7)
3. ¿Qué base jurídica usa el club y qué tiene que decir a las familias antes? (apartado 5)
4. ¿Es proporcionado enviar los apellidos en una lista, o hay que ocultarlos o usar un proveedor en la UE? (apartado 5)
5. ¿Hace falta consulta previa a la AEPD? (apartado 10)

## 2. Por qué se hace

El art. 35 RGPD la exige cuando es probable un alto riesgo. La
[lista de la AEPD](https://www.aepd.es/documento/listas-dpia-es-35-4.pdf) enumera criterios, y su
[guía](https://www.aepd.es/guias/gestion-riesgo-y-evaluacion-impacto-en-tratamientos-datos-personales.pdf) (tabla 47)
considera obligatoria la evaluación si se cumplen dos o más.

| Criterio de la AEPD | ¿Se cumple? |
|---|---|
| 9. Sujetos vulnerables, incluidos menores de 14 años | **Sí** |
| 10. Nuevas tecnologías o uso innovador | **Sí**, IA generativa |
| 4. Categorías especiales o situación económica | No es su finalidad, pero puede ocurrir: hay salud que pasa el filtro (R3), y una pregunta escrita como «¿debe Marta la cuota?» envía un nombre unido a una deuda **[DECIDIR]** |
| 7. Gran escala | No hoy: no hay clubs activos. Se revisa si crece **[DECIDIR el umbral]** |
| 1. Valoración de personas | No puntúa ni compara, pero redacta la valoración que hace la entrenadora de una menor **[DECIDIR]** |
| 2, 3, 5, 6, 8, 11 | No: no decide, no vigila, no usa biometría ni genética, no cruza bases y no impide derechos |

Se cumplen al menos dos, así que **se hace**.

## 3. Quién es quién

| Papel | Quién |
|---|---|
| Responsable | Cada club. Decide usar el ayudante y para qué |
| Encargado | `[NOMBRE Y APELLIDOS DEL TITULAR]` (Zaltyko) |
| Subencargado | Anthropic Ireland, Limited para clientes del EEE, según sus [condiciones comerciales](https://www.anthropic.com/legal/commercial-terms), con proceso en EE. UU. |
| Otros subencargados | Vercel (ejecuta la función en Estocolmo), Supabase (guarda la aceptación, los contadores y el registro) y Upstash (limita el uso; recibe los identificadores del club y de la persona; región **[NO VERIFICADO]**) |
| Delegado de protección de datos | Zaltyko no tiene. **[DECIDIR si es obligatorio]** |

**La obligación de evaluar es del club** (art. 35.1). El encargado le ayuda (art. 28.3.f). La guía de la AEPD admite que
otra persona la realice, pero el responsable sigue respondiendo. Propuesta: Zaltyko publica esta evaluación, el club la
recibe antes de encender el ayudante y la adopta o la completa. **[DECIDIR cómo queda constancia: hoy la pantalla no la
menciona]**

Zaltyko puede ser responsable propio de su registro de uso y de la seguridad. **[DECIDIR]**

## 4. Qué hace, paso a paso

| Función | Quién puede | Qué sale hacia Anthropic | Qué vuelve |
|---|---|---|---|
| Ordenar una lista | Dueña y administración con todas las sedes | El texto pegado: nombres, apellidos, grupos y lo que haya escrito alrededor. Contactos, documentos y fechas completas, cambiados por marcas | Una tabla para revisar y llevar al alta de siempre |
| Escribir un aviso | Dueña, administración y responsable | Lo que escribe, con el nombre del club, los teléfonos, correos, documentos, direcciones y fechas completas que se reconocen ocultos; Zaltyko los repone. **Los nombres de personas salen tal cual** | Título y texto para corregir |
| Nota de una gimnasta | También entrenadoras | Lo que escribe, con el nombre de esa gimnasta oculto. **Si nombra a otra persona, ese nombre sale** | Un texto para corregir. Nace visible solo para el equipo |
| Preguntar | También entrenadoras, con menos preguntas | Solo la frase escrita, **con los nombres que lleve**. Los botones no usan IA | Cuál de las preguntas permitidas es. Los datos los busca Zaltyko y no salen |

Archivos: `src/modules/assistant/domain/assistant.ts` (permisos), `list.ts`, `writing.ts`, `questions.ts` y
`src/modules/assistant/application/tools.ts`.

**Recorrido:** navegador → función de Zaltyko en Estocolmo → limpieza → Anthropic en EE. UU. → comprobación en Zaltyko →
pantalla. La persona copia, corrige o guarda. Nada se guarda ni se envía a las familias por sí solo.

**Interesados:** gimnastas, muchas menores de 14 años; familias y entrenadoras cuyo nombre aparezca en un texto pegado; y el
personal que usa el ayudante.

**Volumen máximo por club y mes:** 200 usos, con un tope de 150 líneas por lista y 600 caracteres por aviso o nota.

**Cuánto se conserva**

| Dónde | Qué | Plazo |
|---|---|---|
| Zaltyko | El texto enviado y la propuesta | No se guardan. Si la persona guarda una nota o da de alta la lista, valen las reglas de siempre |
| Zaltyko | Registro: quién, cuándo, qué función, resultado, consumo e identificador de la petición. Sin textos ni nombres de gimnastas | Sin plazo fijado, como el resto de la auditoría **[DECIDIR]** |
| Anthropic | Textos enviados y respuestas | [Hasta 30 días](https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data) |
| Anthropic | Textos que su sistema marque como contrarios a su política de uso | Hasta 2 años |
| Anthropic | Puntuaciones de seguridad de esos textos marcados | Hasta 7 años. La pantalla de aceptación lo dice |

Anthropic no puede entrenar modelos con el contenido de sus clientes comerciales (condiciones comerciales, sección B).

## 5. Necesidad y proporcionalidad

**Finalidad:** ahorrar al club el trabajo de pasar a limpio listas, avisos y notas. No se puntúa, clasifica ni compara a
ninguna gimnasta; la nota da forma a la valoración de su entrenadora, que la corrige y decide. No hay decisiones automatizadas del art. 22.

| Pregunta | Análisis |
|---|---|
| ¿Sirve? | 32 de 32 casos inventados con el proveedor real el 24-12-2026 (`docs/producto/ayudante.md`). Es una muestra pequeña, y la hizo quien construyó el sistema |
| ¿Es necesario? | Para el club es una comodidad: **siempre puede hacerlo a mano**, y muchas listas se leen sin IA. La pantalla lo dice |
| ¿Se envía lo mínimo? | **No del todo.** En las listas salen nombres y apellidos. En las tres funciones de texto libre sale cualquier nombre que se escriba, aunque la pantalla pida no hacerlo |
| ¿Hay otra forma menos intrusiva? | Sí, y hay que justificar no usarla. Ver abajo |

**Alternativas menos intrusivas**

| Alternativa | A favor | En contra |
|---|---|---|
| Claude en Amazon Bedrock, Estocolmo | Sin transferencia y con un modo que no conserva textos, según su documentación. **Ya está en el código**; se cambia con una variable | Otra cuenta y otro contrato. Fue la recomendación técnica; Elvis eligió Anthropic el 24-12-2026. **Falta escribir el motivo**, que esta evaluación necesita |
| Pedir a Anthropic retención cero | Mantiene el proveedor | Hay que solicitarlo a su equipo comercial y no es seguro que lo concedan |
| Quitar «Ordenar una lista» y dejar lo demás | Elimina casi todos los nombres | Se pierde la función más útil en el alta |
| Sustituir los apellidos por marcas | Menos identificable | No está hecho. La IA tiene que distinguir nombre y apellidos, y podría fallar más |

**Base jurídica [DECIDIR].** La fija el club. Candidatas: ejecución del contrato (art. 6.1.b), difícil porque el ayudante no
es imprescindible; o interés legítimo (art. 6.1.f), que exige ponderar y pesa más al tratarse de niños. El consentimiento
parece poco adecuado para ordenar una lista; si se usara, en menores de 14 años corresponde a quien tenga la patria potestad
o tutela ([art. 7 LOPDGDD](https://www.boe.es/buscar/act.php?id=BOE-A-2018-16673)).

**Salud.** No se busca, pero **puede salir** si se escribe de una forma que el filtro no conoce (medición en el apartado 8). Hay
que decidir si ese resto exige una excepción del art. 9. **[DECIDIR]** El acuerdo de Anthropic describe el tratamiento **sin categorías
especiales**: enviarlas quedaría fuera de lo descrito.

**Información.** Las familias tienen que saber que un proveedor de EE. UU. puede tratar el nombre de su hija (arts. 13 y 14).
Hoy el club declara que ha informado solo en la función de listas, no en las demás, y Zaltyko no le da el texto. **Hay que dárselo** (P3).

## 6. Derechos

| Derecho | Cómo se atiende | Límite |
|---|---|---|
| Acceso y portabilidad | El club exporta sus datos. El ayudante no guarda textos | No se puede enseñar un texto que ya no se tiene |
| Supresión | Se borra en Zaltyko como siempre. En Anthropic desaparece solo en 30 días | Un texto marcado puede durar 2 años, y sus puntuaciones, 7. El registro guarda el identificador para reclamarlo, **pero no a qué gimnasta se refería**. Si la llamada se corta sin respuesta, **ni siquiera hay identificador** |
| Oposición | El club deja de escribir el nombre de esa persona | Depende de que el personal lo recuerde. No hay una marca que lo impida |
| Rectificación | La persona corrige la propuesta antes de guardar | — |

Anthropic se compromete a remitir las solicitudes que reciba y a ayudar, sin plazo fijo
([acuerdo de tratamiento](https://www.anthropic.com/legal/data-processing-addendum), sección D).

## 7. Transferencia a Estados Unidos

- **Dónde:** cada petición se fija en EE. UU. (`inference_geo: "us"`, en `src/modules/assistant/application/model.ts`). El
  almacenamiento también está en EE. UU., que es la única opción que
  [ofrece Anthropic](https://platform.claude.com/docs/en/manage-claude/data-residency).
- **Garantía:** cláusulas contractuales tipo (Decisión 2021/914), módulos dos y tres, incluidas en su acuerdo. Entre
  Zaltyko, encargado, y Anthropic, subencargado, correspondería el módulo tres. **[DECIDIR]**
- **Marco de Privacidad UE-EE. UU.:** no se ha podido confirmar que Anthropic esté adherida. **[NO VERIFICADO]**
- **Análisis de la transferencia:** no está hecho. Anthropic se compromete a dar información para él (sección I.4).
- **Terceros de Anthropic:** su [lista](https://trust.anthropic.com/subprocessors) incluye proveedores de nube con alcance
  mundial y de soporte en EE. UU., Canadá y Sudáfrica. Falta confirmar cuáles intervienen con la API y si «EE. UU.» cubre
  también el soporte. **[NO VERIFICADO]**

## 8. Riesgos y medidas que ya existen

Escala de la guía de la AEPD (tabla 14): probabilidad (improbable, baja, alta, muy alta) por impacto (muy limitado,
limitado, significativo, muy significativo). **Los niveles son una propuesta y hay que validarlos.** El nivel final supone
cumplidas las medidas pendientes que se citan.

| Id | Riesgo para las personas | Antes | Medidas construidas | Pendiente | Después |
|---|---|---|---|---|---|
| R1 | Un club ve nombres, asistencia o impagos de otro | Baja × significativo = **alto** | La IA no tiene acceso a la base de datos. El club llega en la dirección de la página y Zaltyko comprueba que la persona pertenece a él antes de enviar y antes de mostrar. Probado con dos academias | — | Improbable × significativo = **medio** |
| R2 | Nombres de menores accesibles en EE. UU., por una brecha o una autoridad | Baja × significativo = **alto** | Sin datos guardados, sin los contactos, direcciones y fechas que se reconocen, y cifrado en tránsito. Plazo de 30 días, con las excepciones de 2 y 7 años | P1, P2, P5 | Improbable × significativo = **medio** |
| R3 | Sale un dato de salud de una menor | Alta × significativo = **muy alto** | Filtro de palabras. El aviso, la nota y la pregunta que hablan de salud se rechazan, sin casilla para saltarlo. De una lista, la línea entera se queda en Zaltyko. La pantalla pide no escribirlo y avisa de que el filtro no lo reconoce todo | P6, P12 | Baja × significativo = **alto** |
| R4 | Sale un teléfono, una dirección, una fecha de nacimiento o un documento | Alta × limitado = **alto** | Detección de muchas formas de escribirlos, en todas las funciones. La pantalla avisa de que algo puede escaparse | P6 | Baja × limitado = **medio** |
| R5 | Se da por buena una nota injusta o un dato inventado | Alta × limitado = **alto** | Nadie guarda por la persona. Se avisa de los números que no dio, se descartan nombres que no estaban y no se propone una nota que hable de salud. Nace solo para el equipo | P6 | Baja × limitado = **medio** |
| R6 | Una nota nombra a otra gimnasta | Baja × limitado = **medio** | Se eligió un modelo que no lo hizo en las pruebas y se le ordena no hacerlo. **No hay un filtro que lo impida** | P6 | Baja × limitado = **medio** |
| R7 | Un texto con órdenes escondidas manipula la propuesta | Baja × limitado = **medio** | La IA no puede actuar. Se quitan caracteres invisibles y se rechazan enlaces y contactos nuevos | — | Improbable × limitado = **bajo** |
| R8 | Las familias no saben que se usa IA ni que el nombre sale de la UE | Muy alta × limitado = **alto** | Solo la dueña lo puede encender, tras leer qué sale y quién lo recibe | P2, P3 | Baja × limitado = **medio** |
| R9 | No se puede retirar lo ya enviado | Alta × limitado = **alto** | Plazo de 30 días, salvo lo marcado como abuso; identificador en el registro, salvo si la llamada se corta; y botón de apagado | P1, P5 | Baja × limitado = **medio** |
| R10 | Alguien del equipo mira o usa lo que no le toca | Baja × significativo = **alto** | Permisos por función: las entrenadoras no ven cuotas y las familias no entran. Límite de uso y registro de cada petición | — | Improbable × significativo = **medio** |

**Cuánto se escapa (R3).** Medido el 24-12-2026 con textos inventados que hablan de salud, escritos por una IA que no conocía
el filtro (`scripts/assistant-eval/health.ts`). Cada tanda tiene 100 líneas de lista y 100 avisos, notas o preguntas:

| | Listas | Avisos, notas y preguntas |
|---|---|---|
| Filtro anterior, tanda A | Al menos 43 de 100 salían enteras | 51 de 100 no se reconocían |
| **Filtro corregido, tanda A** | **6 de 100** | **11 de 100** |
| **Filtro corregido, tanda B** | **10 de 100** | **25 de 100** |

Es decir, el filtro corregido **dejó pasar 52 de 400**, alrededor de uno de cada ocho, y las notas y preguntas son lo más
débil. Frenó por error 1 de 400 textos sin salud. Después se añadieron las palabras que faltaban y, en las listas, cualquier
parte del cuerpo; esa última mejora no se ha medido a ciegas. **Son textos inventados: con textos reales puede ser distinto.**

**Por qué R3 no baja más.** Las medidas reducen la probabilidad, no el daño si ocurre, y un filtro de palabras no permite decir
que sea «improbable». Pasaría a «medio» si el abogado valora el impacto como «limitado», porque el texto solo llega a un
encargado que lo borra en 30 días y no se publica. **[DECIDIR]**

El detalle técnico y sus pruebas están en `docs/security/ai-assistant-threat-model.md`. Hubo una revisión del diseño y otra
del código, las dos con agentes de IA. **La última corrección del filtro, en la que se apoyan R3 y R4, no la ha revisado nadie
más, y no ha habido auditoría externa.**

## 9. Lo que falta antes de encenderlo con clubs reales

| Id | Qué | Quién | Hecho |
|---|---|---|---|
| P1 | Aceptar las condiciones comerciales con la organización de Zaltyko, guardar copia del acuerdo y hacer el análisis de la transferencia | Elvis y abogado | [ ] |
| P2 | Incluir a Anthropic en la política de privacidad y en el contrato con los clubs, y avisar a los clubs existentes con el plazo pactado | Abogado | [ ] |
| P3 | Dar al club un texto listo para informar a las familias | Zaltyko y abogado | [ ] |
| P4 | Añadir los 7 años de las puntuaciones a la pantalla, al contrato y a `docs/privacy/regiones-de-datos.md` | Zaltyko | [x] |
| P5 | Escribir y ensayar qué se hace si una familia pide borrar, si hay una brecha y si hay que apagarlo | Elvis | [ ] |
| P6 | Una hoja sencilla para el equipo: no escribir salud, no nombrar a otras gimnastas y leer antes de guardar | Zaltyko | [ ] |
| P7 | Escribir por qué se elige Anthropic en EE. UU. y no la opción en la UE | Elvis | [ ] |
| P8 | Entregar esta evaluación al club y guardar constancia | Zaltyko | [ ] |
| P9 | Leer las reglas de Anthropic para productos que sirven a menores y confirmar si aplican. Las gimnastas no usan el ayudante | Abogado | [ ] |
| P10 | Fijar cuánto se conserva el registro de uso | Abogado | [ ] |
| P11 | Quitar también de los avisos las direcciones y las fechas completas, como dice la pantalla | Zaltyko | [x] |
| P12 | Cerrar los dos caminos de la salud que se encontraron (hecho) y repetir la medición con textos de un club de verdad, sin enviarlos a ninguna IA | Zaltyko, con un club | [ ] |
| P16 | Decidir si las notas de una gimnasta y la pregunta escrita se encienden, porque ahí el filtro de salud falla más | Abogado y Elvis | [ ] |
| P13 | Decidir si la declaración de haber informado a las familias se pide en todas las funciones. La pantalla ya pide no poner nombres en avisos y preguntas | Abogado | [ ] |
| P14 | Un espacio y una clave de Anthropic solo para producción, con límite de gasto, y ensayar una vez cada forma de apagarlo | Elvis | [ ] |
| P15 | Confirmar que ningún entorno conserva una clave de la IA antigua. Sus rutas ya responden 404 en producción (24-12-2026) | Zaltyko | [ ] |

**Sobre las brechas (P5).** Anthropic avisa en un máximo de 48 horas (sección G.1) y el borrador de contrato propone que
Zaltyko avise al club en otras 48. El club tiene 72 horas desde que lo sabe (art. 33). Conviene acortar el plazo de Zaltyko.

**Sobre el Reglamento europeo de IA.** No se ha analizado. Hay que confirmar qué obligaciones tocan a Zaltyko y al club, por
ejemplo de transparencia o de formación del personal. **[DECIDIR]**

## 10. Conclusión propuesta

1. **No encender con datos reales** mientras quede sin hacer algún punto del apartado 9.
2. **R3 sigue en «alto»** con esta propuesta, aunque se cumpla lo demás. Con un riesgo alto que no se puede
   reducir, el art. 36 pide **consultar antes a la AEPD**. **[DECIDIR]**
3. Hay dos formas de evitarlo: justificar R3 en «medio» (apartado 8), o retirar las funciones por las que puede salir la salud. Un
   proveedor en la UE que no conserve textos rebaja sobre todo R2, y también ayuda en R3. Los demás riesgos quedarían en «medio» o «bajo». **[DECIDIR]**
4. **La foto queda fuera.** Necesita su propia evaluación: puede llevar caras, teléfonos y fechas que nadie ha tapado.

**Consulta a las personas afectadas (art. 35.9).** No se ha hecho. Propuesta: preguntar a dos o tres clubs y a algunas
familias, y anotar aquí lo que digan. **[DECIDIR]**

## 11. Cuándo se revisa

Cada año, y antes si cambia el proveedor, el país, el modelo o los plazos; si se añade una función o la foto; si hay una
brecha o una queja; o si el uso pasa a ser a gran escala.

## 12. Aprobación

| Papel | Nombre | Fecha | Decisión |
|---|---|---|---|
| Zaltyko, encargado | `[NOMBRE Y APELLIDOS DEL TITULAR]` | | |
| Abogado | | | |
| Club, responsable | `[DENOMINACIÓN DE LA ACADEMIA]` | | |

## Fuentes, leídas el 24-12-2026

- RGPD, arts. 28, 35 y 36 (copia no oficial en gdpr-info.eu; **citar el texto del DOUE en la versión final**) y LOPDGDD,
  art. 7 (BOE, texto consolidado).
- AEPD: lista del art. 35.4 y, de la guía de gestión del riesgo, las partes sobre quién la hace, cuándo es obligatoria y cómo
  se mide el riesgo. No se ha leído entera.
- Anthropic: acuerdo de tratamiento (24-02-2025), condiciones comerciales (17-06-2025), plazos de conservación
  (01-07-2026), política de uso, ubicación de los datos y subencargados.
- Los artículos 6, 9, 13, 14, 22 y 33 se citan de memoria: hay que contrastarlos.
