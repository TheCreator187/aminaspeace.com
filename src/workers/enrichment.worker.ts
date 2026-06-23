import { enrichFromSnapshots, type LeadInput, type PageSnapshot } from "../lib/clientEnrichment";
import type { LendingProduct } from "../lib/api";

export type WorkerJob = {
  lead: LeadInput;
  pages: PageSnapshot[];
  product: LendingProduct;
  existing?: Record<string, unknown>;
};

self.onmessage = (ev: MessageEvent<WorkerJob>) => {
  const { lead, pages, product, existing } = ev.data;
  const result = enrichFromSnapshots(lead, pages, product, existing);
  self.postMessage({ id: lead.id, ...result });
};
