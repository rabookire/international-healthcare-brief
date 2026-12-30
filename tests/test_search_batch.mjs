import assert from "node:assert/strict";
import test from "node:test";
import { searchBatch } from "../scripts/search_batch.mjs";

test("bounded publisher searches log errors separately and checkpoint before advancing", async () => {
  const queries = ["a", "b", "c", "d", "e", "a"].map(
    (s) => "site:" + s + ".org agreement",
  );
  const batches = [];
  const seen = [];
  const search = async ({ system2_search_query: [request] }) => {
    const { q, domains } = request;
    seen.push(q);
    assert.deepEqual(domains, [q.slice(5, 10)]);
    if (q === queries[2]) throw Error("unavailable");
    if (q === queries[3]) return { isError: true };
    if (q === queries[4]) assert.equal(batches.length, 1);
    const text =
      q === queries[0]
        ? "Partner (https://a.org/p)\n【result】"
        : q === queries[1]
          ? "Empty search results\nNo results were found for the provided queries"
          : "Unexpected layout";
    return { content: [{ text }] };
  };
  await searchBatch(queries, search, (batch) => batches.push(batch));
  assert.deepEqual(seen, queries.slice(0, 5));
  assert.deepEqual(
    batches.map((b) => b.length),
    [4, 1],
  );
  assert.deepEqual(
    batches.flat().map((r) => r.status),
    ["results", "empty", "error", "error", "error"],
  );
  assert.deepEqual(batches[0][0].links, ["https://a.org/p"]);
  await assert.rejects(
    searchBatch(queries, search, () => {
      throw Error("checkpoint");
    }),
    /checkpoint/,
  );
  assert.equal(seen.length, 9);
});

test("open searches have no domain constraint and titles may be empty", async () => {
  const search = async ({ system2_search_query: [request] }) => {
    assert.equal(request.domains, null);
    return { content: [{ text: " (https://example.org/news)\n【result】" }] };
  };
  await searchBatch(['"hospital" "market"'], search, ([row]) =>
    assert.deepEqual(row.links, ["https://example.org/news"]),
  );
});
