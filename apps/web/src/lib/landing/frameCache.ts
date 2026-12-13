export interface ClosableFrameResource {
  readonly width: number;
  readonly height: number;
  close?: () => void;
}

export class BoundedFrameCache<T extends ClosableFrameResource> {
  private readonly maxEntries: number;
  private readonly store = new Map<number, T>();

  constructor(maxEntries: number) {
    this.maxEntries = Math.max(2, Math.floor(maxEntries));
  }

  get size(): number {
    return this.store.size;
  }

  get capacity(): number {
    return this.maxEntries;
  }

  has(frameNumber: number): boolean {
    return this.store.has(frameNumber);
  }

  get(frameNumber: number): T | undefined {
    const existing = this.store.get(frameNumber);
    if (existing === undefined) return undefined;
    // Promote to most-recently-used
    this.store.delete(frameNumber);
    this.store.set(frameNumber, existing);
    return existing;
  }

  peek(frameNumber: number): T | undefined {
    return this.store.get(frameNumber);
  }

  set(
    frameNumber: number,
    resource: T,
    options?: { readonly protectedFrame?: number | undefined },
  ): void {
    const previous = this.store.get(frameNumber);
    if (previous !== undefined && previous !== resource) {
      this.releaseResource(previous);
      this.store.delete(frameNumber);
    } else if (previous === resource) {
      this.store.delete(frameNumber);
    }

    this.store.set(frameNumber, resource);

    while (this.store.size > this.maxEntries) {
      let candidateKey: number | undefined;
      for (const key of this.store.keys()) {
        if (key === frameNumber) continue;
        if (
          options?.protectedFrame !== undefined &&
          key === options.protectedFrame
        ) {
          continue;
        }
        candidateKey = key;
        break;
      }
      if (candidateKey === undefined) break;
      const evicted = this.store.get(candidateKey);
      this.store.delete(candidateKey);
      if (evicted !== undefined) {
        this.releaseResource(evicted);
      }
    }
  }

  clear(options?: { readonly retainFrame?: number | undefined }): void {
    const retainedKey = options?.retainFrame;
    const retainedVal =
      retainedKey !== undefined ? this.store.get(retainedKey) : undefined;

    for (const [key, value] of this.store.entries()) {
      if (retainedKey !== undefined && key === retainedKey) continue;
      this.releaseResource(value);
    }

    this.store.clear();
    if (retainedKey !== undefined && retainedVal !== undefined) {
      this.store.set(retainedKey, retainedVal);
    }
  }

  private releaseResource(resource: T): void {
    try {
      resource.close?.();
    } catch {
      /* Ignore already-closed bitmap errors */
    }
  }
}
