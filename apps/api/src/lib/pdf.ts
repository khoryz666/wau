/**
 * Reads the text of a PDF in a worker thread.
 *
 * Intent: a 1 MB PDF can unpack to gigabytes and keep the parser busy for minutes. In its own thread
 * it cannot block other students, and it is stopped when it uses too much memory or time.
 */
import { Worker } from "node:worker_threads";
import { HttpError } from "./errors.js";

/** A 1,500-page, 16 MB PDF was measured to need about 400 MB. */
const MAX_MEMORY_BYTES = 512 * 1024 * 1024;
const TIMEOUT_MS = 60_000;
const CHECK_MS = 50;

export function readPdf(bytes: Uint8Array): Promise<{ totalPages: number; text: string }> {
  const worker = new Worker(new URL("./pdfWorker.js", import.meta.url), { workerData: bytes });
  let memoryCheck: NodeJS.Timeout | undefined;
  let timeout: NodeJS.Timeout | undefined;
  return new Promise<{ totalPages: number; text: string }>((resolve, reject) => {
    const tooHeavy = () =>
      reject(
        new HttpError(
          413,
          "That PDF takes too much work to read. Split it into smaller files.",
          "too_large",
        ),
      );
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", () => reject(new Error("The PDF reader stopped early.")));
    // `resourceLimits` does not count the buffers that PDF streams unpack into, so measure them.
    memoryCheck = setInterval(() => {
      worker.getHeapStatistics().then(
        (m) => {
          if (m.total_heap_size + m.external_memory > MAX_MEMORY_BYTES) tooHeavy();
        },
        () => undefined, // The worker has just finished.
      );
    }, CHECK_MS);
    timeout = setTimeout(tooHeavy, TIMEOUT_MS);
  }).finally(() => {
    clearInterval(memoryCheck);
    clearTimeout(timeout);
    return worker.terminate();
  });
}
