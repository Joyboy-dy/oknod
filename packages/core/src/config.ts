export type DocumentType = "legal" | "marketing";
export type GcmSignal =
  | "ad_storage"
  | "ad_user_data"
  | "ad_personalization"
  | "analytics_storage"
  | "functionality_storage"
  | "personalization_storage";
export interface OknodDocument {
  version: string;
  type?: DocumentType;
  url?: string;
  source?: string;
  text?: string;
}
export interface OknodService {
  id: string;
  category: string;
  cookies?: string[];
  googleConsentMode?: GcmSignal[];
}
export interface OknodWidget {
  variant: "banner" | "corner" | "modal";
  position?: string;
}
export interface OknodConfig {
  endpoint?: string;
  locale?: "fr" | "en";
  /** "informal" addresses French readers with "tu"; no effect in English. */
  tone?: "formal" | "informal";
  privacyPolicyUrl?: string;
  cookiePolicyVersion: string;
  consentMaxAgeDays?: number;
  widget?: OknodWidget;
  categories: Record<string, { required?: boolean }>;
  services?: OknodService[];
  documents?: Record<string, OknodDocument>;
  texts?: Record<string, string>;
  reloadOnWithdraw?: boolean;
}
export interface NormalizedConfig {
  endpoint?: string;
  locale: "fr" | "en";
  tone: "formal" | "informal";
  privacyPolicyUrl?: string;
  cookiePolicyVersion: string;
  consentMaxAgeDays: number;
  widget?: OknodWidget;
  categories: Record<string, { required?: boolean }> & {
    necessary: { required: true };
  };
  services: OknodService[];
  documents: Record<string, OknodDocument & { type: DocumentType }>;
  texts: Record<string, string>;
  reloadOnWithdraw: boolean;
}

export class OknodConfigError extends Error {
  override name = "OknodConfigError";
}

const fail = (m: string): never => {
  throw new OknodConfigError(`[oknod] ${m}`);
};

/** True when the config declares a category other than "necessary", so there is a choice to ask for. */
export const hasOptional = (config: Pick<OknodConfig, "categories">): boolean =>
  Object.keys(config.categories).some((k) => k !== "necessary");

export function normalizeConfig(input: OknodConfig): NormalizedConfig {
  const v = input.cookiePolicyVersion;
  if (typeof v !== "string" || !v)
    fail(
      'cookiePolicyVersion is missing or empty: set it to a non-empty string such as "2026-12-01".',
    );
  const age = input.consentMaxAgeDays ?? 390;
  if (!Number.isInteger(age) || age < 1 || age > 395)
    fail(
      "consentMaxAgeDays is not an integer between 1 and 395: remove it to use the default (390) or set a whole number of days up to 395.",
    );
  if (
    input.locale !== undefined &&
    input.locale !== "fr" &&
    input.locale !== "en"
  )
    fail(
      'locale is not "fr" or "en": set "fr" or "en", and replace any string through texts.',
    );
  if (
    input.tone !== undefined &&
    input.tone !== "formal" &&
    input.tone !== "informal"
  )
    fail(
      'tone is not "formal" or "informal": set "informal" to address French readers with "tu", or remove it to use the default ("formal").',
    );
  if (
    input.widget &&
    !["banner", "corner", "modal"].includes(input.widget.variant)
  )
    fail(
      'widget.variant is not "banner", "corner" or "modal": use one of these three values.',
    );
  const categories = {
    ...input.categories,
    necessary: { ...input.categories?.necessary, required: true as const },
  };
  for (const s of input.services ?? [])
    if (!Object.hasOwn(categories, s.category))
      fail(
        `services.${s.id}.category "${s.category}" is not a declared category: add "${s.category}" to categories, or fix the service's category.`,
      );
  const docs: [string, NormalizedConfig["documents"][string]][] = [];
  for (const [k, d] of Object.entries(input.documents ?? {})) {
    if (typeof d?.version !== "string" || !d.version)
      fail(
        `documents.${k}.version is missing or empty: set a non-empty version string, and bump it whenever the document changes.`,
      );
    const type = d.type ?? "legal";
    if (type !== "legal" && type !== "marketing")
      fail(
        `documents.${k}.type is not "legal" or "marketing": use "legal" (the default) or "marketing" for an opt-in such as a newsletter.`,
      );
    docs.push([k, { ...d, type }]);
  }
  // fromEntries defines own keys, so "__proto__" cannot hit the prototype
  const documents = Object.fromEntries(docs);
  return {
    ...input,
    ...(input.endpoint && { endpoint: input.endpoint.replace(/\/+$/, "") }),
    locale: input.locale ?? "fr",
    tone: input.tone ?? "formal",
    cookiePolicyVersion: v,
    consentMaxAgeDays: age,
    categories,
    services: input.services ?? [],
    documents,
    texts: input.texts ?? {},
    reloadOnWithdraw: input.reloadOnWithdraw ?? false,
  };
}
