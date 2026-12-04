const fail = () => {
  throw new Error("Fixture must not invoke writes or cleanup");
};

export function notifyWarning(): void {
  fail();
}

export function notifyError(): void {
  fail();
}

export function notifySuccess(): void {
  fail();
}

export function notifyInfo(): void {
  fail();
}

export function notifyValidation(): void {
  fail();
}

export function notifyAuthError(): void {
  fail();
}

export function dismissAuthError(): void {
  /* no-op */
}

export function dismissNotifications(): void {
  /* no-op */
}

export function notifyAsync<T>(promise: Promise<T>): Promise<T> {
  return promise;
}
