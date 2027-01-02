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
    title: "1. Quién responde de tus datos",
    paragraphs: [
      "Zaltyko es el nombre comercial con el que presta este servicio, como autónomo, la persona que aparece arriba en «Identificación de Zaltyko» («nosotros»). Para cualquier duda sobre tus datos escribe a hola@zaltyko.com o al domicilio que aparece ahí. No hemos nombrado delegado de protección de datos.",
    ],
  },
  {
    title: "2. Datos de tu club y datos nuestros",
    paragraphs: [
      "Si eres gimnasta, familia o entrenadora de un club que usa Zaltyko, el responsable de tus datos es tu club. Él decide qué guarda y para qué. Nosotros los tratamos por encargo suyo, solo para darle el servicio. Pregúntale a tu club por su política de privacidad y dirígete a él para ejercer tus derechos.",
      { link: { href: "/contrato-datos", label: "Ver el contrato de datos entre los clubes y Zaltyko" } },
      "Si tu club va a un evento de otro club, el que organiza recibe de cada gimnasta que va el nombre, los apellidos, el año de nacimiento, la categoría y el equipo, quién entrena y, si pide jueces, el nombre y el nivel de quien puntúa. Ese club también responde de esos datos y solo puede usarlos para el evento. En Zaltyko, los nombres y las notas se borran 30 días después; las copias que haya hecho ese club las tiene que borrar él.",
      "Si pides una clase de prueba en la página de un club, ese club recibe el nombre y el año de nacimiento de quien va a probar, si ha hecho gimnasia antes, la disciplina, el día que eliges, y tu nombre, tu correo y, si lo pones, tu teléfono. Los usa para contestarte y organizar la prueba o la lista de espera. Te escribimos en su nombre para confirmar, recordarte el día o avisarte de una plaza. Desde el enlace de ese correo puedes cambiar el día o renunciar. Para borrar tus datos, pídeselo al club.",
      "Si apuntas a alguien a un campus de un club, ese club recibe el nombre y el año de nacimiento de quien va, si entrena allí, y tu nombre, tu correo y, si lo pones, tu teléfono. Los usa para organizar el campus, y el club apunta ahí si has pagado. Te escribimos en su nombre para confirmar tu correo y para decirte si hay sitio, si se hace, si cambia algo o si se cancela. Desde el enlace de ese correo puedes dejar la plaza. Lo que no confirmas se borra a los 3 días. Si dejas la plaza, tus datos se borran a los 7 días; si habías pagado, 7 días después de que el club apunte que te lo ha devuelto. Los demás se borran 30 días después de que el campus acabe o se cancele. Si los quieres borrar antes, pídeselo al club.",
      "Nosotros respondemos de los datos que usamos para lo nuestro: los de quien crea y lleva la cuenta de un club, los de quien nos escribe o visita la web, y los que hacen falta para que el servicio sea seguro. Lo que sigue habla de esos datos.",
    ],
  },
  {
    title: "3. Qué datos tratamos",
    paragraphs: [
      {
        list: [
          "Cuenta: nombre, correo, contraseña (guardada de forma que nadie puede leerla), club y función. Si los pones, también tu teléfono, una presentación y tu foto; la foto la puede ver cualquiera que tenga su enlace. Si entras con Google, recibimos de Google tu nombre, tu correo y tu foto. Si guardas un evento entre clubes, también cuál es; solo lo ves tú.",
          "Aceptación: qué versión de las condiciones aceptaste y cuándo, y la casilla que marcaste al contratar.",
          "Compras: razón social o nombre, NIF, dirección, correo, plan e importes. Los datos de la tarjeta los recoge Stripe; nosotros no los vemos ni los guardamos.",
          "Lo que nos escribes: tu mensaje, tu nombre, tu correo y, si lo das, tu teléfono.",
          "Datos técnicos: dirección IP, tipo de dispositivo, fecha y hora, y registros de seguridad.",
          "Uso: qué funciones usa cada club. Del equipo contamos por club, función y día. De las familias, cuántas entran cada semana, con un código que cambia cada semana.",
        ],
      },
      "Avatar opcional: si entrenas o diriges una academia y haces un dibujo de ti en «Tu avatar», guardamos en tu cuenta lo que eliges: si es de mujer o de hombre, peinado, color de pelo, tono de piel, gafas, cara, y el color y el dibujo del chándal. No es una foto, no tiene que parecerse a ti y no lo usamos para deducir nada sobre ti. Te ve así quien gestiona el equipo de tus academias; las familias y otras academias, no. Es voluntario: lo guardamos con tu consentimiento hasta que lo borres, y puedes hacerlo cuando quieras en esa misma página. Si se elimina tu cuenta, se elimina con ella.",
      "Cuenta propia de quien entrena, cuando estén abiertas: tu nombre, qué entrenas, tu país y, si la pones, tu zona; tus planes de clase; y los trabajos, titulaciones, cursos y competiciones que cuentes. Solo lo ves tú. Si le pides a un club que confirme que trabajaste allí, su dirección ve tu nombre y las fechas que ya tiene, y en el registro de ese club queda que lo pediste y qué contestó. No escribas ahí datos de gimnastas.",
    ],
  },
  {
    title: "4. Para qué los usamos y por qué podemos",
    paragraphs: [
      {
        table: {
          caption: "Para qué usamos los datos, por qué podemos y cuánto tiempo",
          head: ["Para qué", "Por qué podemos", "Cuánto tiempo"],
          rows: [
            ["Crear tu cuenta y darte el servicio", "El contrato contigo", "Mientras tengas cuenta"],
            ["Darte tu espacio propio si entrenas", "El contrato contigo", "Hasta que lo borres"],
            ["Cobrar Club y hacer las facturas", "El contrato y la ley de impuestos", "6 años desde la última factura"],
            ["Guardar la prueba de lo que aceptaste y contrataste", "Nuestro interés en poder demostrarlo", "5 años desde que termina el contrato"],
            ["Avisarte de cambios, incidencias y pagos", "El contrato contigo", "Mientras tengas cuenta"],
            ["Ayudarte a empezar cuando abres un club: un correo al crearlo y otros dos, a los 2 y a los 7 días", "Nuestro interés en que puedas usarlo; puedes darte de baja en cada correo", "Hasta que te des de baja o pasen esos 7 días"],
            ["Responder a quien nos escribe", "Nuestro interés en contestar, o el contrato si ya eres cliente", "6 meses desde el último contacto, si no te haces cliente"],
            ["Atender un aviso sobre un contenido", "La ley y nuestro interés en contestar", "2 años desde que se cierra"],
            ["Proteger el servicio de abusos y saber qué se hizo", "Nuestro interés en que sea seguro", "Mientras el club tenga cuenta"],
            ["Contarte novedades de Zaltyko si ya eres cliente", "La ley lo permite con clientes; puedes darte de baja en cada correo", "Hasta que te des de baja"],
            ["Saber qué funciones se usan y mejorarlas", "Nuestro interés en mejorar el servicio", "Mientras el club tenga cuenta"],
          ],
        },
      },
      "Si no eres cliente, solo te mandamos publicidad si nos lo has permitido. No tomamos decisiones sobre ti de forma automática.",
    ],
  },
  {
    title: "5. Cuándo los borramos",
    paragraphs: [
      "Puedes borrar tu cuenta tú mismo en zaltyko.com/borrar-cuenta. Si nos lo pides por correo, borramos tus datos en 30 días como máximo. Los del club siguen los plazos del contrato de datos. Lo que la ley obliga a guardar, como las facturas, queda bloqueado hasta que pase su plazo. Las copias de seguridad desaparecen solas a los 30 días.",
    ],
  },
  {
    title: "6. Con quién los compartimos",
    paragraphs: [
      "No vendemos datos ni los damos para publicidad de otros. Los tratan estas empresas para que podamos darte el servicio:",
      {
        table: {
          caption: "Empresas que tratan datos por nosotros",
          head: ["Empresa", "Para qué", "Dónde"],
          rows: [
            ["Supabase", "Base de datos, cuentas y archivos", "Estocolmo"],
            ["Hetzner", "El servidor donde funciona la web y una copia de seguridad", "Helsinki"],
            ["Upstash", "Limitar abusos", "Estados Unidos"],
            ["Brevo", "Enviar correos", "Unión Europea"],
            ["Hostinger", "Nuestro correo hola@zaltyko.com", "Francia y Alemania"],
            ["Google", "Entrar con tu cuenta de Google, si lo eliges, y guardar nuestras facturas", "Unión Europea y Estados Unidos"],
            ["Have I Been Pwned", "Al crear la cuenta, saber si tu contraseña ya se ha filtrado. Recibe tu IP y un trozo de código que no permite saberla", "Fuera de Europa"],
            ["Stripe", "Cobrar Club", "Unión Europea y Estados Unidos"],
            ["FacturaDirecta", "Hacer las facturas de Club", "Bélgica e Irlanda"],
            ["Contabo", "El servidor que prepara esas facturas", "Unión Europea"],
            ["Telegram", "Avisarnos a nosotros de cada factura por revisar", "Países Bajos"],
          ],
        },
      },
      "Anthropic, solo si la dirección de tu club enciende el ayudante de inteligencia artificial. Lo explicamos en el apartado 7.",
      "También los ve nuestra gestoría, para los impuestos, y los damos a Hacienda, a los juzgados o a otra autoridad cuando la ley lo exige.",
      "Los correos que enviamos con Brevo llevan una imagen invisible y enlaces que pasan por Brevo. Sirven para contar cuántos se abren y cuántas veces se pulsan, en total. No guardamos quién lo hace.",
      "Algunas de estas empresas son de Estados Unidos o pueden tratar datos allí. En esos casos la transferencia se apoya en el Marco de Privacidad de Datos entre la Unión Europea y Estados Unidos o en las cláusulas tipo de la Comisión Europea. Si quieres más detalle, pídelo en hola@zaltyko.com.",
    ],
  },
  {
    title: "7. Ayudante de inteligencia artificial",
    paragraphs: [
      "El ayudante es opcional y está apagado hasta que la dirección del club lo enciende. Ayuda al equipo a escribir avisos para las familias. No toma decisiones sobre nadie, no guarda ni envía nada por su cuenta y una persona revisa siempre el texto.",
      "Para escribir un aviso enviamos a Anthropic lo que la persona del equipo escribe en esa pantalla. Antes cambiamos por códigos lo que reconocemos: los nombres guardados en la academia, el nombre del club, los teléfonos, correos, direcciones, documentos y fechas completas, y no enviamos los textos en los que detectamos datos de salud. Estos filtros pueden no reconocerlo todo. No enviamos fichas, asistencia, cuotas ni ningún otro dato guardado.",
      "Anthropic trata esos textos en Estados Unidos, por cuenta nuestra y con las cláusulas contractuales tipo aprobadas por la Comisión Europea. Puedes pedirnos una copia. No los usa para entrenar sus modelos y los borra en un máximo de 30 días. Si sus sistemas marcan un texto como contrario a sus normas de uso, puede conservarlo hasta 2 años, y su puntuación, hasta 7.",
      "Al final de cada aviso escrito así añadimos una línea que lo dice; la academia puede quitarla al revisarlo. La academia puede apagar el ayudante cuando quiera, y cualquier persona puede escribirnos para preguntar por sus datos u oponerse.",
    ],
  },
  {
    title: "8. Tus derechos",
    paragraphs: [
      "Puedes pedirnos ver tus datos, corregirlos, borrarlos, llevártelos, limitar su uso u oponerte a él. Si diste permiso para algo, puedes retirarlo cuando quieras.",
      "Escribe a hola@zaltyko.com y di qué quieres. Respondemos en un mes. Si es complicado, podemos tardar dos meses más, y te avisamos. Solo te pediremos algo para comprobar que eres tú si no podemos saberlo.",
      "Si tus datos los guarda un club, pídeselo al club. Si nos escribes a nosotros, se lo pasamos y le ayudamos a responderte.",
      "Si crees que no lo hemos hecho bien, puedes reclamar ante la Agencia Española de Protección de Datos, en www.aepd.es.",
    ],
  },
  {
    title: "9. Seguridad",
    paragraphs: [
      "Cada club ve solo lo suyo y lo que otro club le manda para un evento, y cada persona, lo que le toca por su función. La conexión va cifrada y nadie puede leer las contraseñas. Hacemos una copia de seguridad diaria. El contrato de datos lo cuenta con más detalle, también lo que todavía no tenemos.",
      "No compartas tu cuenta, y quita el acceso a quien deje el club.",
    ],
  },
  {
    title: "10. Menores",
    paragraphs: [
      "En Zaltyko hay datos de gimnastas menores. Los guarda su club, que tiene que contar con el permiso de su familia cuando haga falta. No hacemos perfiles de menores ni les mandamos publicidad.",
      "Si tu club quiere llevar a tu gimnasta a un evento de otro club, te lo tiene que decir antes. Si no quieres que vaya, o quieres que se borre su nombre, díselo a tu club.",
      "Las cuentas de Zaltyko son para personas adultas.",
    ],
  },
  {
    title: "11. Cookies",
    paragraphs: [
      "Solo usamos las cookies necesarias para que puedas entrar y seguir dentro de tu cuenta. En tu navegador guardamos también alguna preferencia, como los avisos que has cerrado. Si pasas lista, se guardan ahí las listas del día, con los nombres, 36 horas como mucho, y lo que marques sin conexión hasta que se envía, 7 días como mucho.",
      "No usamos cookies de publicidad ni de análisis. Por eso no te pedimos permiso al entrar. Si algún día las usamos, te preguntaremos antes.",
    ],
  },
  {
    title: "12. Cambios",
    paragraphs: [
      "Si cambiamos algo importante de esta política, avisamos por correo a quien lleva la cuenta de cada club. Arriba tienes siempre la fecha de la última versión.",
    ],
  },
];

export const metadata: Metadata = {
  title: "Política de privacidad",
  description:
    "Conoce cómo Zaltyko protege los datos de tus academias, atletas y coaches.",
  alternates: {
    canonical: `${baseUrl}/politica-privacidad`,
  },
};

export default function PrivacyPolicy() {
  return (
    <PublicPageShell look="privacy-title">
      <PublicPageHeader
        titleId="privacy-title"
        size="title"
        back={{ href: "/", label: "Volver al inicio" }}
        title="Protegemos los datos que confías a Zaltyko"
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
