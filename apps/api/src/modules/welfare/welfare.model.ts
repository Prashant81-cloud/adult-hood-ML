import { Schema, model, type HydratedDocument, type Types } from "mongoose";
import {
  IDENTITY_ALLOWED_DOCUMENT_MIME_TYPES,
  USER_ROLES,
  WELFARE_APPLICATION_STATUSES,
  WELFARE_DOCUMENT_TYPES,
  WELFARE_SCHEME_CATEGORIES,
  type UserRole,
  type WelfareApplicationStatus,
  type WelfareDocumentType,
  type WelfareGeographicAvailability,
  type WelfareSchemeCategory,
} from "@adulthood/shared";

export interface IWelfareScheme {
  schemeCode: string;
  name: string;
  category: WelfareSchemeCategory;
  description: string;
  governmentDepartment: string;
  eligibilityCriteria: string[];
  minimumAge: number | null;
  benefits: string[];
  requiredDocuments: string[];
  applicationProcedure: string[];
  officialUrl: string;
  sourcePortalName: string;
  geographicAvailability: WelfareGeographicAvailability;
  lastVerifiedDate: string;
  isActive: boolean;
  createdBy: Types.ObjectId | null;
  createdAt: Date;
  updatedAt: Date;
}

export type WelfareSchemeDocument = HydratedDocument<IWelfareScheme>;

const welfareSchemeSchema = new Schema<IWelfareScheme>(
  {
    schemeCode: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    category: {
      type: String,
      enum: WELFARE_SCHEME_CATEGORIES,
      required: true,
      index: true,
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    governmentDepartment: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200,
    },
    eligibilityCriteria: {
      type: [String],
      required: true,
      default: [],
    },
    minimumAge: {
      type: Number,
      default: null,
    },
    benefits: {
      type: [String],
      required: true,
      default: [],
    },
    requiredDocuments: {
      type: [String],
      required: true,
      default: [],
    },
    applicationProcedure: {
      type: [String],
      required: true,
      default: [],
    },
    officialUrl: {
      type: String,
      required: true,
      trim: true,
    },
    sourcePortalName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 140,
    },
    geographicAvailability: {
      level: {
        type: String,
        enum: ["central", "state"],
        required: true,
      },
      state: {
        type: String,
        required: true,
        trim: true,
        maxlength: 80,
      },
      districts: {
        type: [String],
        default: [],
      },
    },
    lastVerifiedDate: {
      type: String,
      required: true,
    },
    isActive: {
      type: Boolean,
      required: true,
      default: true,
      index: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

welfareSchemeSchema.index({ "geographicAvailability.state": 1, isActive: 1 });

export const WelfareSchemeModel = model<IWelfareScheme>(
  "WelfareScheme",
  welfareSchemeSchema
);

export interface IWelfareInternalNoteItem {
  _id: Types.ObjectId;
  author: Types.ObjectId;
  note: string;
  createdAt: Date;
}

export interface IWelfareHistoryItem {
  status: WelfareApplicationStatus;
  note: string;
  changedBy: Types.ObjectId;
  changedByRole: UserRole;
  changedAt: Date;
}

export interface IWelfareAssistanceRequest {
  requestCode: string;
  scheme: Types.ObjectId;
  senior: Types.ObjectId;
  seniorIdentityNumber: string | null;
  status: WelfareApplicationStatus;
  assignedHelper: Types.ObjectId | null;
  assignedBy: Types.ObjectId | null;
  assignedAt: Date | null;
  consentSnapshot: {
    profileSharedWithConsent: boolean;
    state: string | null;
    district: string | null;
    ageYears: number | null;
  };
  applicantNotes: string;
  internalNotes: IWelfareInternalNoteItem[];
  history: IWelfareHistoryItem[];
  createdAt: Date;
  updatedAt: Date;
}

export type WelfareAssistanceRequestDocument =
  HydratedDocument<IWelfareAssistanceRequest>;

const welfareInternalNoteSchema = new Schema<IWelfareInternalNoteItem>(
  {
    author: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    note: {
      type: String,
      required: true,
      trim: true,
      maxlength: 800,
    },
    createdAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: true }
);

const welfareHistorySchema = new Schema<IWelfareHistoryItem>(
  {
    status: {
      type: String,
      enum: WELFARE_APPLICATION_STATUSES,
      required: true,
    },
    note: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },
    changedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    changedByRole: {
      type: String,
      enum: USER_ROLES,
      required: true,
    },
    changedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false }
);

const welfareAssistanceRequestSchema = new Schema<IWelfareAssistanceRequest>(
  {
    requestCode: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      index: true,
    },
    scheme: {
      type: Schema.Types.ObjectId,
      ref: "WelfareScheme",
      required: true,
      index: true,
    },
    senior: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    seniorIdentityNumber: {
      type: String,
      default: null,
    },
    status: {
      type: String,
      enum: WELFARE_APPLICATION_STATUSES,
      required: true,
      default: "requested",
      index: true,
    },
    assignedHelper: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    assignedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },
    assignedAt: {
      type: Date,
      default: null,
    },
    consentSnapshot: {
      profileSharedWithConsent: { type: Boolean, default: false },
      state: { type: String, default: null },
      district: { type: String, default: null },
      ageYears: { type: Number, default: null },
    },
    applicantNotes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    internalNotes: {
      type: [welfareInternalNoteSchema],
      default: [],
    },
    history: {
      type: [welfareHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  }
);

welfareAssistanceRequestSchema.index({ senior: 1, createdAt: -1 });
welfareAssistanceRequestSchema.index({ assignedHelper: 1, status: 1 });
welfareAssistanceRequestSchema.index({ status: 1, updatedAt: -1 });

export const WelfareAssistanceRequestModel = model<IWelfareAssistanceRequest>(
  "WelfareAssistanceRequest",
  welfareAssistanceRequestSchema
);

export interface IWelfareDocument {
  request: Types.ObjectId;
  senior: Types.ObjectId;
  uploadedBy: Types.ObjectId;
  documentType: WelfareDocumentType;
  title: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  sha256: string;
  contentBase64: string;
  createdAt: Date;
  updatedAt: Date;
}

export type WelfareDocumentRecord = HydratedDocument<IWelfareDocument>;

const welfareDocumentSchema = new Schema<IWelfareDocument>(
  {
    request: {
      type: Schema.Types.ObjectId,
      ref: "WelfareAssistanceRequest",
      required: true,
      index: true,
    },
    senior: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    uploadedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    documentType: {
      type: String,
      enum: WELFARE_DOCUMENT_TYPES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    fileName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160,
    },
    mimeType: {
      type: String,
      enum: IDENTITY_ALLOWED_DOCUMENT_MIME_TYPES,
      required: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
      min: 1,
    },
    sha256: {
      type: String,
      required: true,
    },
    contentBase64: {
      type: String,
      required: true,
      select: false,
    },
  },
  {
    timestamps: true,
  }
);

welfareDocumentSchema.index({ request: 1, createdAt: -1 });

export const WelfareDocumentModel = model<IWelfareDocument>(
  "WelfareDocument",
  welfareDocumentSchema
);
