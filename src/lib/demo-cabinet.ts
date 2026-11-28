// The founder template: Living Code ships with Al's real A-U-G-C cabinet
// shape as the demo template — "mine as a demo template but make it yours."
// When Supabase is connected, a signed-in owner's cabinet replaces this seed.

export type DrawerCode = "A" | "U" | "G" | "C";

export interface Folder {
  id: string;
  drawer: DrawerCode;
  callout: string;
  summary: string;
  body?: string; // the file page: a folder can hold a whole document inside
  bodyLen?: number; // page length without the page itself — the cabinet list loads lengths, pages load on open
  filedBy: "owner" | "assistant" | "guest";
  filedByLabel?: string;
  filedOn?: string;
}

export const DRAWERS: { code: DrawerCode; name: string }[] = [
  { code: "A", name: "The Plan" },
  { code: "U", name: "Research" },
  { code: "G", name: "Guardian & Build" },
  { code: "C", name: "Company & Money" },
];

export const DEMO_FOLDERS: Folder[] = [
  { id: "a-plan", drawer: "A", callout: "A, The Plan", summary: "The whole idea on one page — what this is, who it is for, and why it wins.", body: "This folder has a page inside it — every folder can.\n\nThe summary on the front is the one-line version, the label on the drawer. This page is the file itself: the full text, kept whole, opened with one tap and found by the same call-out.\n\nFile the short version on the front so the cabinet stays scannable. File the long version here, where it belongs — no truncation, no splitting a document across folders.", filedBy: "owner" },
  { id: "a-points", drawer: "A", callout: "A, Points Pass", summary: "How points are earned and what they are worth. One point, one cent — no games with the math.", filedBy: "owner" },
  { id: "a-indie", drawer: "A", callout: "A, Indie Music", summary: "Free listening for members; artists get tailored reward packages, never a free-ad-space IOU.", filedBy: "owner" },
  { id: "u-baseline", drawer: "U", callout: "U, Baseline Panel", summary: "The world measured before we touch it — offline, online, social, and AI use across North America.", filedBy: "owner" },
  { id: "u-stats", drawer: "U", callout: "U, Stats Dataset", summary: "738 rows of filed, sourced figures behind the research series. Every number carries its source.", filedBy: "owner" },
  { id: "u-ads", drawer: "U", callout: "U, Ad Research Series", summary: "Eight chapters on how the ad industry really made its money — filed, sourced, and cross-checked.", filedBy: "owner" },
  { id: "g-help", drawer: "G", callout: "G, Guardian Help", summary: "The talking agent: press for help, voice and text. Help and reminders from day one.", filedBy: "owner" },
  { id: "g-playtest", drawer: "G", callout: "G, Play Test — Nov 27", summary: "Filed through the assistant door during the first live play test of the key system.", filedBy: "assistant", filedByLabel: "Bros tools", filedOn: "2026-11-27" },
  { id: "c-funding", drawer: "C", callout: "C, Funding", summary: "Doors ranked after proof, never before. The ask is priced on evidence, not hope.", filedBy: "owner" },
  { id: "c-money", drawer: "C", callout: "C, Company & Money", summary: "Costs, cheques, and the guardrails: spend nothing until it earns — Thalvek is the main.", filedBy: "owner" },
];
