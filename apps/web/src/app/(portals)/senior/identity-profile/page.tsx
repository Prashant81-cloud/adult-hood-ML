import { RolePortalPage } from "@/components/auth/role-portal-page";
import { SeniorIdentityHub } from "@/components/identity/senior-identity-hub";

export default function SeniorIdentityProfilePage() {
  return (
    <RolePortalPage
      role="senior"
      title="Digital ID & Profile Details"
      subtitle="View, print, or download your adultHOOD digital senior citizen ID card and update your personal details, address, and emergency contact."
    >
      <SeniorIdentityHub />
    </RolePortalPage>
  );
}
