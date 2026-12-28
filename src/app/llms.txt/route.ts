import { NextResponse } from "next/server";

import { CLUB_SALE_NOTE } from "@/lib/launch/public-faqs";

const LLMS_CONTENT = `# Zaltyko — Software para academias de gimnasia

Detalle: /llms-full.txt.

Lanzamiento en español; alta abierta a academias de cualquier país, con España y México como mercados prioritarios.
- Gimnastas con su familia, sus clases, su nivel y sus cuotas en una ficha.
- Grupos, clases y horario de la semana; pase de lista desde el móvil, también sin cobertura.
- Cuotas mensuales por familia y registro manual de los pagos.
- Niveles con sus elementos (1.301 de artística y 139 de rítmica) y diplomas.
- Portal de las familias: horario, asistencia, nivel y cuota de su gimnasta; avisar de que no va y contestar a los avisos del club.
- «Tu semana»: una cosa que hacer por el club, con el mensaje ya escrito.
- Un ayudante de inteligencia artificial que escribe avisos, apagado hasta que la dirección lo enciende.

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
  return new NextResponse(LLMS_CONTENT, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
