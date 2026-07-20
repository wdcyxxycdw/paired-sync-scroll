export class ProgrammaticScrollGuard<Key extends object> {
  private readonly markedAt = new WeakMap<Key, number>();

  constructor(
    private readonly now: () => number = () => Date.now(),
    private readonly timeoutMs = 200
  ) {}

  mark(key: Key): void {
    this.markedAt.set(key, this.now());
  }

  clear(key: Key): void {
    this.markedAt.delete(key);
  }

  consume(key: Key): boolean {
    const markedAt = this.markedAt.get(key);
    if (markedAt === undefined) {
      return false;
    }
    if (this.now() - markedAt <= this.timeoutMs) {
      return true;
    }
    this.markedAt.delete(key);
    return false;
  }
}
