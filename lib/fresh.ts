/** Share one answer between visitors for a minute, and never serve an older one. */
export function fresh<A extends unknown[], T>(load: (...args: A) => Promise<T>, ms = 60_000) {
  const kept = new Map<string, { at: number; answer: Promise<T> }>();
  return (...args: A): Promise<T> => {
    const key = JSON.stringify(args);
    const last = kept.get(key);
    if (last && Date.now() - last.at < ms) return last.answer;
    const answer = load(...args);
    kept.set(key, { at: Date.now(), answer });
    answer.catch(() => kept.delete(key));
    return answer;
  };
}
