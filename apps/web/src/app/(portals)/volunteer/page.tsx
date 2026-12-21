import { RolePortalPage } from "@/components/auth/role-portal-page";
import { VolunteerWorkspace } from "@/components/community/volunteer-workspace";
import { HelperWelfareWorkspace } from "@/components/welfare/helper-welfare-workspace";

export default function VolunteerPortalPage() {
  return (
    <RolePortalPage
      role="volunteer"
      title="Volunteer Portal"
      subtitle="Manage your volunteer profile, availability, and approved senior assistance assignments."
    >
      <div className="space-y-10">
        <VolunteerWorkspace />
        <HelperWelfareWorkspace />
      </div>
    </RolePortalPage>
  );
}
