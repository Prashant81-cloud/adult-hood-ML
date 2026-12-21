import type { CreateWelfareSchemeInput } from "@adulthood/shared";
import { WelfareSchemeModel } from "./welfare.model.js";

/**
 * Curated directory of official Indian Central & Rajasthan Government senior welfare portals.
 * Only factual guidelines, source portal URLs, and verification dates are recorded; no rates or
 * deadlines are fabricated where state/budget schedules vary.
 */
export const OFFICIAL_WELFARE_SCHEMES_SEED: Array<
  CreateWelfareSchemeInput & { schemeCode: string }
> = [
  {
    schemeCode: "SCH-NSAP-IGNOAPS",
    name: "Indira Gandhi National Old Age Pension Scheme (IGNOAPS)",
    category: "old_age_pension",
    description:
      "Non-contributory monthly old-age pension under the National Social Assistance Programme (NSAP) supporting senior citizens from Below Poverty Line (BPL) households.",
    governmentDepartment:
      "Ministry of Rural Development, Government of India (State Social Welfare Implementation)",
    eligibilityCriteria: [
      "Indian citizen aged 60 years or above",
      "Household listed under Below Poverty Line (BPL) criteria as notified by the state/UT",
    ],
    minimumAge: 60,
    benefits: [
      "Monthly central pension assistance transferred via Direct Benefit Transfer (DBT)",
      "Often supplemented by respective state social security top-up shares; check state portal for current combined monthly rate",
    ],
    requiredDocuments: [
      "Aadhaar Card / Identity Proof",
      "Age Proof (Birth certificate, school record, or medical age certificate)",
      "BPL Card or Household Eligibility Certificate",
      "Bank or Post Office Passbook (Aadhaar-seeded for DBT)",
    ],
    applicationProcedure: [
      "Submit application through your Gram Panchayat / Urban Local Body or state social security portal",
      "Complete beneficiary verification and Aadhaar bank linking",
      "Track payment status and sanction history on the official NSAP portal",
    ],
    officialUrl: "https://nsap.dord.gov.in/",
    sourcePortalName: "National Social Assistance Programme (NSAP)",
    geographicAvailability: {
      level: "central",
      state: "All India",
      districts: [],
    },
    lastVerifiedDate: "2026-12-19",
    isActive: true,
  },
  {
    schemeCode: "SCH-RAJ-VRIDHJAN",
    name: "Rajasthan Mukhyamantri Vridhjan Samman Pension Yojana",
    category: "old_age_pension",
    description:
      "State social security pension scheme operated through the RajSSP portal for permanent elderly residents of Rajasthan meeting age and income norms.",
    governmentDepartment:
      "Social Justice and Empowerment Department (SJED), Government of Rajasthan",
    eligibilityCriteria: [
      "Permanent / native resident of Rajasthan",
      "Women aged 55 years or above; men aged 58 years or above",
      "Combined annual income of applicant and spouse below Rs. 48,000 (exemptions apply for BPL, Antyodaya, and Sahariya families as notified by Rajasthan Govt)",
    ],
    minimumAge: 55,
    benefits: [
      "Monthly social security pension disbursed directly to bank account via DBT",
      "Pension status, PPO search, and annual verification tracked via RajSSP",
    ],
    requiredDocuments: [
      "Jan Aadhaar Card and Aadhaar Card",
      "Age Proof",
      "Income Declaration / BPL or Antyodaya Card",
      "Aadhaar-linked Bank Account Passbook",
    ],
    applicationProcedure: [
      "Apply online via Rajasthan SSO / RajSSP portal or visit a local e-Mitra kiosk",
      "Upload Jan Aadhaar, income declaration, and age verification details",
      "Complete annual physical or Aadhaar-OTP/biometric life verification for uninterrupted pension",
    ],
    officialUrl: "https://ssp.rajasthan.gov.in/",
    sourcePortalName: "RajSSP — Social Security Pension Portal, Rajasthan",
    geographicAvailability: {
      level: "state",
      state: "Rajasthan",
      districts: ["Jaipur", "Jodhpur", "Udaipur", "Kota", "Ajmer", "Bikaner"],
    },
    lastVerifiedDate: "2026-12-19",
    isActive: true,
  },
  {
    schemeCode: "SCH-GOI-PMJAY70",
    name: "Ayushman Bharat PM-JAY Vay Vandana (Senior Citizens 70+)",
    category: "healthcare_assistance",
    description:
      "Universal health coverage extension under AB PM-JAY providing cashless secondary and tertiary hospital care to senior citizens aged 70 years and above regardless of income.",
    governmentDepartment:
      "National Health Authority (NHA), Ministry of Health & Family Welfare, Government of India",
    eligibilityCriteria: [
      "Any Indian citizen aged 70 years or above (determined by birth year/date on Aadhaar)",
      "Eligible regardless of socio-economic status; seniors already under CGHS/ECHS/CAPF must choose between their existing public scheme and PM-JAY",
    ],
    minimumAge: 70,
    benefits: [
      "Cashless hospitalization cover up to Rs. 5 lakh per year on family/individual basis across empanelled hospitals",
      "Pre-existing medical conditions covered from day one without waiting periods",
    ],
    requiredDocuments: [
      "Aadhaar Card (for mandatory e-KYC and age verification)",
      "Active Mobile Number linked with Aadhaar or beneficiary registration",
    ],
    applicationProcedure: [
      "Visit beneficiary.nha.gov.in, pmjay.gov.in, or the official Ayushman App",
      "Sign in as Beneficiary with mobile OTP and complete Aadhaar-based e-KYC",
      "Download your Ayushman Vay Vandana Card or seek help at an empanelled hospital / CSC",
    ],
    officialUrl: "https://pmjay.gov.in/",
    sourcePortalName: "Ayushman Bharat PM-JAY Official Portal",
    geographicAvailability: {
      level: "central",
      state: "All India",
      districts: [],
    },
    lastVerifiedDate: "2026-12-19",
    isActive: true,
  },
  {
    schemeCode: "SCH-RAJ-NFSA",
    name: "Rajasthan NFSA Food Security & Ration Card Assistance",
    category: "food_ration_assistance",
    description:
      "Subsidized food grain entitlement and Ration Card / Fair Price Shop services under the National Food Security Act (NFSA) for eligible Rajasthan households.",
    governmentDepartment:
      "Food, Civil Supplies & Consumer Affairs Department, Government of Rajasthan",
    eligibilityCriteria: [
      "Eligible Priority Household (PHH) or Antyodaya Anna Yojana (AAY) family listed under Rajasthan NFSA norms",
      "Valid Rajasthan Ration Card / Jan Aadhaar linkage",
    ],
    minimumAge: null,
    benefits: [
      "Monthly subsidized food grain entitlements through Fair Price Shops",
      "Online ration card status tracking and Fair Price Shop locator",
    ],
    requiredDocuments: [
      "Aadhaar Card and Jan Aadhaar Card",
      "Existing Ration Card (for additions/modifications) or Address Proof",
      "Income / Category supporting proof per NFSA inclusion rules",
    ],
    applicationProcedure: [
      "Check beneficiary status and district/block lists at food.rajasthan.gov.in",
      "Submit addition, modification, or NFSA inclusion applications via e-Mitra / SSO",
      "For grievances or enquiries, contact official Rajasthan toll-free helplines (1800-180-6127 / 181)",
    ],
    officialUrl: "https://food.rajasthan.gov.in/",
    sourcePortalName: "Food & Civil Supplies Department, Rajasthan",
    geographicAvailability: {
      level: "state",
      state: "Rajasthan",
      districts: ["Jaipur", "Jodhpur", "Udaipur", "Kota", "Ajmer", "Bikaner"],
    },
    lastVerifiedDate: "2026-12-19",
    isActive: true,
  },
  {
    schemeCode: "SCH-RAJ-IGNDPS",
    name: "Indira Gandhi National Disability Pension / RajSSP Vishesh Yogyajan Support",
    category: "disability_assistance",
    description:
      "Monthly social security disability pension combining NSAP central assistance and Rajasthan state social security support for eligible citizens with qualifying disabilities.",
    governmentDepartment:
      "Ministry of Rural Development / Social Justice & Empowerment Department, Rajasthan",
    eligibilityCriteria: [
      "Eligible resident with qualifying certified disability (80%+ for central IGNDPS guidelines; 40%+ under Rajasthan state Vishesh Yogyajan provisions)",
      "Meets applicable BPL / state income threshold",
    ],
    minimumAge: 18,
    benefits: [
      "Monthly disability pension disbursed directly to Aadhaar-seeded bank account via DBT",
      "Status tracking and annual life verification via RajSSP",
    ],
    requiredDocuments: [
      "Disability Certificate issued by competent medical authority / UDID Card",
      "Aadhaar Card and Jan Aadhaar Card (in Rajasthan)",
      "BPL Card / Income Proof",
      "Bank Passbook",
    ],
    applicationProcedure: [
      "Obtain medical disability certification / UDID card if not already issued",
      "Apply online on RajSSP via SSO / e-Mitra or your state social welfare office",
      "Complete annual verification to continue uninterrupted monthly pension",
    ],
    officialUrl: "https://ssp.rajasthan.gov.in/",
    sourcePortalName: "RajSSP & NSAP Disability Pension Portal",
    geographicAvailability: {
      level: "state",
      state: "Rajasthan",
      districts: ["Jaipur", "Jodhpur", "Udaipur", "Kota", "Ajmer", "Bikaner"],
    },
    lastVerifiedDate: "2026-12-19",
    isActive: true,
  },
  {
    schemeCode: "SCH-GOI-PMAY",
    name: "Pradhan Mantri Awas Yojana (PMAY-Urban & PMAY-Gramin)",
    category: "housing_assistance",
    description:
      "Central government affordable housing assistance supporting construction or upgradation of pucca houses for eligible urban (MoHUA) and rural (MoRD) families.",
    governmentDepartment:
      "Ministry of Housing & Urban Affairs (PMAY-U) / Ministry of Rural Development (PMAY-G)",
    eligibilityCriteria: [
      "Households without an existing pucca house anywhere in India matching EWS/LIG/rural SECC & Awaas+ waitlist criteria",
      "Preferences provided for senior citizen / vulnerable households under program guidelines",
    ],
    minimumAge: null,
    benefits: [
      "Financial assistance / credit-linked interest subsidy per urban or rural scheme vertical guidelines",
      "Online citizen assessment and installment/waitlist tracking on official PMAY portals",
    ],
    requiredDocuments: [
      "Aadhaar Card and Identity Proof",
      "Address / Land Ownership or Rural Household Proof",
      "Income Certificate",
      "Bank Account Passbook",
    ],
    applicationProcedure: [
      "Check urban eligibility and citizen assessment at pmay-urban.gov.in (or rural waitlist at pmayg.nic.in)",
      "Submit required household and bank verification details through the authorized portal or Urban Local Body / Gram Panchayat",
      "Track assessment and sanction status online using your application reference",
    ],
    officialUrl: "https://pmay-urban.gov.in/",
    sourcePortalName: "Pradhan Mantri Awas Yojana Official Portal",
    geographicAvailability: {
      level: "central",
      state: "All India",
      districts: [],
    },
    lastVerifiedDate: "2026-12-19",
    isActive: true,
  },
];

let seedPromise: Promise<void> | null = null;

/**
 * Populates the official scheme directory once when the collection is empty.
 * Never overwrites admin-edited or deactivated schemes.
 */
export async function ensureSeededWelfareSchemes(): Promise<void> {
  const existingCount = await WelfareSchemeModel.countDocuments();
  if (existingCount > 0) return;

  if (!seedPromise) {
    seedPromise = (async () => {
      try {
        const recheck = await WelfareSchemeModel.countDocuments();
        if (recheck > 0) return;
        await WelfareSchemeModel.insertMany(
          OFFICIAL_WELFARE_SCHEMES_SEED.map((s) => ({
            ...s,
            minimumAge: s.minimumAge ?? null,
            createdBy: null,
          })),
          { ordered: false }
        );
      } catch {
        // Ignore duplicate insert races when concurrent callers initialize on empty DB
      } finally {
        seedPromise = null;
      }
    })();
  }

  await seedPromise;
}
