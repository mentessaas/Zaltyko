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

/**
 * Data-processing agreement between a club (controller) and Zaltyko (processor), GDPR art. 28. It is part of the terms
 * and is accepted with them. Every provider and measure here is one that production uses: check before changing it.
 */
const sections: LegalSection[] = [
  {
    title: "1. Para qué es este contrato",
    paragraphs: [
      "Tu club guarda en Zaltyko datos de gimnastas, muchos de ellos menores, de sus familias y de su equipo. Tu club decide para qué se usan: es el responsable. Nosotros los guardamos y los tratamos por encargo suyo: somos el encargado. La ley (artículo 28 del Reglamento General de Protección de Datos, RGPD) pide que esto conste en un contrato, y es este.",
      "Las partes son tu club, representado por quien crea la cuenta, y la persona que presta el servicio Zaltyko, identificada arriba. Forma parte de las condiciones de uso y se acepta con ellas al crear el club. Si quieres una copia firmada, pídela en hola@zaltyko.com.",
      "Quedan fuera los datos de los que respondemos nosotros: tu cuenta, tus compras y la seguridad del servicio. Los explica la política de privacidad.",
    ],
  },
  {
    title: "2. Cuánto dura",
    paragraphs: [
      "Desde que lo aceptas hasta que se cierra la cuenta del club, en cualquier plan y también durante la prueba gratis. Cancelar Club y pasar a Gratis no lo termina.",
    ],
  },
  {
    title: "3. Qué hacemos con los datos",
    paragraphs: [
      "Los recibimos cuando tu club los escribe, los importa o los recoge con un formulario de Zaltyko. Los guardamos, los ordenamos, se los enseñamos a las personas que tu club autoriza, mandamos los avisos que tu club decide, hacemos copias de seguridad, los devolvemos y los borramos. Si tu club va a un evento de otro, quien lo organiza ve los datos que dice el apartado 13.",
      "Todo eso es solo para dar el servicio a tu club y ayudarle cuando lo pide. No vendemos los datos, no los usamos para publicidad y no hacemos perfiles de gimnastas por nuestra cuenta.",
      {
        table: {
          caption: "De quién son los datos y cuáles son",
          head: ["De quién", "Qué datos"],
          rows: [
            ["Gimnastas, muchos menores", "Nombre, apellidos, fecha de nacimiento, grupos, clases, asistencia, niveles, elementos, objetivos, observaciones del equipo y el dibujo de su avatar, si lo hay. Si va a un evento, también categoría, equipo, orden de salida y notas de los jueces"],
            ["Familias y personas que pagan", "Nombre, correo, teléfono, relación con la gimnasta, cuotas, pagos apuntados, avisos y respuestas, y si entran o no cada semana"],
            ["Equipo del club", "Nombre, correo, función, sedes, clases, lo que hace en Zaltyko y, si los pone, teléfono, foto y presentación. Si el club va a un evento, quién entrena y quién puntúa"],
            ["Quien pide una clase de prueba", "Los datos de contacto y de quien va a probar que escribe en el formulario del club, si ha hecho gimnasia antes, la disciplina, el día reservado y su lugar en la lista de espera"],
            ["Quien se apunta a un campus", "El nombre y el año de nacimiento de quien va, si entrena en el club, los datos de contacto de quien le apunta, si tiene plaza o espera, y si ha pagado. Los nombres se borran solos 30 días después de que acabe o se cancele"],
          ],
        },
      },
      "Zaltyko no está hecho para datos de salud ni para otros datos especialmente protegidos. Tu club se compromete a no guardarlos, tampoco en las notas.",
    ],
  },
  {
    title: "4. A qué se compromete tu club",
    paragraphs: [
      {
        list: [
          "Tener un motivo legal para usar cada dato y haber informado a las familias, a las gimnastas y al equipo, también de que usa Zaltyko.",
          "Pedir el permiso de la madre, el padre o quien tenga la tutela cuando haga falta consentimiento y la gimnasta tenga menos de 14 años.",
          "Guardar solo los datos necesarios y tenerlos al día.",
          "Dar a cada persona del equipo solo el acceso que necesita y quitárselo cuando deje el club.",
          "Responder a quien pida ver, corregir o borrar sus datos. Nosotros le ayudamos.",
        ],
      },
    ],
  },
  {
    title: "5. A qué nos comprometemos",
    paragraphs: [
      {
        list: [
          "Tratar los datos solo como diga tu club: este contrato, las condiciones de uso y lo que tu club hace en Zaltyko son sus instrucciones. Si una nos parece ilegal, se lo decimos enseguida.",
          "Guardar secreto, también cuando termine el contrato. Quien trabaje con nosotros y pueda ver datos tendrá la misma obligación.",
          "Entrar en los datos de un club solo para ayudarle, resolver un fallo o proteger el servicio.",
          "Aplicar las medidas de seguridad del apartado 11.",
          "Ayudar a tu club a responder a quien ejerza sus derechos. Si alguien nos escribe a nosotros, se lo pasamos a tu club en 5 días hábiles como máximo.",
          "Ayudar a tu club, con la información que tenemos, si tiene que hacer una evaluación de impacto o consultar a la Agencia Española de Protección de Datos.",
          "Llevar el registro de los tratamientos que hacemos por encargo de los clubes.",
        ],
      },
      "No hemos nombrado delegado de protección de datos. Para cualquier duda, escribe a hola@zaltyko.com.",
    ],
  },
  {
    title: "6. Si hay un problema de seguridad",
    paragraphs: [
      "Si los datos de tu club se pierden, se filtran o alguien entra en ellos sin permiso, avisamos a tu club por correo sin esperar y, como máximo, 48 horas después de saberlo.",
      "Le decimos qué ha pasado, a cuántas personas y qué datos afecta, qué puede ocurrir, qué hemos hecho y con quién hablar. Si no lo sabemos todo de golpe, se lo vamos contando. Con eso tu club puede avisar a la Agencia dentro de sus 72 horas.",
    ],
  },
  {
    title: "7. Otras empresas que nos ayudan",
    paragraphs: [
      "Tu club nos autoriza a usar las empresas de la lista del apartado 12. A todas les exigimos por contrato que protejan los datos, y respondemos ante tu club de lo que hagan.",
      "Si vamos a añadir o cambiar una, avisamos por correo a la dirección del club al menos 30 días antes. Si tu club tiene un motivo de protección de datos para no aceptarla y no encontramos otra solución, puede dejar el servicio, y le devolvemos la parte pagada que no haya usado.",
    ],
  },
  {
    title: "8. Datos fuera de Europa",
    paragraphs: [
      "La base de datos y los archivos están en Estocolmo, en la Unión Europea. Algunas de estas empresas son de fuera de Europa o pueden tratar datos fuera, por ejemplo para dar soporte. En esos casos la transferencia se apoya en el Marco de Privacidad de Datos entre la Unión Europea y Estados Unidos o en las cláusulas tipo aprobadas por la Comisión Europea. La lista del apartado 12 dice cuál se aplica a cada una.",
    ],
  },
  {
    title: "9. Al terminar",
    paragraphs: [
      "Antes de cerrar la cuenta, y durante los 30 días siguientes a pedirlo, tu club puede descargar sus datos en «Plan y facturación». Es un archivo que sirve para llevárselos a otro programa (formato JSON). Si tiene muchos datos y la descarga no sale, si quiere un Excel o si necesita los archivos subidos, nos lo pide y se lo mandamos.",
      "Pasados esos 30 días borramos los datos del club en otros 30 como máximo. Las copias de seguridad desaparecen solas 30 días después. Cuando está hecho, se lo confirmamos por correo a la dirección del club.",
      "Solo conservamos lo que una ley nos obligue a guardar, bloqueado y durante el tiempo que marque.",
    ],
  },
  {
    title: "10. Comprobaciones, cambios y ley",
    paragraphs: [
      "Damos a tu club la información que necesite para comprobar que cumplimos. Si no le basta, puede hacer una revisión, avisando con 30 días, una vez al año como mucho salvo que haya habido un problema de seguridad, y sin ver datos de otros clubes. No tenemos certificaciones propias de seguridad.",
      "Si cambiamos este contrato, avisamos por correo al menos 30 días antes. Un cambio que proteja menos los datos necesita que tu club lo acepte.",
      "Cada parte responde de los daños que cause por no cumplir la ley de protección de datos. Los límites de las condiciones de uso no se aplican a esto. Rige la ley española y el RGPD. Si este contrato y las condiciones de uso dicen cosas distintas sobre datos personales, manda este contrato.",
    ],
  },
  {
    title: "11. Medidas de seguridad",
    paragraphs: [
      {
        list: [
          "Cada club ve solo lo suyo y lo que otro club le manda para un evento (apartado 13). Lo comprueba el servidor en cada petición, y la base de datos no está abierta al público.",
          "Cada persona entra con su cuenta y ve según su función y sus sedes. Una entrenadora no ve las cuotas ni los pagos.",
          "La conexión va cifrada. Las contraseñas se guardan de forma que nadie puede leerlas, tampoco nosotros.",
          "Los archivos privados se abren con enlaces que caducan.",
          "Las acciones importantes quedan apuntadas en un registro que nadie puede cambiar mientras el club tenga cuenta.",
          "Se limita el número de intentos y de peticiones para frenar abusos.",
          "Hacemos una copia de seguridad diaria de la base de datos y la guardamos en dos sitios: el servidor de la web, en Helsinki, y un equipo nuestro en España con el disco cifrado. Solo la abre quien administra Zaltyko, y se borra a los 30 días. Hemos probado a recuperar una copia entera.",
        ],
      },
      "Lo que todavía no tenemos: entrar con un segundo paso (código en el móvil) y copia diaria de los archivos subidos.",
    ],
  },
  {
    title: "12. Lista de empresas",
    paragraphs: [
      {
        table: {
          caption: "Empresas que tratan datos de los clubes por encargo nuestro",
          head: ["Empresa", "Para qué", "Dónde", "Garantía si sale de Europa"],
          rows: [
            ["Supabase (Singapur)", "Base de datos, cuentas y archivos", "Estocolmo", "Cláusulas tipo"],
            ["Hetzner (Alemania)", "El servidor donde funciona la web y una copia de seguridad", "Helsinki, en la Unión Europea", "No sale de Europa"],
            ["Upstash (Estados Unidos)", "Limitar abusos. Recibe identificadores técnicos, no fichas", "Estados Unidos", "Marco de Privacidad de Datos y cláusulas tipo"],
            ["Brevo (Francia)", "Enviar los correos del club: invitaciones, avisos y recordatorios", "Unión Europea", "Para algunas empresas que usa: Marco de Privacidad de Datos o cláusulas tipo"],
            ["Hostinger (Chipre)", "Nuestro buzón hola@zaltyko.com, si tu club nos escribe con datos", "Francia y Alemania", "Cláusulas tipo"],
            ["Anthropic (Irlanda)", "El ayudante de inteligencia artificial, solo si la dirección del club lo enciende", "Estados Unidos", "Cláusulas tipo"],
          ],
        },
      },
      "El ayudante recibe lo que la persona del equipo escribe en esa pantalla, con los nombres y los datos que reconocemos cambiados por códigos. Lo cuenta con detalle la política de privacidad.",
      "Si alguien del club o una familia entra con su cuenta de Google, Google sabe que ha entrado en Zaltyko. Lo hace por su cuenta, con sus propias condiciones.",
      "Stripe no está en la lista porque no recibe datos de gimnastas ni de familias: solo gestiona lo que tu club paga a Zaltyko.",
    ],
  },
  {
    title: "13. Eventos entre clubes",
    paragraphs: [
      "Esto vale cuando los eventos entre clubes estén abiertos en Zaltyko. Un club organiza un amistoso, una competición u otro evento y pasa el enlace a otros. Nadie está obligado a organizar ni a ir, y no sale ningún dato que tu club no mande.",
      {
        list: [
          "Si tu club va, elige a quién apunta. Antes de mandar los nombres ve los datos exactos y quién los recibe. La primera vez confirma que las familias lo saben, y eso vale también para quien añada después. Si hace falta permiso, lo pide antes. También avisa a quien entrena y a quien puntúa.",
          "El club que organiza recibe de cada gimnasta el nombre, los apellidos, el año de nacimiento, la categoría, el equipo o conjunto y quién entrena. Si pide jueces, también el nombre y el nivel de quien lleva tu club para puntuar. No recibe la fecha completa de nacimiento, teléfonos, documentos, observaciones ni nada más de la ficha.",
          "Los demás clubes no ven esos datos en Zaltyko, ni qué clubes van. Cada uno ve lo de sus gimnastas y, cuando quien organiza lo enseña, su orden de salida, sus notas y su puesto.",
          "Si tu club organiza, responde de los datos que recibe y de las notas que apunta igual que de los suyos. Los usa solo para ese evento. No publica nombres ni notas sin permiso de la familia, o de la gimnasta si ya tiene 14 años. Cuando acaba, borra o rompe las copias que haya descargado o impreso.",
          "Si quien organiza está fuera de la Unión Europea, tu club comprueba antes que la ley le deja mandarle los datos. Si no sabe en qué país está, se lo pregunta.",
          "Si tu club da de baja a una gimnasta dentro del plazo para apuntarse, desaparece de la lista. Después, quien organiza ve su nombre tachado hasta que tu club pulsa «Borrar su nombre», que también sirve cuando el evento ha pasado.",
          "Los nombres y las notas los borramos 30 días después del último día. Si el evento se cancela, dejan de verse al momento y se borran con la limpieza diaria. De las gimnastas solo queda cuántas apuntó cada club y en qué categoría. Las copias de seguridad desaparecen solas 30 días más tarde. La descarga de los datos de tu club no lleva el orden de salida ni las notas.",
          "Solo puede organizar eventos un club que hemos comprobado antes.",
        ],
      },
    ],
  },
];

export const metadata: Metadata = {
  title: "Contrato de datos",
  description: "Cómo trata Zaltyko los datos de gimnastas, familias y equipo por encargo de cada club.",
  alternates: { canonical: `${baseUrl}/contrato-datos` },
};

export default function DataContractPage() {
  return (
    <PublicPageShell look="data-title">
      <PublicPageHeader
        titleId="data-title"
        size="title"
        back={{ href: "/terminos", label: "Volver a las condiciones" }}
        title="Contrato de datos entre tu club y Zaltyko"
      >
        <p className="tabular text-sm font-medium text-white/85">Última actualización: {legalTextsDateLabel()}</p>
      </PublicPageHeader>

      <PublicReadingColumn parts={sections.map(({ title }) => title)}>
        <SellerIdentification />

        <PublicLegalSections sections={sections} />
      </PublicReadingColumn>
    </PublicPageShell>
  );
}
