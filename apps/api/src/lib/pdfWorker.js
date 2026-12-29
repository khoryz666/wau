// @ts-check
/**
 * Worker thread that reads the text of one PDF, started by pdf.ts.
 *
 * Intent: plain JavaScript, because Node starts this file itself and must find the same name in
 * src/ (dev, tests) and in dist/ (production).
 */
import { parentPort, workerData } from "node:worker_threads";
import { extractText, getDocumentProxy } from "unpdf";

const { totalPages, text } = await extractText(await getDocumentProxy(workerData), {
  mergePages: true,
});
parentPort?.postMessage({ totalPages, text });
