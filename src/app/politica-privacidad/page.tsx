import type { Metadata } from "next";
import {
  PublicLegalSections,
  PublicPageHeader,
  PublicPageShell,
  PublicReadingColumn,
} from "@/app/(site)/mat/PublicPage";
import { getPublicSiteUrl } from "@/lib/seo/site-url";
import { SellerIdentification } from "@/components/legal/SellerIdentification";

const baseUrl = getPublicSiteUrl();

const updatedAt = "25 de diciembre de 2026";

const sections = [
  {
    title: "1. Quiénes somos",
    content: [
      "Zaltyko es una plataforma software-as-a-service operada bajo la marca Zaltyko que ayuda a academias de gimnasia a gestionar atletas, coaches, clases y cobros internos en múltiples sedes.",
      "Esta política describe cómo tratamos los datos personales cuando utilizas nuestro sitio web, la aplicación web y las APIs asociadas.",
    ],
  },
  {
    title: "2. Datos que recopilamos",
    content: [
      "Datos de cuenta: nombre, apellidos, correo electrónico, contraseña (hash) y rol asignado dentro de la academia.",
      "Datos operativos: información de academias, atletas, coaches, asistencia, evaluaciones y eventos que tu organización introduce voluntariamente en la plataforma.",
      "Datos de suscripción y pago: identificadores de cliente en Stripe, historial de suscripción y metadatos de pago. No almacenamos números completos de tarjeta ni CVV.",
      "Avatar opcional: si entrenas o diriges una academia y haces un dibujo de ti en «Tu avatar», guardamos en tu cuenta lo que eliges: si es de mujer o de hombre, peinado, color de pelo, tono de piel, gafas, cara, y el color y el dibujo del chándal. No es una foto, no tiene que parecerse a ti y no lo usamos para deducir nada sobre ti. Te ve así quien gestiona el equipo de tus academias; las familias y otras academias, no. Es voluntario: lo guardamos con tu consentimiento hasta que lo borres, y puedes hacerlo cuando quieras en esa misma página. Si se elimina tu cuenta, se elimina con ella.",
      "Datos técnicos: registros de acceso, direcciones IP, tipo de dispositivo, idioma, cookies esenciales y tokens de sesión para garantizar la seguridad y la experiencia de uso.",
    ],
  },
  {
    title: "3. Finalidad del tratamiento",
    content: [
      "Prestar el servicio contratado, incluyendo autenticación, control de acceso por roles y mantenimiento de tus academias.",
      "Procesar pagos y upgrades de plan mediante Stripe u otros procesadores compatibles.",
      "Generar analíticas agregadas para ayudarte a monitorear desempeño y uso de la plataforma.",
      "Comunicarnos contigo sobre novedades del producto, soporte y cambios relevantes en los servicios.",
    ],
  },
  {
    title: "4. Bases legales",
    content: [
      "Ejecución de contrato cuando actúas como cliente o usuario autorizado de una academia.",
      "Interés legítimo para mejorar el servicio, prevenir fraudes y garantizar la seguridad de la plataforma.",
      "Consentimiento explícito cuando lo requerimos para comunicaciones comerciales o integraciones opcionales.",
    ],
  },
  {
    title: "5. Conservación y ubicación",
    content: [
      "Los datos se almacenan en la infraestructura de Supabase (UE) y se conservan mientras mantengas una cuenta activa o exista una obligación legal.",
      "Podemos anonimizar o agregar información para fines estadísticos una vez finalizada la relación contractual.",
    ],
  },
  {
    title: "6. Compartición de datos",
    content: [
      "Proveedores esenciales: Supabase, Stripe, Brevo y herramientas de observabilidad necesarias para operar el servicio.",
      "Anthropic, solo si la propiedad de tu academia enciende el ayudante de inteligencia artificial. Lo explicamos en el apartado 7.",
      "Cumplimiento legal: podemos divulgar información si una autoridad competente lo solicita conforme a la legislación aplicable.",
      "No vendemos datos personales ni los compartimos con fines publicitarios de terceros.",
    ],
  },
  {
    title: "7. Ayudante de inteligencia artificial",
    content: [
      "El ayudante es opcional y está apagado hasta que la propiedad de la academia lo enciende. Ayuda al equipo a escribir avisos para las familias. No toma decisiones sobre nadie, no guarda ni envía nada por su cuenta y una persona revisa siempre el texto.",
      "Para escribir un aviso enviamos a Anthropic lo que la persona del equipo escribe en esa pantalla. Antes sustituimos por marcas lo que reconocemos: los nombres guardados en la academia, el nombre del club, los teléfonos, correos, direcciones, documentos y fechas completas, y no enviamos los textos en los que detectamos datos de salud. Estos filtros pueden no reconocerlo todo. No enviamos fichas, asistencia, cuotas ni ningún otro dato guardado.",
      "Anthropic trata esos textos en Estados Unidos, por cuenta nuestra y con las cláusulas contractuales tipo aprobadas por la Comisión Europea. Puedes pedirnos una copia. No los usa para entrenar sus modelos y los borra en un máximo de 30 días. Si sus sistemas marcan un texto como contrario a sus normas de uso, puede conservarlo hasta 2 años, y su puntuación, hasta 7.",
      "Al final de cada aviso escrito así añadimos una línea que lo dice; la academia puede quitarla al revisarlo. La academia puede apagar el ayudante cuando quiera, y cualquier persona puede escribirnos para preguntar por sus datos u oponerse.",
    ],
  },
  {
    title: "8. Derechos de los usuarios",
    content: [
      "Acceder, rectificar o borrar tus datos personales.",
      "Limitar u oponerte a determinados tratamientos.",
      "Solicitar la portabilidad de la información en un formato estructurado.",
      "Ejercer estos derechos escribiendo a hola@zaltyko.com, indicando el rol y la academia a la que perteneces.",
    ],
  },
  {
    title: "9. Seguridad",
    content: [
      "Aplicamos políticas RLS en Supabase, cifrado TLS, almacenamiento seguro de contraseñas y auditoría de accesos.",
      "Recomendamos habilitar autenticación multifactor cuando esté disponible y limitar los accesos compartidos.",
    ],
  },
  {
    title: "10. Menores de edad",
    content: [
      "Zaltyko está pensada para administradores y personal autorizado de academias. No recopilamos datos directamente de menores sin consentimiento de su representante legal.",
    ],
  },
  {
    title: "11. Cambios en la política",
    content: [
      "Podremos actualizar esta política para reflejar mejoras o requisitos legales. Notificaremos a los administradores por correo electrónico y publicaremos la fecha de la última revisión.",
    ],
  },
  {
    title: "12. Contacto",
    content: [
      "Para consultas sobre privacidad o ejercer tus derechos, escríbenos a hola@zaltyko.com o contáctanos desde la sección de soporte en el dashboard.",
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
          Última actualización: {updatedAt}
        </p>
      </PublicPageHeader>

      <PublicReadingColumn parts={sections.map(({ title }) => title)}>
        <SellerIdentification />

        <PublicLegalSections sections={sections.map((section) => ({ title: section.title, paragraphs: section.content }))} />
      </PublicReadingColumn>
    </PublicPageShell>
  );
}
