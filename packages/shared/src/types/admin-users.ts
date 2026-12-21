import { ADMIN_AUDIT_ACTIONS } from "../constants/index.js";
import type { AccountStatus, PublicUser, UserRole } from "./index.js";

export type AdminAuditAction = (typeof ADMIN_AUDIT_ACTIONS)[number];

export interface AdminAuditLogEntry {
  id: string;
  actorId: string;
  actorName: string | null;
  actorEmail: string | null;
  targetUserId: string;
  targetUserName: string | null;
  targetUserEmail: string | null;
  action: AdminAuditAction;
  details: Record<string, string | number | boolean | null>;
  createdAt: string;
}

export interface AdminUsersSummary {
  total: number;
  active: number;
  inactive: number;
  suspended: number;
  mustChangePasswordCount: number;
  byRole: Record<UserRole, number>;
}

export interface AdminUsersListData {
  users: PublicUser[];
  summary: AdminUsersSummary;
}

export interface AdminUserMutationData {
  user: PublicUser;
}

export interface AdminAuditLogsListData {
  logs: AdminAuditLogEntry[];
  total: number;
}

export interface AdminUserFilters {
  search?: string;
  role?: UserRole;
  status?: AccountStatus;
}
