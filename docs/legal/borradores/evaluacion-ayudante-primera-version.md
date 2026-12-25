# Ayudante de IA, primera versión: análisis para encenderlo

> **Escrito por una IA (Claude) el 25-12-2026 a petición de Elvis, que no tiene abogado. No es asesoramiento jurídico y ningún
> jurista lo ha revisado.** Elvis decidió publicar si el análisis salía bien. Completa a `evaluacion-impacto-ayudante.md`, que
> sigue valiendo para lo que queda apagado.

## Conclusión

| Parte del ayudante | ¿Se enciende? | Por qué |
|---|---|---|
| Botones de preguntas | **Sí** | No usan IA. Zaltyko contesta con sus datos y no sale nada |
| Escribir un aviso | **Sí** | Es un texto general para todas las familias. No necesita datos de nadie y se tapan los nombres que el club tiene guardados |
| Ordenar una lista | **No** | Envía nombres de menores a EE. UU. y el filtro de salud no lo reconoce todo |
| Nota de una gimnasta | **No** | Trata de una menor concreta, y ahí el filtro de salud falla más |
| Pregunta escrita y foto | **No** | Pueden llevar nombres, caras o salud, y los botones ya resuelven lo habitual |

Lo apagado necesita `ZALTYKO_ASSISTANT_NAMES_ENABLED`, que **no se pone en producción**. Su evaluación deja un riesgo alto, y con
riesgo alto el art. 36 RGPD obliga al responsable, que es cada club, a
[consultar antes a la AEPD](https://www.aepd.es/derechos-y-deberes/cumple-tus-deberes/medidas-de-cumplimiento/consulta-previa).

## Qué sale en un aviso

Sale lo que la persona escribe, hasta 600 caracteres. Antes se cambian por marcas los nombres de gimnastas, familias, equipo,
invitaciones y solicitudes de prueba que el club tiene guardados, si se reconocen, el nombre del club, los teléfonos, correos, direcciones, documentos y fechas completas. Si el texto habla
de salud y el filtro lo reconoce, no se envía. Al volver, Zaltyko repone lo tapado.

**Lo que puede escaparse:** un nombre que no esté guardado, un mote o diminutivo, dos nombres pegados, un nombre guardado que
también es una palabra corriente y va en minúscula («campos», «abril»), o una alusión a la salud que el filtro no conozca. La pantalla lo avisa.

## Riesgos de esta versión

Con la escala de la guía de la AEPD (tabla 14). Es una propuesta de quien construyó el sistema.

| Riesgo | Queda en | Por qué |
|---|---|---|
| Nombres de menores en EE. UU. | Medio | No hace falta escribirlos, los guardados que se reconocen se tapan y el texto se borra en 30 días |
| Un dato de salud de una menor | Medio | Tendrían que fallar a la vez el filtro de salud y el de nombres. Aun sin nombre, en un grupo pequeño se podría saber quién es, por eso no baja más |
| Un club ve datos de otro | Medio | La IA no tiene acceso a la base de datos |
| Las familias no saben que se usa IA | Bajo | El aviso lleva una línea que lo dice y está en la política de privacidad. El club puede borrar la línea |
| Un aviso con un dato equivocado | Bajo | Lo lee y lo envía una persona. La pantalla señala números y fechas dudosos |

Ninguno queda en alto, así que esta versión no parece exigir consulta previa.

## Las cinco preguntas que iban al abogado

1. **¿Vale esta evaluación para el club?** La obligación es suya (art. 35 RGPD) y Zaltyko le ayuda (art. 28.3.f). Este documento
   se le entrega si lo pide; no sustituye su decisión.
2. **¿Bastan las cláusulas tipo para EE. UU.?** Son una garantía válida (art. 46 RGPD) y vienen en el acuerdo de tratamiento de
   Anthropic. Dos fuentes secundarias, de junio y noviembre de 2026, dicen que Anthropic **no** está en el Marco de Privacidad
   UE-EE. UU.; no se ha comprobado en la lista oficial. Análisis de la transferencia, abajo.
3. **¿Con qué base y qué se dice a las familias?** La base la fija el club; la más razonable para ayudarse a redactar es el
   interés legítimo (art. 6.1.f). Se informa en la política de privacidad y en el propio aviso.
4. **¿Es proporcionado enviar apellidos?** No hace falta para un aviso, y se tapan los guardados que se reconocen.
5. **¿Consulta a la AEPD?** Para esta versión, no lo parece. Para listas y notas, sí mientras el riesgo siga alto.

## Análisis de la transferencia

- **Quién recibe:** Anthropic, con proceso y almacenamiento en EE. UU. Contrata Anthropic Ireland, Limited para clientes del EEE.
- **Riesgo legal:** las leyes de vigilancia de EE. UU. pueden alcanzar a un proveedor de este tipo. La decisión de adecuación de
  2023 considera suficientes las garantías de ese país, que valen también para envíos con cláusulas tipo. Está recurrida ante el
  Tribunal de Justicia (C-703/25 P), sin sentencia conocida.
- **Lo que lo reduce:** textos cortos y generales, con nombres y contactos tapados, borrados en 30 días. Un texto marcado como
  abuso se guarda hasta 2 años, y su puntuación, hasta 7.
- **Si cae la adecuación:** apagar el ayudante, o pasar a Claude en Amazon Bedrock, Estocolmo, que ya está en el código.
- **Motivo de elegir EE. UU. y no la opción europea:** lo decidió Elvis el 24-12-2026 contra la recomendación técnica. No hay un
  motivo escrito.

## Reglamento europeo de IA

Fuente: [directrices de la Comisión sobre el art. 50](https://eur-lex.europa.eu/eli/C/2026/6005/oj), leídas en parte.

- **Riesgo:** redactar avisos no está entre los usos de alto riesgo. No puntúa ni decide sobre nadie.
- **Marcar los textos (art. 50.2):** aplica a Zaltyko, porque redactar desde un apunte no es una simple corrección (punto 92). Se
  puede usar la marca del proveedor del modelo (punto 74), pero Zaltyko sigue respondiendo. Claude Sonnet 5.5
  [lleva una marca estadística](https://support.claude.com/en/articles/16266773-how-claude-marks-ai-generated-content) en el
  texto, que en textos muy cortos puede no detectarse.
- **Lo que no se cumple del todo:** las directrices piden que quien recibe el texto tenga cómo comprobarlo (puntos 75 a 78), y el
  detector de Anthropic para textos no está abierto al público. Zaltyko lo suple con una línea visible. Hay que revisarlo cuando
  haya un detector.
- **Etiqueta visible (art. 50.4):** no parece obligatoria para un aviso a las familias, que va a un grupo cerrado y lo revisa una
  persona (punto 131). Se pone igualmente.
- **Formación (art. 4):** hay que apoyar que el equipo sepa usarlo. Lo cubren las explicaciones de la pantalla.

## Reglas de Anthropic sobre menores

Se dirigen a productos que los menores [usan directamente](https://support.claude.com/en/articles/9307344-responsible-use-of-anthropic-s-models-guidelines-for-organizations-serving-minors).
Aquí solo lo usa el personal del club, así que no parecen aplicar.

## Qué hacer si pasa algo

| Caso | Pasos |
|---|---|
| Una familia pide que se borre | El aviso guardado se borra en Zaltyko como siempre. En Anthropic desaparece en 30 días. Si hay prisa, escribir a Anthropic con el identificador de la petición, que está en el registro, salvo si la llamada se cortó |
| Una brecha | Apagar, anotar hora y alcance, y avisar al club **en 24 horas**. El club tiene 72 para la AEPD (art. 33) |
| Hay que apagarlo | Un club: la pantalla, o `suspended_at` en `zaltyko.assistant_settings`. Todos: quitar `ZALTYKO_ASSISTANT_ENABLED` y publicar. De golpe: anular la clave en la consola de Anthropic |

## Lo que sigue pendiente

- **El contrato de encargado con cada club (art. 28 RGPD).** Es de todo Zaltyko, no solo del ayudante, y hoy se ofrece a petición.
  Hace falta **antes de que un club real meta datos de gimnastas**.
- Una clave de Anthropic solo para producción, con límite de gasto. La crea Elvis.
- Fijar cuánto se guarda el registro de uso, que no lleva textos.
- Revisión por un jurista cuando sea posible, y siempre antes de encender listas o notas.
