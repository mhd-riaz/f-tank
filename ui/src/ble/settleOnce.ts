/**
 * A promise that can be resolved/rejected at most once from arbitrary call
 * sites (e.g. a BLE notification listener AND a write-failure handler racing
 * to finish the same logical operation). Extra calls after the first are
 * silently ignored instead of throwing.
 */
export interface SettleOnce<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: Error) => void;
  isSettled: () => boolean;
}

export function createSettleOnce<T>(): SettleOnce<T> {
  let settled = false;
  let resolveFn!: (value: T) => void;
  let rejectFn!: (error: Error) => void;
  const promise = new Promise<T>((resolve, reject) => {
    resolveFn = resolve;
    rejectFn = reject;
  });
  return {
    promise,
    resolve: (value) => {
      if (!settled) {
        settled = true;
        resolveFn(value);
      }
    },
    reject: (error) => {
      if (!settled) {
        settled = true;
        rejectFn(error);
      }
    },
    isSettled: () => settled,
  };
}
