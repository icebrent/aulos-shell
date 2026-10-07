import { z } from "zod";
import rules from "./news-rules.json" with { type: "json" };
import type { NewsItem } from "../shared/information.js";
export const feedSchema = z.object({
  generated_at: z.string(),
  sources: z.object({ success: z.number(), failed: z.number() }),
  items: z.array(
    z.object({
      id: z.string(),
      source_id: z.string(),
      source_name: z.string(),
      title: z.string().nullable(),
      url: z.string().nullable(),
      published_at: z.string().nullable(),
      summary: z.string().nullable(),
    }),
  ),
});
export type NewsRules = {
  minimumScore: number;
  highPriorityScore: number;
  topics: { topic: string; boost: number; keywords: string[] }[];
  ignoreKeywords: string[];
  ignorePenalty: number;
  excludeKeywords: string[];
  sourcePriority: Record<string, number>;
};
export function rankNews(
  items: z.infer<typeof feedSchema>["items"],
  now: Date,
  hours: number,
  config: NewsRules = rules,
): { total: number; news: NewsItem[] } {
  const seen = new Set<string>();
  const recent = items.filter((item) => {
    const timestamp = Date.parse(item.published_at ?? "");
    if (
      !Number.isFinite(timestamp) ||
      timestamp > now.getTime() ||
      timestamp < now.getTime() - hours * 3600000
    )
      return false;
    let key = item.id;
    try {
      const url = new URL(item.url!);
      url.hash = "";
      for (const name of [...url.searchParams.keys()])
        if (name.startsWith("utm_") || name === "fbclid")
          url.searchParams.delete(name);
      key = url.href;
    } catch {
      /* ID fallback */
    }
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const matches = (text: string, keyword: string) =>
    /^[a-z0-9 ]+$/i.test(keyword)
      ? new RegExp(
          `(^|[^a-z0-9])${keyword.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^a-z0-9]|$)`,
          "i",
        ).test(text)
      : text.includes(keyword.toLowerCase());
  const news = recent
    .flatMap((item): NewsItem[] => {
      const text = `${item.title ?? ""} ${item.summary ?? ""}`.toLowerCase();
      if (config.excludeKeywords.some((word) => matches(text, word))) return [];
      const topics = config.topics.filter((topic) =>
        topic.keywords.some((word) => matches(text, word)),
      );
      if (!topics.length) return [];
      const score =
        topics.reduce((sum, topic) => sum + topic.boost, 0) +
        (config.sourcePriority[
          item.source_id as keyof typeof config.sourcePriority
        ] ?? 0) -
        (config.ignoreKeywords.some((word) => matches(text, word))
          ? config.ignorePenalty
          : 0);
      if (score < config.minimumScore) return [];
      let url: string | null = null;
      try {
        const parsed = new URL(item.url!);
        if (["http:", "https:"].includes(parsed.protocol)) url = parsed.href;
      } catch {
        /* no link */
      }
      return [
        {
          id: item.id,
          title: item.title ?? "Untitled",
          source: item.source_name,
          sourceId: item.source_id,
          publishedAt: item.published_at!,
          url,
          topics: topics.map((t) => t.topic),
          score,
          priority: score >= config.highPriorityScore ? "high" : "normal",
        },
      ];
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        Date.parse(b.publishedAt) - Date.parse(a.publishedAt) ||
        a.id.localeCompare(b.id),
    );
  return { total: recent.length, news };
}
