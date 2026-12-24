import { CoachAccountForm } from "@/components/club/coach/CoachAccountForm";
import { CoachShell } from "@/components/club/coach/CoachShell";
import { LeaveSpace } from "@/components/club/coach/LeaveSpace";

import { requireOpenCoach } from "../_lib/coach-user";

export const dynamic = "force-dynamic";

export default async function CoachAccountPage() {
  const { user, account, club } = await requireOpenCoach("/entrenadora/cuenta");
  return (
    <CoachShell active="account" email={user.email} club={club}>
      <h1 className="mb-5 text-[31px] font-bold lg:text-[40px]">Tu ficha</h1>
      <div className="max-w-[560px]">
        <CoachAccountForm key={account.revision} account={account} />
        <LeaveSpace />
      </div>
    </CoachShell>
  );
}
