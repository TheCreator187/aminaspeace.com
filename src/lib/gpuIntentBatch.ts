/** Optional WebGPU batch boost for loan-intent feature vectors (falls back to CPU). */

export type IntentFeatures = {
  intentPhrases: number;
  financingKeywords: number;
  intentPaths: number;
  hasLoanForm: number;
  applyLinks: number;
};

export async function getComputeBackend(): Promise<"webgpu" | "cpu"> {
  try {
    if (!("gpu" in navigator)) return "cpu";
    const adapter = await (navigator as Navigator & { gpu: GPU }).gpu.requestAdapter();
    return adapter ? "webgpu" : "cpu";
  } catch {
    return "cpu";
  }
}

/** Re-score loan intent 0–100 from feature vectors (GPU when available). */
export async function batchLoanIntentScores(features: IntentFeatures[]): Promise<number[]> {
  const backend = await getComputeBackend();
  if (backend === "webgpu") {
    try {
      return await batchLoanIntentScoresWebGpu(features);
    } catch {
      /* fall through */
    }
  }
  return features.map((f) => cpuIntentScore(f));
}

function cpuIntentScore(f: IntentFeatures): number {
  let score = 0;
  score += Math.min(f.intentPhrases * 12, 36);
  score += Math.min(f.financingKeywords * 5, 20);
  score += Math.min(f.intentPaths * 15, 30);
  if (f.hasLoanForm) score += 20;
  score += Math.min(f.applyLinks * 8, 16);
  return Math.min(score, 100);
}

async function batchLoanIntentScoresWebGpu(features: IntentFeatures[]): Promise<number[]> {
  const nav = navigator as Navigator & { gpu: GPU };
  const adapter = await nav.gpu.requestAdapter();
  if (!adapter) return features.map(cpuIntentScore);
  const device = await adapter.requestDevice();
  const n = features.length;
  const data = new Float32Array(n * 5);
  for (let i = 0; i < n; i++) {
    const f = features[i];
    const o = i * 5;
    data[o] = f.intentPhrases;
    data[o + 1] = f.financingKeywords;
    data[o + 2] = f.intentPaths;
    data[o + 3] = f.hasLoanForm;
    data[o + 4] = f.applyLinks;
  }
  const shader = device.createShaderModule({
    code: `
      struct Features { data: array<f32> }
      @group(0) @binding(0) var<storage, read> input: array<f32>;
      @group(0) @binding(1) var<storage, read_write> output: array<f32>;
      @compute @workgroup_size(64)
      fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
        let i = gid.x;
        if (i >= arrayLength(&output)) { return; }
        let o = i * 5u;
        var score: f32 = 0.0;
        score += min(input[o] * 12.0, 36.0);
        score += min(input[o+1u] * 5.0, 20.0);
        score += min(input[o+2u] * 15.0, 30.0);
        if (input[o+3u] > 0.5) { score += 20.0; }
        score += min(input[o+4u] * 8.0, 16.0);
        output[i] = min(score, 100.0);
      }
    `,
  });
  const inputBuf = device.createBuffer({
    size: data.byteLength,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
  });
  const outputBuf = device.createBuffer({
    size: n * 4,
    usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
  });
  const readBuf = device.createBuffer({ size: n * 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(inputBuf, 0, data);
  const bindLayout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: "read-only-storage" } },
      { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: "storage" } },
    ],
  });
  const pipeline = device.createComputePipeline({
    layout: device.createPipelineLayout({ bindGroupLayouts: [bindLayout] }),
    compute: { module: shader, entryPoint: "main" },
  });
  const bindGroup = device.createBindGroup({
    layout: bindLayout,
    entries: [
      { binding: 0, resource: { buffer: inputBuf } },
      { binding: 1, resource: { buffer: outputBuf } },
    ],
  });
  const enc = device.createCommandEncoder();
  const pass = enc.beginComputePass();
  pass.setPipeline(pipeline);
  pass.setBindGroup(0, bindGroup);
  pass.dispatchWorkgroups(Math.ceil(n / 64));
  pass.end();
  enc.copyBufferToBuffer(outputBuf, 0, readBuf, 0, n * 4);
  device.queue.submit([enc.finish()]);
  await readBuf.mapAsync(GPUMapMode.READ);
  const out = new Float32Array(readBuf.getMappedRange().slice(0));
  readBuf.unmap();
  device.destroy();
  return Array.from(out);
}

export function featuresFromEnrichment(enrichment: Record<string, unknown>): IntentFeatures {
  return {
    intentPhrases: ((enrichment.loan_intent_phrases as string[]) || []).length,
    financingKeywords: ((enrichment.financing_keywords as string[]) || []).length,
    intentPaths: ((enrichment.loan_intent_paths_found as string[]) || []).length,
    hasLoanForm: enrichment.has_loan_form ? 1 : 0,
    applyLinks: Number(enrichment.apply_link_count) || 0,
  };
}
