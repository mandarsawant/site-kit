import { z } from "astro/zod";

/** Who approved the page and when. Required before anything goes live (unless the profile turns it off). */
export const signoff = z.object({ by: z.string().min(2), on: z.coerce.date() });

export const faqItem = z.object({ q: z.string().trim().endsWith("?"), a: z.string().min(40).max(500) });

/** The SEO fields every page carries. `title` is the H1; `seoTitle` is the <title> when it differs. */
export const seoFields = {
  title: z.string().max(70),
  seoTitle: z.string().max(60).optional(),
  description: z.string().min(70).max(160),
};

/** Shared fields for every article-like collection. Extend it with the collection's own fields. */
export const articleFields = z.object({
  ...seoFields,
  answer: z.string().min(80).max(320),
  publishedAt: z.coerce.date(),
  updatedAt: z.coerce.date().optional(),
  faqs: z.array(faqItem).max(8).default([]),
  draft: z.boolean().default(false),
  signoff: signoff.optional(),
});

type Signable = { draft?: boolean; signoff?: unknown };

/** Adds the rule "a published entry needs a sign-off". Pass `required: false` when the profile does not need one. */
export function withSignoff<T extends z.ZodType<Signable>>(schema: T, required = true): T {
  return schema.superRefine((d: Signable, ctx) => {
    if (required && !d.draft && !d.signoff) {
      ctx.addIssue({ code: "custom", path: ["signoff"], message: "Sign-off is required before draft: false" });
    }
  }) as unknown as T;
}
