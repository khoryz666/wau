/**
 * Share one running piece of work between identical requests.
 *
 * Intent: a double tap, a retry or a script must not mark an exam twice or pay the AI twice for the
 * same thing. Callers with the same key get the promise that is already running.
 * shortcut: in-memory, so it covers one server process; behind several, use a database lock.
 */
export function once<T>(
  running: Map<string, Promise<T>>,
  key: string,
  start: () => Promise<T>,
): Promise<T> {
  let work = running.get(key);
  if (!work) {
    work = start().finally(() => running.delete(key));
    running.set(key, work);
  }
  return work;
}
