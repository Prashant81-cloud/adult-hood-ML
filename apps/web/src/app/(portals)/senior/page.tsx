import { RolePortalPage } from "@/components/auth/role-portal-page";
import { SeniorIdentityWorkspace } from "@/components/identity/senior-identity-workspace";
import { SeniorWelfareWorkspace } from "@/components/welfare/senior-welfare-workspace";
import { SeniorHealthcareWorkspace } from "@/components/healthcare/senior-healthcare-workspace";
import { SeniorPrivacyWorkspace } from "@/components/privacy/senior-privacy-workspace";
import { SeniorSafetyReportsWorkspace } from "@/components/community/senior-safety-reports-workspace";
import { SeniorServicesWorkspace } from "@/components/community/senior-services-workspace";
import { SeniorEmergencyWorkspace } from "@/components/emergency/senior-emergency-workspace";
import { SeniorGrievanceWorkspace } from "@/components/grievances/senior-grievance-workspace";
import { SeniorWellnessWorkspace } from "@/components/wellness/senior-wellness-workspace";

export default function SeniorPortalPage() {
  return (
    <RolePortalPage
      role="senior"
      title="Senior Citizen Portal"
      subtitle="Daily wellness, emergency SOS, AI voice support, assistance services, confidential safety reporting, and grievances."
    >
      <div className="space-y-10">
        <SeniorIdentityWorkspace />
        <SeniorWelfareWorkspace />
        <SeniorHealthcareWorkspace />
        <SeniorWellnessWorkspace />
        <SeniorEmergencyWorkspace />
        <SeniorServicesWorkspace />
        <SeniorGrievanceWorkspace />
        <SeniorSafetyReportsWorkspace />
        <SeniorPrivacyWorkspace />
      </div>
    </RolePortalPage>
  );
}
