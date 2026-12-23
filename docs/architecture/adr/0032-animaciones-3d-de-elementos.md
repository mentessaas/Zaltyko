# ADR-0032 — Animaciones 3D de los elementos

- Estado: **propuesto**. La dirección la decidió Elvis el 4-12-2026 (rechazo del 2D, plan 3D y prueba aprobada a ojo); falta que apruebe este texto. Con este ADR no se enciende ninguna bandera ni se publica nada: cada paso necesita su permiso.
- Alcance:
  - `scripts/element-library/animation3d/`: motor de movimiento en Python.
  - `src/modules/element-library/animation3d/`: visor de la ficha.
  - `src/modules/element-library/data/<edición>/animaciones3d/`: un archivo por elemento.
  - `public/element-library/3d/`: cuerpos de la gimnasta y el gimnasta.
- Relacionados:
  - ADR-0029: biblioteca de elementos.
  - ADR-0031: pictogramas y animaciones 2D. Este ADR sustituye su dibujo 2D y conserva su sala limpia, «el navegador solo pinta» y la línea de atribución.

## Contexto

- **Las animaciones 2D no convencen.** El 4-12-2026 Elvis las rechazó: se ven mal, no se entiende el movimiento y un entrenador no se fiaría. Se apagaron en producción ese día (`ZALTYKO_ELEMENT_LIBRARY_ANIMATIONS_ENABLED=false`).
- **Por qué falló el 2D.** El movimiento lo inventaban agentes sin referencia real y el dibujo plano necesitaba trucos (anillo de pirueta, falsa vista frontal). Las comprobaciones medían geometría, no si parecía gimnasia.
- **Referencia de formato:** 3D Gym (FB Curves): figura 3D que se gira y se acerca, cámara lenta y fases explicadas. No ofrece licencias públicas y ninguna biblioteca libre cubre la gimnasia.
- **Límites que puso Elvis:** no puede grabar gimnastas; sin gasto, solo código abierto y datos de uso libre; empezar por unos 60 elementos básicos.
- **Prueba hecha.** Cuatro elementos (rueda lateral, mortal atrás agrupado, mortal atrás extendido con pirueta y kip) con cuerpo realista. Elvis los vio en el navegador y aprobó seguir.

## Decisión

1. **Un solo formato: figura 3D en la ficha.** Se gira, se acerca, tiene vistas fijas (lateral, 3/4, frontal y superior), cámara lenta, barra de tiempo, trayectoria del centro de masas y fases con texto de entrenador.
2. **El movimiento se calcula antes, en Python.** El navegador solo pinta.
   - **Vuelos:** parábola del centro de masas y conservación del momento angular con la inercia de cada postura.
   - **Balanceos en barra:** péndulo con el cuerpo cambiando de forma.
   - **Apoyos en suelo:** contactos fijos y posturas descritas en términos de entrenador.
   - **Capturas reales:** las de CMU se pueden usar donde existan y se vean mejor; en la rueda de la prueba se vio mejor la calculada.
3. **Medidas de vídeo solo para calibrar.** De pocos vídeos públicos por elemento se miden tiempos y ángulos. Reglas:
   - nunca descarga masiva; se prefieren canales oficiales y adultos; se evitan menores en entornos privados o de club;
   - el vídeo se procesa en local y se borra; ningún fotograma ni vídeo entra en el repositorio ni en la app;
   - la lista de fuentes queda en una nota privada, fuera del repositorio;
   - no se entrena ningún modelo;
   - es una zona gris legal que asume Elvis y que queda pendiente de su abogado.
4. **Sala limpia, como en el ADR-0031.** Para animar no se abren los PDF ni los dibujos de la FIG, y los agentes que escriben código tampoco. Nada sale de Upgrade Gymnastics ni de GymPro Atlas. Las especificaciones 2D ya aceptadas se reutilizan como hechos: rotación, piruetas, contactos y lado de caída.
5. **Cuerpo propio de uso libre.** MPFB2 / MakeHuman (recursos CC0), con el maillot pintado sobre el cuerpo. No se usan AMASS, SMPL, SFU, los movimientos de DeepMimic, LAFAN1, archivos de Mixamo, MB-Lab ni modelos de pago.
6. **Un archivo de datos por elemento (formato 3).** JSON con el esqueleto, 60 fotogramas por segundo, posición de la raíz y rotaciones por fotograma, aparato y sus medidas, fases en español y procedencia (`fisica` o `captura-cmu`).
7. **Visor con `three` empaquetado en la app.** Sin CDN, sin WebAssembly y sin react-three-fiber, por la política de seguridad de contenidos y por la versión de React. Se carga solo al abrir la ficha.
8. **Aceptación a ojo.** Las comprobaciones automáticas solo filtran. Un elemento se publica cuando Elvis lo ve en staging y dice que sí.
9. **Bandera propia**, apagada por defecto: `ZALTYKO_ELEMENT_LIBRARY_3D_ENABLED`. El 2D queda en el código, apagado, hasta decidir su retirada.
10. **Accesibilidad.** Sin reproducción automática con «reducir movimiento», botones reales y teclado para vistas y velocidad, texto alternativo con las fases e imagen fija si no hay WebGL.
11. **Atribución.** El pie de la ficha mantiene la línea del ADR-0031. Si algún elemento publicado usa una captura de CMU, se añade su crédito: «The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.»

## Alternativas descartadas

- **Seguir arreglando el 2D:** diez rondas no dieron algo creíble.
- **Licencia de 3D Gym o encargo a un animador:** tienen coste; quedan como salida si el 3D propio no llega al nivel.
- **IA de texto a movimiento:** no sabe hacer un elemento con nombre de forma correcta.
- **Convertir vídeo a 3D:** falla en invertidos y piruetas, y obligaría a usar el vídeo de terceros como fuente del movimiento.
- **Entrenar un modelo con vídeos de internet:** coste, riesgo legal y el mismo fallo en invertidos.

## Consecuencias

- **Trabajo por tandas de unos 10 elementos:** medir, generar, validar, revisar fotogramas, staging, aprobación de Elvis, PR y producción con su permiso.
- **Comprobaciones que hoy fallan por poco** en tres de los cuatro elementos de la prueba (deriva del momento angular, dos límites articulares, un salto de velocidad). Están anotadas en el README del motor; no se ven a simple vista.
- **Límites conocidos:** la pirueta está impuesta y no nace de la acción de los brazos; los apoyos en suelo no calculan fuerzas; barras, anillas y caballo no tienen capturas libres y dependen de la física y del ojo de Elvis.
- **Peso:** cada cuerpo ronda 1 MB y cada elemento entre 60 y 200 KB sin comprimir; hay que cuantizar antes de servirlos.
- **Falta el cuerpo masculino** y repasar la deformación en posturas extremas.

## Decisiones de Elvis

Tomadas el 4-12-2026:

1. Apagar el 2D en producción y rehacerlo en 3D.
2. No se graba a gimnastas; sin gasto; solo código abierto y datos libres.
3. Vídeos públicos solo para medir tiempos y ángulos.
4. Empezar por unos 60 básicos; cada elemento lo aprueba él a ojo.
5. Tras ver la prueba: «Sí, seguimos».
