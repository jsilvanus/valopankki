import { describe, it, expect } from 'vitest';
import type { JobSnapshot } from 'fffleet';
import {
  buildImageJobSpec,
  CANONICAL_VARIANTS,
  readFleetResult,
  runFleetImageJob,
  type ImageJobInput,
} from './variantPlan.js';

const input: ImageJobInput = {
  bucket: 'valopankki',
  originalKey: 'org1/assets/a/original.png',
  variantKeys: Object.fromEntries(
    CANONICAL_VARIANTS.map((v) => [v.type, `org1/assets/a/${v.type}.webp`]),
  ),
};

function snapshotFor(overrides: Partial<JobSnapshot> = {}): JobSnapshot {
  return {
    id: 'job-1',
    kind: 'batch',
    type: 'image',
    class: 'default',
    owner: 'valopankki',
    priority: 0,
    labels: {},
    state: 'succeeded',
    workerId: 'w1',
    variant: null,
    createdAt: '',
    startedAt: null,
    finishedAt: null,
    progress: null,
    exitCode: 0,
    error: null,
    stderrTail: null,
    seq: 1,
    outputs: [
      ...CANONICAL_VARIANTS.map((v) => ({
        name: v.type,
        uri: input.variantKeys[v.type] ?? '',
        bytes: 1000,
        width: v.width,
        height: v.height ?? v.width,
        size: 1000,
      })),
      {
        name: 'analysis',
        uri: 'inline:',
        bytes: 10,
        data: { metadata: { width: 800, height: 600 }, dominantColor: { hex: '#0d2c54' } },
      },
    ],
    ...overrides,
  } as JobSnapshot;
}

describe('buildImageJobSpec', () => {
  it('builds one webp operation and one s3 output per canonical variant', () => {
    const spec = buildImageJobSpec(input) as Record<string, unknown> & {
      image: { operations: { name: string; format: string }[]; analysis: string[] };
      outputs: { uri: string }[];
      inputs: unknown[];
      kind: string;
      type: string;
      timeoutMs: number;
    };
    expect(spec.kind).toBe('batch');
    expect(spec.type).toBe('image');
    expect(spec.inputs).toEqual([
      { name: 'source', uri: 's3://valopankki/org1/assets/a/original.png' },
    ]);
    expect(spec.image.operations.map((o: { name: string }) => o.name)).toEqual(
      CANONICAL_VARIANTS.map((v) => v.type),
    );
    expect(spec.image.operations.every((o: { format: string }) => o.format === 'webp')).toBe(true);
    expect(spec.outputs[0].uri).toBe('s3://valopankki/org1/assets/a/thumb_320.webp');
    expect(spec.image.analysis).toEqual(['metadata', 'dominantColor']);
    expect(spec.timeoutMs).toBeGreaterThan(0);
  });
});

describe('readFleetResult', () => {
  it('maps variants, dimensions and dominant colour from the job', () => {
    const result = readFleetResult(snapshotFor(), input);
    expect(result.width).toBe(800);
    expect(result.height).toBe(600);
    expect(result.aspectRatio).toBe(1.33);
    expect(result.dominantColors).toEqual(['#0D2C54']);
    expect(result.variants).toHaveLength(CANONICAL_VARIANTS.length);
    expect(result.variants[0]).toMatchObject({
      type: 'thumb_320',
      s3Key: input.variantKeys.thumb_320,
      bytes: 1000,
    });
  });

  it('throws when the job did not succeed', () => {
    const failed = snapshotFor({
      state: 'failed',
      error: { code: 'INPUT_INVALID', message: 'bad image' },
    });
    expect(() => readFleetResult(failed, input)).toThrow(
      /ended in state failed: INPUT_INVALID bad image/,
    );
  });

  it('throws when a variant output is missing', () => {
    const partial = snapshotFor({ outputs: [] });
    expect(() => readFleetResult(partial, input)).toThrow(/returned no output "thumb_320"/);
  });
});

describe('runFleetImageJob', () => {
  it('submits the spec and maps the finished job', async () => {
    const submitted: unknown[] = [];
    const fleet = {
      submit: async (spec: unknown) => {
        submitted.push(spec);
        return { done: Promise.resolve(snapshotFor()) };
      },
    };
    const result = await runFleetImageJob(fleet as never, input);
    expect(submitted).toHaveLength(1);
    expect(result.variants).toHaveLength(CANONICAL_VARIANTS.length);
  });
});
