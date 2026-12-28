import type { Metadata } from "next";
import { RegisterForm } from "@/components/RegisterForm";
import { isInvitationPath } from "@/lib/auth/kept-invitation";
import { isNewUiEnabled } from "@/lib/club-ui/flag";
import { getPublicSiteUrl } from "@/lib/seo/site-url";
import { isCoachAccountAvailable } from "@/modules/coach-account/application/coach-account";
import { getOwnerSignupConsentPolicyVersion } from "@/modules/organizations/application/owner-signup-consent";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Crear cuenta",
  description: "Crea tu cuenta personal en Zaltyko y configura tu academia de gimnasia.",
  alternates: {
    canonical: `${getPublicSiteUrl()}/auth/register`,
  },
  openGraph: {
    title: "Crear cuenta",
    description: "Crea tu cuenta de dirección; la academia se configura después.",
    url: `${getPublicSiteUrl()}/auth/register`,
    type: "website",
  },
};

export default async function Register({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const { next } = await searchParams;
  // She comes from an invitation: she joins a club, she does not open one.
  if (isNewUiEnabled() && isInvitationPath(next)) return <RegisterForm key={next} invitedTo={next} />;
  const coachAccounts = isNewUiEnabled() && (await isCoachAccountAvailable());
  // A key each: going from one door to the other starts the form again.
  if (coachAccounts && (await searchParams).role === "coach") return <RegisterForm key="coach" coachEntry />;
  let ownerConsentPolicyVersion: string | null = null;
  try {
    ownerConsentPolicyVersion = await getOwnerSignupConsentPolicyVersion();
  } catch {
    // Registration remains available, but the client must omit a declaration
    // it cannot bind to the current server policy. Owner setup then fails
    // closed and asks for explicit acceptance if the policy store recovers.
  }

  return (
    <RegisterForm
      key="owner"
      ownerEntry
      coachAccounts={coachAccounts}
      ownerConsentPolicyVersion={ownerConsentPolicyVersion}
      directoryDiscoveryEnabled={false}
      directoryClaimsEnabled={false}
    />
  );
}
