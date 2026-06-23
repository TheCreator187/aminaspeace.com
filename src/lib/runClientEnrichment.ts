import { batchLoanIntentScores, featuresFromEnrichment, getComputeBackend } from "./gpuIntentBatch";
import type { Business, LendingProduct } from "./api";
import { enrichBatch, fetchPageSnapshots } from "./api";
import type { LeadInput, PageSnapshot } from "./clientEnrichment";

export type ClientEnrichProgress = {
  phase: "snapshots" | "parsing" | "gpu" | "saving";
  done: number;
  total: number;
  backend?: "webgpu" | "cpu";
  note?: string;
};

function leadFromBusiness(b: Business): LeadInput {
  return {
    id: b.id,
    name: b.name,
    website: b.website,
    phone: b.phone,
    email: b.email,
    city: b.city,
    state: b.state,
    industry: b.industry,
  };
}

function runWorker(
  lead: LeadInput,
  pages: PageSnapshot[],
  product: LendingProduct,
  existing: Record<string, unknown>,
): Promise<{ id: number; enrichment: Record<string, unknown>; lead_score: number }> {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL("../workers/enrichment.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (ev) => {
      worker.terminate();
      resolve(ev.data);
    };
    worker.onerror = (e) => {
      worker.terminate();
      reject(e);
    };
    worker.postMessage({ lead, pages, product, existing });
  });
}

export async function runClientAdvancedEnrichment(
  businesses: Business[],
  product: LendingProduct,
  onProgress?: (p: ClientEnrichProgress) => void,
  deepWebScan = false,
): Promise<Business[]> {
  const withWebAll = businesses.filter((b) => b.website && !b.website.includes(".example"));
  const MAX_DEEP_SCAN = 24;
  const withWeb = withWebAll.slice(0, MAX_DEEP_SCAN);
  const total = withWeb.length;
  const skipped = withWebAll.length - total;
  if (!total) {
    onProgress?.({ phase: "parsing", done: 0, total: 0, note: `${businesses.length} leads have no website — showing map/registry data only.` });
    return businesses;
  }
  if (skipped > 0) {
    onProgress?.({ phase: "snapshots", done: 0, total, note: `Deep scan limited to ${MAX_DEEP_SCAN} sites (${skipped} skipped).` });
  }

  const ids = withWeb.map((b) => b.id);
  const SNAPSHOT_BATCH = 4;
  const snapshots: Awaited<ReturnType<typeof fetchPageSnapshots>> = [];
  for (let i = 0; i < ids.length; i += SNAPSHOT_BATCH) {
    const chunk = ids.slice(i, i + SNAPSHOT_BATCH);
    onProgress?.({ phase: "snapshots", done: i, total: ids.length });
    try {
      snapshots.push(...(await fetchPageSnapshots(chunk, product, deepWebScan)));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes("504") || msg.includes("Gateway Time-out")) {
        throw new Error(
          "Page fetch timed out — try fewer leads, disable loan-seekers filter, or run search again.",
        );
      }
      throw err;
    }
  }
  onProgress?.({ phase: "snapshots", done: ids.length, total: ids.length });
  const snapById = new Map(snapshots.map((s) => [s.id, s.pages as PageSnapshot[]]));

  const backend = await getComputeBackend();
  onProgress?.({ phase: "parsing", done: 0, total, backend });

  const concurrency = Math.min(navigator.hardwareConcurrency || 4, 8);
  const updates: { id: number; enrichment: Record<string, unknown>; lead_score: number; email?: string; phone?: string }[] = [];
  let done = 0;
  const queue = [...withWeb];

  async function workerLoop() {
    while (queue.length) {
      const b = queue.shift()!;
      const pages = snapById.get(b.id) || [];
      const existing = (b.enrichment || {}) as Record<string, unknown>;
      const result = await runWorker(leadFromBusiness(b), pages, product, existing);
      updates.push({
        id: b.id,
        enrichment: result.enrichment,
        lead_score: result.lead_score,
        email: (result.enrichment.discovered_email as string) || undefined,
        phone: (result.enrichment.discovered_phone as string) || undefined,
      });
      done += 1;
      onProgress?.({ phase: "parsing", done, total, backend });
    }
  }
  await Promise.all(Array.from({ length: concurrency }, () => workerLoop()));

  onProgress?.({ phase: "gpu", done: total, total, backend });
  const features = updates.map((u) => featuresFromEnrichment(u.enrichment));
  const gpuScores = await batchLoanIntentScores(features);
  for (let i = 0; i < updates.length; i++) {
    const score = gpuScores[i];
    updates[i].enrichment.loan_intent_score = score;
    updates[i].enrichment.is_loan_seeker = score >= 25;
    if (score >= 25 && !updates[i].lead_score) updates[i].lead_score = Math.max(updates[i].lead_score, score * 0.4);
  }

  const SAVE_BATCH = 12;
  for (let i = 0; i < updates.length; i += SAVE_BATCH) {
    onProgress?.({ phase: "saving", done: i, total });
    await enrichBatch(updates.slice(i, i + SAVE_BATCH));
  }
  onProgress?.({ phase: "saving", done: total, total, backend });

  const byId = new Map(updates.map((u) => [u.id, u]));
  return businesses.map((b) => {
    const u = byId.get(b.id);
    if (!u) return b;
    return { ...b, enrichment: u.enrichment, lead_score: u.lead_score, email: u.email || b.email, phone: u.phone || b.phone };
  });
}
