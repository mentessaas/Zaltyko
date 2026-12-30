import type { Metadata } from "next";
import {
  type LegalSection,
  PublicLegalSections,
  PublicPageHeader,
  PublicPageShell,
  PublicReadingColumn,
} from "@/app/(site)/mat/PublicPage";
import { getPublicSiteUrl } from "@/lib/seo/site-url";
import { SellerIdentification } from "@/components/legal/SellerIdentification";
import { legalTextsDateLabel } from "@/lib/legal/legal-date";

const baseUrl = getPublicSiteUrl();

const sections: LegalSection[] = [
  {
    title: "1. Quién presta el servicio",
    paragraphs: [
      "Zaltyko es el nombre comercial con el que presta este servicio, como autónomo, la persona que aparece arriba en «Identificación de Zaltyko» («nosotros»). Ahí tienes su nombre, su NIF, su domicilio y cómo contactar.",
      "No está inscrita en el Registro Mercantil. La actividad no necesita autorización administrativa ni es una profesión regulada, y no seguimos ningún código de conducta.",
    ],
  },
  {
    title: "2. Qué contratas y con quién",
    paragraphs: [
      "Zaltyko es un servicio por internet para llevar un club o academia de gimnasia: gimnastas, familias, grupos, horario, asistencia, niveles, cuotas y avisos. Funciona en el navegador de un móvil, una tableta o un ordenador actualizados, con conexión a internet.",
      "Estas condiciones son un contrato entre nosotros y el club, academia, asociación o persona que crea la cuenta («tu club» o «tú»). Al crearla confirmas que puedes contratar en su nombre.",
      "Si tu club es una asociación o entidad sin ánimo de lucro que no actúa como empresa, la ley lo trata como consumidor. En ese caso tiene además los derechos de los apartados 8 y 11, y las normas de consumo están por encima de estas condiciones.",
      "Las cuotas de tus familias son cosa de tu club y no tienen que ver con lo que pagas a Zaltyko. Hoy no las cobramos nosotros: tú apuntas los pagos que recibes.",
    ],
  },
  {
    title: "3. Tu cuenta y tu equipo",
    paragraphs: [
      "Quien crea la cuenta lleva la dirección del club en Zaltyko. Responde de que los datos sean verdaderos, invita al equipo y decide qué puede hacer cada persona. Da a cada una solo el acceso que necesita y quítaselo cuando deje el club.",
      "Guarda bien tu contraseña y no la compartas. Si crees que alguien ha entrado sin permiso, escríbenos cuanto antes a hola@zaltyko.com.",
    ],
  },
  {
    title: "4. Planes y precios",
    paragraphs: [
      {
        table: {
          caption: "Planes y precios",
          head: ["Plan", "Qué incluye", "Precio final, con IVA", "Sin IVA"],
          rows: [
            ["Gratis", "Hasta 30 gimnastas, 2 personas en el equipo, contando a la dirección, y una sede", "0 €", "0 €"],
            ["Club, por meses", "Gimnastas, equipo, grupos y clases sin límite. La primera sede va incluida", "29 € al mes", "23,97 €"],
            ["Club, por años", "Lo mismo, pagado de una vez", "290 € al año", "239,67 €"],
            ["Sede extra, por meses", "Cada sede además de la incluida", "20 € al mes", "16,52 €"],
            ["Sede extra, por años", "Cada sede además de la incluida", "200 € al año", "165,29 €"],
          ],
        },
      },
      "Son precios para clubes con sede fiscal en la Península o Baleares, con el IVA general del 21 %. El IVA se calcula sobre la suma, así que con sedes extra el total puede variar unos céntimos. Antes de pagar siempre ves el importe exacto.",
      "De momento no se puede contratar Club si la sede fiscal está en Canarias, Ceuta, Melilla o fuera de España. El plan Gratis sí se puede usar.",
      "Prueba gratis de Club: 30 días, una vez cada 12 meses y sin tarjeta. Al terminar vuelves a Gratis y no se cobra nada.",
    ],
  },
  {
    title: "5. Cómo se contrata Club",
    paragraphs: [
      {
        list: [
          "En tu panel abres «Plan y facturación» y eliges pagar por meses o por años.",
          "Indicas dónde está la sede fiscal de tu club y escribes la razón social y el NIF.",
          "Marcas la casilla con la que pides que el servicio empiece ya (apartado 8).",
          "Pulsas «Contratar Club» y después «Continuar al pago seguro», que abre la página de pago de Stripe. Ahí ves el plan, las sedes extra, el IVA y el total.",
          "Escribes la dirección de facturación, eliges cómo pagar y pulsas «Pagar y suscribirse». Al pulsarlo te obligas a pagar.",
          "Te mandamos un correo de confirmación con lo que has contratado, en 24 horas como máximo.",
        ],
      },
      "Hasta el último botón puedes volver atrás y cambiar lo que quieras. Si sales sin pagar, no se cobra nada. Si ves un error después, escríbenos y lo corregimos.",
      "El contrato se hace en español. El correo de confirmación es tu copia: guárdalo. Nosotros conservamos el registro de la compra y puedes pedirnos una copia. Esta página se puede guardar o imprimir.",
    ],
  },
  {
    title: "6. Pagos, renovación y facturas",
    paragraphs: [
      "El contrato no tiene permanencia. Se paga por adelantado, cada mes o cada año, y se renueva solo por el mismo tiempo hasta que lo canceles.",
      "Si pagas por años, te avisamos por correo al menos 15 días antes de cada renovación, con la fecha hasta la que puedes cancelar.",
      "Si abres o cierras una sede extra a mitad de periodo, el recibo siguiente suma o descuenta la parte que toca. Si pagas por años, eso va en la renovación.",
      "Los pagos los gestiona Stripe. No vemos ni guardamos el número de tu tarjeta. Si un cobro falla, lo verás en «Plan y facturación» y Stripe lo vuelve a intentar. Si no se resuelve, tu club pasa a Gratis hasta que se cobre. No se borra nada.",
      "Por cada cobro emitimos una factura completa y te la mandamos por correo electrónico. Si la prefieres en papel, pídela: no cuesta nada.",
    ],
  },
  {
    title: "7. Cancelar y cerrar la cuenta",
    paragraphs: [
      "Puedes cancelar cuando quieras en «Plan y facturación», con el botón «Gestionar suscripción». Si no puedes entrar, escríbenos a hola@zaltyko.com y lo hacemos nosotros. No hay penalización.",
      "Al cancelar conservas Club hasta el final de lo que ya has pagado, y no se renueva. Si tu club es consumidor, paga por años y prefiere irse antes, le devolvemos los meses completos que no vaya a usar.",
      "Después tu club pasa a Gratis con todos sus datos. Si tiene más gimnastas de las que caben en Gratis, lo ves todo, pero no puedes cambiar nada hasta que archives las que sobran o vuelvas a Club.",
      "Para cerrar el club y borrar sus datos, alguien de la dirección pulsa «Cerrar el club» en «Plan y facturación». También puedes pedírnoslo a hola@zaltyko.com. Desde ese día hay 30 para echarse atrás; después lo borramos y no se puede recuperar. Antes descarga tus datos en esa misma página; si tienes muchos y no sale, pídenoslos y te los mandamos. El contrato de datos dice qué pasa con ellos al cerrar.",
      "Podemos suspender o cerrar una cuenta que incumpla gravemente estas condiciones o si lo exige una autoridad. Avisamos antes, salvo que la urgencia o la ley lo impidan, y te damos ocasión de descargar tus datos.",
    ],
  },
  {
    title: "8. Derecho a desistir en 14 días",
    paragraphs: [
      "Este derecho es de los clubes que contratan como consumidores (apartado 2). Tienes 14 días naturales desde que contratas Club para echarte atrás, sin dar explicaciones.",
      "Lo más rápido es hacerlo en tu panel: abre «Plan y facturación», pulsa «Desistir del contrato aquí» y después «Confirmar desistimiento». Al momento te mandamos un correo con lo que has comunicado, la fecha y la hora.",
      "También puedes escribir a hola@zaltyko.com, o al domicilio que aparece arriba, antes de que terminen los 14 días. Puedes usar el modelo de aquí abajo, aunque no es obligatorio. Te confirmamos por correo que lo hemos recibido.",
      "Si el último día cae en sábado, domingo o festivo nacional, tienes hasta el final del siguiente día laborable.",
      "Al contratar pides que el servicio empiece ya, sin esperar a que pasen los 14 días. Si luego desistes, te devolvemos lo que pagaste menos la parte de los días que has tenido el servicio. Solo cuentan los días completos. El derecho solo se pierde cuando el servicio contratado se ha prestado por completo.",
      "Te devolvemos el dinero en 14 días como máximo desde que nos lo dices, por el mismo medio con el que pagaste y sin coste. Tu club pasa a Gratis en cuanto desistes y conserva sus datos.",
      "Modelo para desistir:",
      {
        list: [
          "A la atención de Zaltyko, hola@zaltyko.com:",
          "Os comunico que desisto de mi contrato del plan Club de Zaltyko, pagado por meses / por años.",
          "Contratado el día:",
          "Nombre del club y de quien lo comunica:",
          "Correo de la cuenta:",
          "Fecha (y firma, solo si lo envías en papel):",
        ],
      },
    ],
  },
  {
    title: "9. Uso correcto",
    paragraphs: [
      "No uses Zaltyko para nada ilegal, para mandar publicidad no pedida, para copiar datos de forma masiva ni para poner en riesgo la seguridad del servicio o de otros clubes.",
      "Zaltyko no está hecho para datos de salud. No escribas lesiones, enfermedades ni diagnósticos de nadie en las notas, los avisos ni en ningún otro sitio.",
      "Podemos revisar los registros técnicos para detectar abusos y proteger el servicio.",
      "Los eventos entre clubes los organiza el club que los publica, no Zaltyko. El precio lo pone él, se le paga a él y nosotros no cobramos nada por eso.",
    ],
  },
  {
    title: "10. Datos personales",
    paragraphs: [
      "De los datos de gimnastas, familias y equipo que tu club guarda en Zaltyko, el responsable es tu club. Nosotros los tratamos por encargo suyo, con las reglas del contrato de datos, que forma parte de estas condiciones y aceptas con ellas.",
      { link: { href: "/contrato-datos", label: "Leer el contrato de datos" } },
      "De los datos de tu cuenta, de tus compras y de la seguridad del servicio respondemos nosotros. Lo explica la política de privacidad.",
      { link: { href: "/politica-privacidad", label: "Leer la política de privacidad" } },
    ],
  },
  {
    title: "11. Garantía y responsabilidad",
    paragraphs: [
      "Trabajamos para que Zaltyko funcione bien y esté siempre disponible, pero puede haber cortes por mantenimiento o por fallos de un proveedor.",
      "Si tu club es consumidor, tiene la garantía legal: mientras dure el contrato, el servicio tiene que funcionar como lo describimos. Si algo falla, lo arreglamos sin coste. Si no podemos, puedes pedir una rebaja o terminar el contrato.",
      "Si contratas como empresa o profesional, no respondemos del dinero que dejes de ganar ni de otros daños indirectos. Nuestra responsabilidad llega, como máximo, a lo que pagaste en los 12 meses anteriores o a 300 €, lo que sea mayor.",
      "Estos límites no valen si hay mala fe o descuido grave por nuestra parte, para los daños a las personas, para la protección de datos ni para los derechos de los consumidores.",
    ],
  },
  {
    title: "12. De quién es cada cosa",
    paragraphs: [
      "El programa y la marca Zaltyko son nuestros. Contratar el servicio te da derecho a usarlo, no a copiarlo ni a revenderlo.",
      "Lo que tu club guarda en Zaltyko es de tu club.",
    ],
  },
  {
    title: "13. Cambios en las condiciones y en los precios",
    paragraphs: [
      "Podemos cambiar estas condiciones si cambia la ley, si cambia un proveedor, por seguridad o porque el servicio tiene funciones nuevas o distintas. Podemos subir el precio si suben los impuestos o lo que nos cuesta dar el servicio, o si le añadimos mejoras importantes.",
      "Te avisamos por correo al menos 30 días antes y te explicamos el motivo. Si no estás de acuerdo, puedes cancelar sin coste antes de que empiece el cambio. Lo que ya has pagado no cambia.",
    ],
  },
  {
    title: "14. Reclamaciones, ley y juzgados",
    paragraphs: [
      "Si algo va mal, escríbenos a hola@zaltyko.com. Te respondemos en 15 días como máximo.",
      "Si tu club es consumidor y no queda conforme, puede acudir a la oficina de consumo de su municipio o a la junta arbitral de consumo de su comunidad. No estamos adheridos al arbitraje de consumo.",
      "Se aplica la ley española. Un club consumidor puede reclamar en los juzgados de su domicilio. En los demás casos son competentes los juzgados del domicilio de Zaltyko.",
    ],
  },
  {
    title: "15. La cuenta propia de quien entrena",
    paragraphs: [
      "Esto vale cuando estas cuentas estén abiertas en Zaltyko. Quien entrena puede tener un espacio suyo, sin club, para guardar sus planes de clase, su experiencia y sus titulaciones y sacar su currículum. Es gratis. El contrato es entre esa persona y nosotros, no con ningún club.",
      {
        list: [
          "Es para personas adultas: al abrirla dices que lo eres.",
          "Lo que escribes es tuyo y se queda contigo aunque cambies de club. No pongas nombres ni datos de gimnastas, familias ni compañeras.",
          "En tu currículum respondes tú de lo que cuentas. Nosotros no comprobamos títulos, cursos ni trabajos. «Confirmado por» un club solo quiere decir que su dirección contestó que sí, con las fechas que tiene en Zaltyko.",
          "El certificado de delitos sexuales no se guarda aquí. Lo pide y lo custodia cada club.",
          "Usar un plan tuyo en la clase de un club deja allí una copia, que es del club.",
          "Puedes borrar tu espacio cuando quieras en «Tu cuenta», sin dar explicaciones. Lo que ya esté en un club no cambia.",
          "Podemos parar una cuenta que incumpla gravemente estas condiciones. Avisamos antes, salvo que la urgencia o la ley lo impidan.",
        ],
      },
      "También valen para ti los apartados 1, 9, 12 y 14, y tienes los derechos que la ley da a los consumidores. Si cambiamos algo importante, te avisamos por correo al menos 30 días antes.",
    ],
  },
];

export const metadata: Metadata = {
  title: "Términos y condiciones",
  description: "Condiciones de uso de la plataforma Zaltyko para academias de gimnasia.",
  alternates: {
    canonical: `${baseUrl}/terminos`,
  },
};

export default function TermsOfServicePage() {
  return (
    <PublicPageShell look="terms-title">
      <PublicPageHeader
        titleId="terms-title"
        size="title"
        back={{ href: "/", label: "Volver al inicio" }}
        title="Condiciones de uso de Zaltyko"
      >
        <p className="tabular text-sm font-medium text-white/85">
          Última actualización: {legalTextsDateLabel()}
        </p>
      </PublicPageHeader>

      <PublicReadingColumn parts={sections.map(({ title }) => title)}>
        <SellerIdentification />

        <PublicLegalSections sections={sections} />
      </PublicReadingColumn>
    </PublicPageShell>
  );
}
