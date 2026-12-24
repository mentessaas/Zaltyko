import { ownerUi } from "@/components/owner-dashboard/owner-ui";

/**
 * El portal de familias está activo desde el 15-11-2026 y la web pública lo
 * anuncia desde el 04-12-2026 como parte del plan Club. La
 * demo lo enseña tal y como lo ve una familia y lo dice así.
 */
export function DemoFamilyNote() {
  return (
    <p className={`${ownerUi.noticeInfo} mb-6`} role="note">
      El portal de familias va incluido en el plan Club. Esto es una vista con datos ficticios de cómo lo ve una familia. Avisar de que no va y contestar al club no están en esta demo.
    </p>
  );
}
