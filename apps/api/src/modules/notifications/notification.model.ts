import mongoose, { type HydratedDocument, type Model, Schema, type Types } from "mongoose";
import {
  NOTIFICATION_CATEGORIES,
  type NotificationCategory,
} from "@adulthood/shared";

export interface INotification {
  recipient: Types.ObjectId;
  category: NotificationCategory;
  title: string;
  message: string;
  linkPath: string;
  entityId: string;
  read: boolean;
  readAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export type NotificationDocument = HydratedDocument<INotification>;

const notificationSchema = new Schema<INotification>(
  {
    recipient: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    category: {
      type: String,
      enum: NOTIFICATION_CATEGORIES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    linkPath: {
      type: String,
      required: true,
      trim: true,
      default: "/",
    },
    entityId: {
      type: String,
      required: true,
      trim: true,
      default: "",
    },
    read: {
      type: Boolean,
      required: true,
      default: false,
      index: true,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

notificationSchema.index({ recipient: 1, read: 1, createdAt: -1 });

export const NotificationModel: Model<INotification> =
  (mongoose.models.Notification as Model<INotification> | undefined) ??
  mongoose.model<INotification>("Notification", notificationSchema);
