import {z} from 'zod';

export const SponsorTypeEnum = z.enum(['premium', 'goud', 'zilver', 'brons', 'event']);

export const SponsorInputSchema = z.object({
  name: z.string().min(1),
  type: SponsorTypeEnum,
  websiteUrl: z.string().url(),
  /** File name, set by an upload; only a file in the organization's own directory sponsors/<slug>/ is accepted (services/sponsorLogos.ts), null removes it */
  logoUrl: z.string().nullable().optional(),
  displayName: z.string().optional(),
  enabled: z.boolean().optional().default(true),
});

export const SponsorUpdateSchema = SponsorInputSchema.partial();

export const SponsorQuerySchema = z.object({
  type: z.union([SponsorTypeEnum, z.array(SponsorTypeEnum)]).optional(),
  enabledOnly: z.preprocess((v) => v === 'true' || v === true, z.boolean()).optional(),
  page: z
    .preprocess((v) => (typeof v === 'string' ? parseInt(v, 10) : v), z.number().int().min(1))
    .default(1),
  limit: z
    .preprocess((v) => (typeof v === 'string' ? parseInt(v, 10) : v), z.number().int().min(1).max(100))
    .default(25),
});

export type SponsorInput = z.infer<typeof SponsorInputSchema>;
export type SponsorUpdate = z.infer<typeof SponsorUpdateSchema>;
export type SponsorQuery = z.infer<typeof SponsorQuerySchema>;

function slugifyBase(input: string, lowerCase = true): string {
  let s = String(input || '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, ''); // strip diacritics
  if (lowerCase) s = s.toLowerCase();
  // Replace ampersand with Dutch 'en'
  s = s.replace(/&/g, '-en-');
  // Remove slashes
  s = s.replace(/[\\/]+/g, '');
  // Replace any run of non-alphanumeric with a single dash
  s = s.replace(/[^a-zA-Z0-9]+/g, '-');
  // Collapse multiple dashes and trim
  s = s.replace(/-+/g, '-').replace(/^-|-$/g, '');
  return s;
}

export function normalizeLogoFilename(input: string): string {
  // Strip known extensions first
  const noExt = String(input || '').replace(/\.(png|jpg|jpeg|webp|svg)$/i, '');
  const base = slugifyBase(noExt, true);
  return `${base.toLowerCase()}.png`;
}


/** PUT /api/players/images/:id/enabled: whether this organization's sponsor slides use the image. */
export const PlayerImageEnabledSchema = z.object({ enabled: z.boolean() });
