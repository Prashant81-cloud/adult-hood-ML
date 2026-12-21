import { RolePortalPage } from "@/components/auth/role-portal-page";
import { PersonnelCommunityWorkspace } from "@/components/community/personnel-community-workspace";
import { PersonnelEmergencyWorkspace } from "@/components/emergency/personnel-emergency-workspace";
import { PersonnelGrievanceWorkspace } from "@/components/grievances/personnel-grievance-workspace";
import { PersonnelWellnessWorkspace } from "@/components/wellness/personnel-wellness-workspace";
import { HelperWelfareWorkspace } from "@/components/welfare/helper-welfare-workspace";
import { PersonnelHealthcareWorkspace } from "@/components/healthcare/personnel-healthcare-workspace";

export default function PersonnelPortalPage() {
  return (
    <RolePortalPage
      role="personnel"
      title="Support Personnel Portal"
      subtitle="Respond to live SOS assignments, wellness follow-ups, services, investigations, and grievances."
    >
      <div className="space-y-10">
        <PersonnelEmergencyWorkspace />
        <PersonnelWellnessWorkspace />
        <PersonnelCommunityWorkspace />
        <HelperWelfareWorkspace />
        <PersonnelHealthcareWorkspace />
        <PersonnelGrievanceWorkspace />
      </div>
    </RolePortalPage>
  );
}
