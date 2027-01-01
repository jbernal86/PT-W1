/** Wait for an answer, but never for ever: Stop and the time limit end the wait even if the request ignores them. */
export function untilStopped<T>(request: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const stopped = () => reject(new Error('stopped'));
    if (signal.aborted) stopped();
    else signal.addEventListener('abort', stopped, { once: true });
    request.then(resolve, reject).finally(() => signal.removeEventListener('abort', stopped));
  });
}
