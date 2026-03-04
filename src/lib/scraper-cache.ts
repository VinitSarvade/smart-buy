"use server";

import { match } from "ts-pattern";
import { unstable_cache } from "next/cache";

import { CACHE_CONFIG } from "@/lib/cache-constants";
import { scraperFunction } from "@/lib/tools/scraper";

async function getScrapedContentCached(url: string): Promise<string> {
  console.log(`[ScraperCache] Cache miss for: ${url}`);
  const result = await scraperFunction(url);

  return result.match(
    (content) => {
      console.log(`[ScraperCache] Success: ${url} (${content.length} chars)`);
      return content;
    },
    (error) => {
      const errorMessage = match(error)
        .with({ type: "firecrawl_failed" }, (e) => `Firecrawl: ${e.message}`)
        .with({ type: "tavily_failed" }, (e) => `Tavily: ${e.message}`)
        .with({ type: "empty_content" }, (e) => `${e.service} empty`)
        .with({ type: "all_services_failed" }, (e) => e.errors.join("; "))
        .exhaustive();

      throw new Error(`Scraping failed for ${url}: ${errorMessage}`);
    },
  );
}

const getScrapedContentPersistent = unstable_cache(
  getScrapedContentCached,
  CACHE_CONFIG.SCRAPED_CONTENT.key,
  CACHE_CONFIG.SCRAPED_CONTENT,
);

const inFlight = new Map<string, Promise<string>>();

// Agents scrape the same URL in parallel. React's cache() does not dedupe in route handlers.
export async function getScrapedContent(url: string): Promise<string> {
  console.log(`[ScraperCache] Request for: ${url}`);
  let content = inFlight.get(url);
  if (!content) {
    content = getScrapedContentPersistent(url).finally(() =>
      inFlight.delete(url),
    );
    inFlight.set(url, content);
  }
  return content;
}
