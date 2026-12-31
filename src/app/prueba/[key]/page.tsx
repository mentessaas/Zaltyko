import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { EntryShell } from "@/components/club/entry/EntryShellLazy";
import { BookingPage } from "@/components/club/trial/BookingPage";
import { readBooking } from "@/modules/trial-booking/application/bookings";
import { bookingTitle } from "@/modules/trial-booking/domain/booking";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Tu clase de prueba | Zaltyko",
  description: "Cómo está tu reserva y cómo cambiarla.",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** One booking, by its key. A wrong key and a booking whose data was erased give the same 404. Opening it changes nothing. */
export default async function TrialBookingPage({ params }: { params: Promise<{ key: string }> }) {
  const view = await readBooking((await params).key);
  if (!view) notFound();
  return (
    <EntryShell title={bookingTitle(view)} description={view.club} backHref="/" backLabel="Qué es Zaltyko" look={view.group?.look}>
      <BookingPage view={view} />
    </EntryShell>
  );
}
