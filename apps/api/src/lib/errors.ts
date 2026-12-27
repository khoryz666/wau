/**
 * Errors that map to HTTP responses.
 *
 * Intent: services throw these with a student-readable message (UX-07); the app turns them into
 * JSON responses. Anything else is a bug and becomes a generic 500 without leaking details.
 */
export class HttpError extends Error {
  constructor(
    readonly status: 400 | 401 | 402 | 403 | 404 | 409 | 413 | 415 | 422 | 429 | 502,
    message: string,
    readonly code = "error",
  ) {
    super(message);
  }
}

export const badRequest = (msg: string) => new HttpError(400, msg, "bad_request");
export const unauthorized = () => new HttpError(401, "Please sign in again.", "unauthorized");
export const notFound = (what = "That item") =>
  new HttpError(404, `${what} was not found.`, "not_found");
export const outOfCredits = (msg: string) => new HttpError(402, msg, "out_of_credits");
