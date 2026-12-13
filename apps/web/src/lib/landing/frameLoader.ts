import { BoundedFrameCache, type ClosableFrameResource } from './frameCache.ts';
import { resolveFrameUrl } from './scrollMapping.ts';
import { TOTAL_FRAME_COUNT } from './storyChapters.ts';

export type DecodedFrame = ClosableFrameResource & {
  readonly source?: CanvasImageSource | undefined;
};

export type FrameDecoder = (
  frameNumber: number,
  signal: AbortSignal,
) => Promise<DecodedFrame>;

export function createBrowserFrameDecoder(options?: {
  readonly mobile?: boolean | undefined;
  readonly baseUrl?: string | undefined;
}): FrameDecoder {
  return async (frameNumber, signal) => {
    if (signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }
    const url = `${resolveFrameUrl(frameNumber, options)}?v=4k`;

    const img = new Image();
    img.decoding = 'async';

    await new Promise<void>((resolve, reject) => {
      const onAbort = () => {
        img.src = '';
        reject(new DOMException('Aborted', 'AbortError'));
      };
      signal.addEventListener('abort', onAbort, { once: true });

      img.onload = () => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      };
      img.onerror = () => {
        signal.removeEventListener('abort', onAbort);
        reject(new Error(`Failed to load frame ${frameNumber}`));
      };
      img.src = url;
    });

    if (typeof img.decode === 'function') {
      try {
        await img.decode();
      } catch {
        /* onload already succeeded; proceed with decoded image */
      }
    }

    if (signal.aborted) {
      throw new DOMException('Aborted', 'AbortError');
    }

    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(img);
      if (signal.aborted) {
        bitmap.close();
        throw new DOMException('Aborted', 'AbortError');
      }
      return {
        width: bitmap.width,
        height: bitmap.height,
        source: bitmap,
        close: () => bitmap.close(),
      };
    }

    return {
      width: img.naturalWidth || 1920,
      height: img.naturalHeight || 1080,
      source: img,
      close: () => {
        img.src = '';
      },
    };
  };
}

export function selectDisplayableFrame(params: {
  readonly requestedFrame: number;
  readonly displayedFrame: number | null;
  readonly hasFrame: (frameNumber: number) => boolean;
}): number | null {
  const { requestedFrame, displayedFrame, hasFrame } = params;
  if (hasFrame(requestedFrame)) {
    return requestedFrame;
  }
  if (displayedFrame !== null && hasFrame(displayedFrame)) {
    return displayedFrame;
  }
  return null;
}

export function buildPriorityWindow(params: {
  readonly targetFrame: number;
  readonly direction: 1 | -1;
  readonly windowRadius: number;
  readonly maxFrame?: number | undefined;
}): number[] {
  const maxFrame = params.maxFrame ?? TOTAL_FRAME_COUNT;
  const target = Math.max(
    1,
    Math.min(maxFrame, Math.round(params.targetFrame)),
  );
  const result: number[] = [target];
  const seen = new Set<number>([target]);

  for (let step = 1; step <= params.windowRadius; step += 1) {
    const forward = target + step * params.direction;
    const backward = target - step * params.direction;

    if (forward >= 1 && forward <= maxFrame && !seen.has(forward)) {
      seen.add(forward);
      result.push(forward);
    }
    if (
      step <= Math.ceil(params.windowRadius * 0.5) &&
      backward >= 1 &&
      backward <= maxFrame &&
      !seen.has(backward)
    ) {
      seen.add(backward);
      result.push(backward);
    }
  }

  return result;
}

interface PendingQueueEntry {
  readonly frameNumber: number;
  readonly priority: number;
  readonly resolve: (frame: DecodedFrame | null) => void;
}

export class FrameSequenceLoader {
  private readonly cache: BoundedFrameCache<DecodedFrame>;
  private readonly maxConcurrency: number;
  private readonly decodeFrame: FrameDecoder;
  private readonly inFlight = new Map<
    number,
    {
      promise: Promise<DecodedFrame | null>;
      controller: AbortController;
    }
  >();
  private readonly queue: PendingQueueEntry[] = [];
  private activeCount = 0;
  private disposed = false;
  private protectedFrame: number | undefined;
  private onFrameAvailable: ((frameNumber: number) => void) | undefined;

  constructor(options: {
    readonly cacheSize: number;
    readonly maxConcurrency?: number | undefined;
    readonly decodeFrame: FrameDecoder;
    readonly onFrameAvailable?: ((frameNumber: number) => void) | undefined;
  }) {
    this.cache = new BoundedFrameCache<DecodedFrame>(options.cacheSize);
    this.maxConcurrency = Math.max(1, Math.min(6, options.maxConcurrency ?? 4));
    this.decodeFrame = options.decodeFrame;
    this.onFrameAvailable = options.onFrameAvailable;
  }

  setProtectedFrame(frameNumber: number | undefined): void {
    this.protectedFrame = frameNumber;
  }

  getCachedFrame(frameNumber: number): DecodedFrame | undefined {
    return this.cache.get(frameNumber);
  }

  hasCachedFrame(frameNumber: number): boolean {
    return this.cache.has(frameNumber);
  }

  get cachedCount(): number {
    return this.cache.size;
  }

  loadFrame(frameNumber: number, priority = 0): Promise<DecodedFrame | null> {
    if (this.disposed) return Promise.resolve(null);
    const clamped = Math.max(
      1,
      Math.min(TOTAL_FRAME_COUNT, Math.round(frameNumber)),
    );

    const cached = this.cache.get(clamped);
    if (cached !== undefined) {
      return Promise.resolve(cached);
    }

    const existingInFlight = this.inFlight.get(clamped);
    if (existingInFlight !== undefined) {
      return existingInFlight.promise;
    }

    // Check if already queued; update priority if higher
    const queuedIdx = this.queue.findIndex((q) => q.frameNumber === clamped);
    if (queuedIdx !== -1) {
      const existingQueued = this.queue[queuedIdx]!;
      if (priority < existingQueued.priority) {
        this.queue[queuedIdx] = { ...existingQueued, priority };
        this.sortQueue();
      }
      return this.inFlight.get(clamped)!.promise;
    }

    const controller = new AbortController();
    let resolver!: (frame: DecodedFrame | null) => void;
    const promise = new Promise<DecodedFrame | null>((res) => {
      resolver = res;
    });

    this.inFlight.set(clamped, { promise, controller });
    this.queue.push({
      frameNumber: clamped,
      priority,
      resolve: resolver,
    });
    this.sortQueue();
    this.pumpQueue();

    return promise;
  }

  requestWindow(params: {
    readonly targetFrame: number;
    readonly direction: 1 | -1;
    readonly windowRadius?: number | undefined;
  }): void {
    if (this.disposed) return;
    const radius =
      params.windowRadius ??
      Math.max(2, Math.min(6, Math.floor((this.cache.capacity - 2) / 1.5)));
    const desired = buildPriorityWindow({
      targetFrame: params.targetFrame,
      direction: params.direction,
      windowRadius: radius,
    });
    const desiredSet = new Set<number>(desired);

    // Cancel queued (not yet started) requests outside the new active window
    for (let i = this.queue.length - 1; i >= 0; i -= 1) {
      const entry = this.queue[i]!;
      if (!desiredSet.has(entry.frameNumber)) {
        this.queue.splice(i, 1);
        const inflight = this.inFlight.get(entry.frameNumber);
        inflight?.controller.abort();
        this.inFlight.delete(entry.frameNumber);
        entry.resolve(null);
      }
    }

    desired.forEach((frame, index) => {
      void this.loadFrame(frame, index);
    });
  }

  pauseAndTrim(retainFrame?: number): void {
    for (const entry of this.queue.splice(0, this.queue.length)) {
      const inflight = this.inFlight.get(entry.frameNumber);
      inflight?.controller.abort();
      this.inFlight.delete(entry.frameNumber);
      entry.resolve(null);
    }
    this.cache.clear({ retainFrame });
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const entry of this.queue.splice(0, this.queue.length)) {
      entry.resolve(null);
    }
    for (const item of this.inFlight.values()) {
      item.controller.abort();
    }
    this.inFlight.clear();
    this.cache.clear();
  }

  private sortQueue(): void {
    this.queue.sort((a, b) => a.priority - b.priority);
  }

  private pumpQueue(): void {
    if (this.disposed) return;
    while (this.activeCount < this.maxConcurrency && this.queue.length > 0) {
      const next = this.queue.shift()!;
      const record = this.inFlight.get(next.frameNumber);
      if (!record || record.controller.signal.aborted) {
        this.inFlight.delete(next.frameNumber);
        next.resolve(null);
        continue;
      }

      this.activeCount += 1;
      void this.executeDecode(next, record.controller.signal);
    }
  }

  private async executeDecode(
    entry: PendingQueueEntry,
    signal: AbortSignal,
  ): Promise<void> {
    try {
      const decoded = await this.decodeFrame(entry.frameNumber, signal);
      if (this.disposed || signal.aborted) {
        decoded.close?.();
        entry.resolve(null);
        return;
      }
      this.cache.set(entry.frameNumber, decoded, {
        protectedFrame: this.protectedFrame,
      });
      entry.resolve(decoded);
      this.onFrameAvailable?.(entry.frameNumber);
    } catch {
      entry.resolve(null);
    } finally {
      this.inFlight.delete(entry.frameNumber);
      this.activeCount = Math.max(0, this.activeCount - 1);
      this.pumpQueue();
    }
  }
}
