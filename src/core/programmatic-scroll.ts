export class ProgrammaticScrollGuard<Key extends object> {
  private readonly expectedPositions = new WeakMap<Key, number>();

  mark(key: Key, expectedPosition: number): void {
    this.expectedPositions.set(key, expectedPosition);
  }

  clear(key: Key): void {
    this.expectedPositions.delete(key);
  }

  consume(key: Key, actualPosition: number): boolean {
    const expectedPosition = this.expectedPositions.get(key);
    if (expectedPosition === undefined) {
      return false;
    }

    this.expectedPositions.delete(key);
    return Math.abs(expectedPosition - actualPosition) < 0.5;
  }
}
