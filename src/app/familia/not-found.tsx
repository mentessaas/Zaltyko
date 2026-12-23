import RootNotFound from "@/app/not-found";
import { ClubTrouble } from "@/components/club/ClubTrouble";
import { FamilyShell } from "@/components/club/family/FamilyShell";
import { isNewUiEnabled } from "@/lib/club-ui/flag";

/** The same for a gymnast of another family and for one that does not exist. */
export default function FamilyNotFound() {
  if (!isNewUiEnabled()) return <RootNotFound />;
  return (
    <FamilyShell active={null}>
      <ClubTrouble title="No encontramos esta página" home={{ href: "/familia", label: "Volver a Hoy" }}>
        Puede que el enlace sea antiguo o que esa gimnasta ya no esté en tu cuenta.
      </ClubTrouble>
    </FamilyShell>
  );
}
