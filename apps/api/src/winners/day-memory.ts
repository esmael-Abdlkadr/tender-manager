const dayMs = 24 * 3_600_000;

export class DayMemory<T> {
  private readonly remembered = new Map<string, { until: number; value: T }>();

  async read(key: string, find: () => Promise<T>): Promise<T> {
    const known = this.remembered.get(key);
    if (known && known.until > Date.now()) {
      return known.value;
    }
    const value = await find();
    this.remembered.set(key, { until: Date.now() + dayMs, value });
    return value;
  }
}
