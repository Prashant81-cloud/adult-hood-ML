import { z } from "zod";
import { ADMIN_DATE_RANGES } from "../constants/notifications.js";

const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

export const adminDashboardQuerySchema = z.object({
  dateRange: z.enum(ADMIN_DATE_RANGES).default("all"),
  startDate: z
    .string()
    .regex(DATE_REGEX, "startDate must be YYYY-MM-DD")
    .optional(),
  endDate: z
    .string()
    .regex(DATE_REGEX, "endDate must be YYYY-MM-DD")
    .optional(),
});

export type AdminDashboardQuery = z.infer<typeof adminDashboardQuerySchema>;
