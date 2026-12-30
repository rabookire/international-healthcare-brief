// Private agent adapter. Pass the connected web search tool and a durable
// checkpoint callback. No network access on import, no reader dependencies.
export async function searchBatch(queries, search, checkpoint) {
  const jobs = [...new Set(queries)];
  for (let i = 0; i < jobs.length; i += 4) {
    const rows = await Promise.all(
      jobs.slice(i, i + 4).map(async (q) => {
        const domain = q.startsWith("site:") ? q.split(" ")[0].slice(5) : null;
        const error = { q, status: "error", links: [] };
        try {
          const response = await search({
            system2_search_query: [{ q, domains: domain ? [domain] : null }],
            n_tokens: 12000,
            n_results: 30,
          });
          if (response.isError) return error;
          const raw = response.content.map((part) => part.text).join("\n");
          if (/^Empty search results\s+No results were found/.test(raw))
            return { q, status: "empty", links: [] };
          const links = [
            ...raw.matchAll(/^.*? \((https?:\/\/[^\s]+)\)\r?\n【/gm),
          ].map((m) => m[1]);
          return links.length ? { q, status: "results", links } : error;
        } catch {
          return error;
        }
      }),
    );
    await checkpoint(rows);
  }
}
