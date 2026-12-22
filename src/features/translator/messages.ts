import { z } from 'zod';

const pageMessage = z.object({
  type: z.literal('ct:images'),
  /** Pictures of pages not yet opened: translate and cache, draw nothing. */
  prefetch: z.boolean().optional(),
  /** The page has a comic canvas it does not let anyone read. */
  locked: z.boolean().optional(),
  userAgent: z.string().max(500),
  images: z
    .array(
      z.object({
        id: z.string().max(24),
        url: z.string().max(4000),
        /** JPEG base64, sent for blob: images only. */
        data: z.string().max(8_000_000).regex(/^[A-Za-z0-9+/]+={0,2}$/).optional(),
      }),
    )
    .max(100),
});

export type PageMessage = z.infer<typeof pageMessage>;

/** Any web page can post to the app, so everything is validated before use. */
export function parsePageMessage(data: string): PageMessage | null {
  if (data.length > 8_500_000) return null;
  try {
    return pageMessage.safeParse(JSON.parse(data)).data ?? null;
  } catch {
    return null;
  }
}
