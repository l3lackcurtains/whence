import type { VerifyRequest, VerifyResponse } from './messages';
import init, { schema_version, verify, verify_article } from './pkg/whence_wasm.js';
import { SCHEMA_VERSION, type VerificationReport } from './report';

// Parsing untrusted files happens here, off the UI thread.
const ready = init().then(() => {
  if (schema_version() !== SCHEMA_VERSION) {
    throw new Error(`report schema mismatch: wasm ${schema_version()}, app ${SCHEMA_VERSION}`);
  }
});

self.onmessage = async (event: MessageEvent<VerifyRequest>) => {
  const request = event.data;
  let response: VerifyResponse;
  try {
    await ready;
    const json =
      request.kind === 'media'
        ? verify(new Uint8Array(request.bytes), request.mime, request.trust ?? undefined)
        : verify_article(request.html, new Uint8Array(request.manifest), request.url ?? undefined, request.trust ?? undefined);
    const report = JSON.parse(json) as VerificationReport;
    response = { id: request.id, ok: true, report };
  } catch (err) {
    response = {
      id: request.id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
  self.postMessage(response);
};
