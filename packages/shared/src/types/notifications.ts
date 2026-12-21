import {
  ADMIN_DATE_RANGES,
  NOTIFICATION_CATEGORIES,
} from "../constants/notifications.js";

export type NotificationCategory = (typeof NOTIFICATION_CATEGORIES)[number];
export type AdminDateRange = (typeof ADMIN_DATE_RANGES)[number];

export interface AppNotification {
  id: string;
  recipientId: string;
  category: NotificationCategory;
  title: string;
  message: string;
  linkPath: string;
  entityId: string;
  read: boolean;
  readAt: string | null;
  createdAt: string;
}

export interface NotificationListData {
  notifications: AppNotification[];
  unreadCount: number;
  total: number;
}

export interface AdminDashboardData {
  dateRange: AdminDateRange;
  startDate: string | null;
  endDate: string | null;
  metrics: {
    totalRegisteredSeniors: number;
    activePersonnel: number;
    pendingGrievances: number;
    resolvedGrievances: number;
    activeEmergencies: number;
    pendingServiceRequests: number;
    wellnessAlerts: number;
    volunteers: {
      total: number;
      approved: number;
      pending: number;
      available: number;
      completedServices: number;
    };
  };
}
