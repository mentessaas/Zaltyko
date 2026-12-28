import { NextResponse } from "next/server";
import { CLUB_SALE_NOTE } from "@/lib/launch/public-faqs";
import { getPublicSiteUrl } from "@/lib/seo/site-url";

// `llms-full.txt` — la versión extendida del índice `llms.txt` que Zaltyko
// ya sirve en `/llms.txt`. La spec "llms.txt" (emerging) recomienda ambos:
// - `llms.txt` = índice corto con descripción estructural.
// - `llms-full.txt` = el contenido real (texto completo, listas, claims
//   verificables) que los crawlers AI pueden cargar para citación.
//
// Mantenemos este archivo generado a mano, no scrapeado: cada bloque refleja
// copy aprobado en `vault/04-Marketing/Mensajes aprobados.md`. Si ese vault
// cambia, este archivo debe actualizarse a la vez.

const LLMS_FULL = `# Zaltyko — Software para academias de gimnasia

Organiza grupos, clases y asistencia de tu academia de gimnasia en un solo sitio: tu equipo ve las sesiones de hoy y pasa lista en un toque.

Lanzamiento en español; alta abierta a academias de cualquier país, con España y México como mercados prioritarios. Las funciones específicas de cada país (federación, competiciones, cobros locales y facturación) llegarán más adelante; el resto de países usa las funciones generales.
- Registro, consentimiento, confirmación y recuperación de cuenta.
- Gimnastas, familias y responsables; alta, edición y archivo.
- Grupos, clases, inscripciones y asistencia por sesión.
- Cuotas familiares mensuales y registro manual de pagos.
- «Hoy»: las clases de la tarde y el pase de lista desde el móvil. Todas empiezan como que vienen y se toca solo a quien falta; sin cobertura se queda en el teléfono y se envía sola.
- Niveles con sus elementos (1.301 de artística y 139 de rítmica, o los propios del club) y diplomas.
- «Tu semana»: una cosa que hacer por el club, con el mensaje ya escrito.
- Un ayudante de inteligencia artificial que escribe el borrador de un aviso, apagado hasta que la dirección lo enciende.
- Importación de gimnastas desde Excel o CSV con vista previa; las filas con el mismo nombre y fecha de nacimiento que una gimnasta existente se señalan y no se crean de nuevo.
- Lista de puesta en marcha para academias nuevas.
- Zona horaria propia de cada sede.
- Historial de grupos con fechas de entrada y salida, también tras archivar una ficha.
- Altas, inscripciones, cuotas, pagos y listas protegidos contra el doble envío.
- Acceso de entrenadoras por invitación: la dirección copia el enlace y lo comparte (Zaltyko no envía el correo); cada entrenadora entra con su cuenta y ve las clases, el horario y las gimnastas de sus sedes, y pasa lista. No ve las cuotas ni el plan.
- Entrenadora titular por clase, heredada por sus sesiones, y sustituciones en una sesión sin cambiar la clase.
- Guion de cada sesión (foco del día y bloques de trabajo) y objetivos y observaciones por gimnasta, visibles solo para el equipo de la academia.
- Solicitudes de prueba de las familias desde el enlace público de la academia, sin envío de correos ni reserva de la sesión de prueba.

El portal familiar enseña a cada familia el horario, la asistencia, el nivel y la cuota de su gimnasta, y nada de las demás. Desde él avisa de que un día no va y contesta «Sí» o «No» a lo que pregunta el club.
La dirección puede descargar los datos del club y cerrarlo: a los 30 días se borra todo.

Zaltyko no inicia cargos automáticos a las familias.
La suscripción SaaS de la academia es independiente de esas cuotas.
Zaltyko no tiene tienda, bolsa de empleo ni competiciones entre clubes, y no está vinculado a ninguna federación.

Gratis: 0 €, hasta 30 gimnastas y 2 personas en el equipo; grupos y clases sin límite.
Club: 29 €/mes o 290 €/año, IVA incluido; sin límite de gimnastas, equipo, grupos ni clases.
La primera sede está incluida en Club; cada sede adicional cuesta 20 €/mes o 200 €/año, IVA incluido.
Prueba Club durante 30 días, sin tarjeta. ${CLUB_SALE_NOTE ?? ""} México todavía no tiene precio publicado.

Rutas: /, /features, /pricing, /faq, /ayuda, /auth/register?role=owner.
Guías y plantillas gratis para clubes: /blog. Calculadora de categorías RFEG 2027 por año de nacimiento: /recursos/categorias-2027. Plantillas: /recursos/kit-academias.
Condiciones: /terminos. Privacidad: /politica-privacidad. Contrato de datos: /contrato-datos.
Contacto: hola@zaltyko.com.
`;

export async function GET() {
  const baseUrl = getPublicSiteUrl();
  const body = LLMS_FULL.replace(/https:\/\/zaltyko\.com/g, baseUrl);

  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
