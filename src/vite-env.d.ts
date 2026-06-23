/// <reference types="vite/client" />

interface GPU {
  requestAdapter(): Promise<GPUAdapter | null>;
}
interface GPUAdapter {
  requestDevice(): Promise<GPUDevice>;
}
interface GPUDevice {
  createBuffer(desc: { size: number; usage: number }): GPUBuffer;
  createShaderModule(desc: { code: string }): GPUShaderModule;
  createBindGroupLayout(desc: { entries: unknown[] }): GPUBindGroupLayout;
  createComputePipeline(desc: { layout: GPUPipelineLayout; compute: { module: GPUShaderModule; entryPoint: string } }): GPUComputePipeline;
  createBindGroup(desc: { layout: GPUBindGroupLayout; entries: unknown[] }): GPUBindGroup;
  createPipelineLayout(desc: { bindGroupLayouts: GPUBindGroupLayout[] }): GPUPipelineLayout;
  createCommandEncoder(): GPUCommandEncoder;
  queue: GPUQueue;
  destroy(): void;
}
interface GPUQueue {
  writeBuffer(buffer: GPUBuffer, offset: number, data: ArrayBufferView): void;
  submit(commands: GPUCommandBuffer[]): void;
}
interface GPUBuffer {
  mapAsync(mode: number): Promise<void>;
  getMappedRange(): ArrayBuffer;
  unmap(): void;
}
interface GPUCommandEncoder {
  beginComputePass(): GPUComputePassEncoder;
  copyBufferToBuffer(src: GPUBuffer, srcOffset: number, dst: GPUBuffer, dstOffset: number, size: number): void;
  finish(): GPUCommandBuffer;
}
interface GPUComputePassEncoder {
  setPipeline(pipeline: GPUComputePipeline): void;
  setBindGroup(index: number, group: GPUBindGroup): void;
  dispatchWorkgroups(x: number): void;
  end(): void;
}
interface Navigator {
  gpu?: GPU;
}
declare const GPUBufferUsage: {
  STORAGE: number;
  COPY_DST: number;
  COPY_SRC: number;
  MAP_READ: number;
};
declare const GPUShaderStage: { COMPUTE: number };
declare const GPUMapMode: { READ: number };
