import { RolePortalPage } from "@/components/auth/role-portal-page";
import { AdminDashboardOverview } from "@/components/admin/admin-dashboard-overview";
import { AdminUserManagement } from "@/components/admin/admin-user-management";
import { AdminIdentityWorkspace } from "@/components/identity/admin-identity-workspace";
import { AdminWelfareWorkspace } from "@/components/welfare/admin-welfare-workspace";
import { AdminHealthcareWorkspace } from "@/components/healthcare/admin-healthcare-workspace";
import { AdminIntegrationsWorkspace } from "@/components/integrations/admin-integrations-workspace";
import { AdminPrivacyWorkspace } from "@/components/privacy/admin-privacy-workspace";
import { AdminCommunityWorkspace } from "@/components/community/admin-community-workspace";
import { AdminEmergencyWorkspace } from "@/components/emergency/admin-emergency-workspace";
import { AdminGrievanceWorkspace } from "@/components/grievances/admin-grievance-workspace";
import { AdminWellnessWorkspace } from "@/components/wellness/admin-wellness-workspace";

export default function AdminPortalPage() {
  return (
    <RolePortalPage
      role="admin"
      title="Administrator Portal"
      subtitle="Platform analytics, live SOS alerts, wellness monitoring, volunteers, services, grievances, and safety investigations."
    >
      <div className="space-y-10">
        <AdminDashboardOverview />
        <AdminUserManagement />
        <AdminIdentityWorkspace />
        <AdminWelfareWorkspace />
        <AdminHealthcareWorkspace />
        <AdminIntegrationsWorkspace />
        <AdminPrivacyWorkspace />
        <AdminEmergencyWorkspace />
        <AdminWellnessWorkspace />
        <AdminCommunityWorkspace />
        <AdminGrievanceWorkspace />
      </div>
    </RolePortalPage>
  );
}
