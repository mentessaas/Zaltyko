import { EntryShell } from "@/components/club/entry/EntryShell";
import { ConsentLink } from "@/components/directory/ConsentLink";
export const metadata = {
  title: "Cancelar avisos | Zaltyko",
  robots: { index: false, follow: false },
};
export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ id?: string; token?: string }>;
}) {
  const params = await searchParams;
  return (
    <EntryShell title="Cancelar avisos" backHref="/" backLabel="Ir al inicio">
      <ConsentLink
        id={params.id ?? ""}
        token={params.token ?? ""}
        withdraw={true}
      />
    </EntryShell>
  );
}
