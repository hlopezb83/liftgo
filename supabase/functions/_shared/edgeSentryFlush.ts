export const SYNC_FLUSH_MS = 250;
export const SYNC_BUDGET_MS = 500;
export const WAIT_UNTIL_FLUSH_MS = 2000;
export const WAIT_UNTIL_BUDGET_MS = 2500;

export async function settleWithinBudget(
  work: () => PromiseLike<unknown>,
  budgetMs = SYNC_BUDGET_MS,
): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.resolve().then(work).catch(() => undefined),
      new Promise<void>((done) => {
        timer = setTimeout(done, budgetMs);
      }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

export async function flushEdgeClient(
  activeClient: { flush(timeout?: number): PromiseLike<unknown> },
  waitUntil?: (promise: Promise<unknown>) => void,
): Promise<void> {
  if (waitUntil) {
    let resolveDeferred!: () => void;
    const deferred = new Promise<void>((resolve) => {
      resolveDeferred = resolve;
    });
    let handedOff = false;
    try {
      waitUntil(deferred);
      handedOff = true;
    } catch {
      /* Si el host rechaza waitUntil, usar la alternativa acotada. */
    }
    if (handedOff) {
      void settleWithinBudget(
        () => activeClient.flush(WAIT_UNTIL_FLUSH_MS),
        WAIT_UNTIL_BUDGET_MS,
      ).finally(resolveDeferred);
      return;
    }
    resolveDeferred();
  }
  await settleWithinBudget(
    () => activeClient.flush(SYNC_FLUSH_MS),
    SYNC_BUDGET_MS,
  ).catch(() => undefined);
}
