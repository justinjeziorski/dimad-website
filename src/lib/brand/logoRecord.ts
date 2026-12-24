import {
  dimadLogoSvg,
  DIMAD_LOGO_GOLD,
  DIMAD_LOGO_NAME,
  DIMAD_LOGO_NAVY
} from "@/components/brand/dimadLogoMark";

export const DIMAD_LOGO_DOC_ID = "dimad-logo";

export type DimadLogoRecord = {
  name: string;
  accessibleName: string;
  slug: string;
  kind: "vector-wordmark";
  wordmark: string;
  lockup: "crosshair";
  gold: string;
  navy: string;
  component: "DimadLogo";
  svg: string;
};

/** Canonical Dimad logo. Seeded to Firestore `brand/dimad-logo`. */
export function dimadLogoRecord(): DimadLogoRecord {
  return {
    name: DIMAD_LOGO_NAME,
    accessibleName: DIMAD_LOGO_NAME,
    slug: DIMAD_LOGO_DOC_ID,
    kind: "vector-wordmark",
    wordmark: "dimad",
    lockup: "crosshair",
    gold: DIMAD_LOGO_GOLD,
    navy: DIMAD_LOGO_NAVY,
    component: "DimadLogo",
    svg: dimadLogoSvg()
  };
}
