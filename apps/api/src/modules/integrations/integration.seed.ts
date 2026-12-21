import type { IntegrationCategory } from "@adulthood/shared";
import { IntegrationConfigModel } from "./integration.model.js";

const DEFAULT_INTEGRATION_ADAPTERS: Array<{
  integrationKey: string;
  name: string;
  category: IntegrationCategory;
  description: string;
}> = [
  {
    integrationKey: "rajssp-welfare-adapter",
    name: "Rajasthan RajSSP / NSAP Welfare Connector",
    category: "government_pension_welfare",
    description:
      "Extensible adapter for official pension/welfare submission & beneficiary status checks when official government API credentials are provisioned.",
  },
  {
    integrationKey: "govt-identity-adapter",
    name: "Government Identity Attestation Connector",
    category: "government_identity",
    description:
      "Placeholder adapter for official identity verification gateways; inactive unless authorized agency credentials are configured.",
  },
  {
    integrationKey: "senior-helpline-14567",
    name: "Elder Line / Senior Citizen Helpline Bridge",
    category: "senior_helpline",
    description:
      "Integration adapter for national/state elder helpline escalation when formal telephony/API integration is authorized.",
  },
  {
    integrationKey: "police-control-cad",
    name: "Police Control Room (CAD / 112) Bridge",
    category: "police_control_room",
    description:
      "Emergency police CAD adapter; strictly operates as a labelled demo adapter until official police dispatch authorization & API endpoints are added.",
  },
  {
    integrationKey: "emergency-medical-108",
    name: "Emergency Ambulance / Medical Response Bridge",
    category: "emergency_response",
    description:
      "Ambulance/EMS integration adapter operating in demo fallback mode unless authorized EMS webhook/API credentials are configured.",
  },
  {
    integrationKey: "healthcare-provider-fhir",
    name: "Hospital & Clinic Appointment Connector",
    category: "healthcare_provider",
    description:
      "Adapter for partner clinic/hospital scheduling and clinical coordination APIs.",
  },
  {
    integrationKey: "authorized-pharmacy-delivery",
    name: "Authorized Pharmacy Partner Ordering Connector",
    category: "pharmacy_delivery",
    description:
      "Required licensed pharmacy fulfillment adapter; no medicine order or prescription dispensing is confirmed without a configured authorized partner.",
  },
];

let initPromise: Promise<void> | null = null;

export async function ensureDefaultIntegrations(): Promise<void> {
  const count = await IntegrationConfigModel.countDocuments();
  if (count > 0) return;

  if (!initPromise) {
    initPromise = (async () => {
      try {
        const recheck = await IntegrationConfigModel.countDocuments();
        if (recheck > 0) return;
        await IntegrationConfigModel.insertMany(
          DEFAULT_INTEGRATION_ADAPTERS.map((item) => ({
            ...item,
            mode: "demo_fallback",
            baseUrl: null,
            authType: "none",
            connectionStatus: "demo_mode",
            isEnabled: true,
          })),
          { ordered: false }
        );
      } catch {
        // Ignore concurrent duplicate initialization
      } finally {
        initPromise = null;
      }
    })();
  }

  await initPromise;
}
