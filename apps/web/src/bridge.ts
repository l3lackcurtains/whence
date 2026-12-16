import type { VerifyRequest, VerifyResponse } from "./messages";
import type { VerificationReport } from "./report";

type Pending = {
  resolve: (report: VerificationReport) => void;
  reject: (err: Error) => void;
};

/** Talks to the verification worker: one request in flight per id. */
export class Verifier {
  private worker: Worker | null = null;
  private next = 1;
  private pending = new Map<number, Pending>();

  verify(bytes: ArrayBuffer, mime: string, trust: string | null): Promise<VerificationReport> {
    return this.send((id) => ({ id, kind: 'media', bytes, mime, trust }), [bytes]);
  }

  verifyArticle(
    html: string,
    manifest: ArrayBuffer,
    url: string | null,
    trust: string | null,
  ): Promise<VerificationReport> {
    return this.send((id) => ({ id, kind: 'article', html, manifest, url, trust }), [manifest]);
  }

  private send(
    build: (id: number) => VerifyRequest,
    transfer: Transferable[],
  ): Promise<VerificationReport> {
    const worker = this.start();
    const id = this.next++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      worker.postMessage(build(id), transfer);
    });
  }

  terminate(): void {
    this.failAll(new Error("verifier stopped"));
    this.worker?.terminate();
    this.worker = null;
  }

  private start(): Worker {
    if (this.worker) return this.worker;
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event: MessageEvent<VerifyResponse>) => {
      const reply = event.data;
      const entry = this.pending.get(reply.id);
      if (!entry) return;
      this.pending.delete(reply.id);
      if (reply.ok) entry.resolve(reply.report);
      else entry.reject(new Error(reply.error));
    };
    // A crashed worker must not leave callers waiting, and must not be reused.
    worker.onerror = (event) => {
      this.failAll(new Error(event.message || "verifier crashed"));
      worker.terminate();
      if (this.worker === worker) this.worker = null;
    };
    this.worker = worker;
    return worker;
  }

  private failAll(err: Error): void {
    for (const entry of this.pending.values()) entry.reject(err);
    this.pending.clear();
  }
}
