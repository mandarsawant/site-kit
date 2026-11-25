type Dated = { publishedAt?: Date; updatedAt?: Date; checkedOn?: Date; reviewedOn?: Date };

/** Drafts render only when SHOW_DRAFTS is true (deploy previews). Production never builds them. */
export const isPublished = (entry: { data: { draft?: boolean } }, showDrafts: boolean) => showDrafts || !entry.data.draft;

/** The date that best says how current an entry is. */
export const entryDate = (d: Dated): Date | undefined => d.updatedAt ?? d.checkedOn ?? d.reviewedOn ?? d.publishedAt;

export const byNewest = (a: { data: Dated }, b: { data: Dated }) =>
  (entryDate(b.data)?.getTime() ?? 0) - (entryDate(a.data)?.getTime() ?? 0);
