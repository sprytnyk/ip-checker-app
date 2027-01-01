const MAX_ENTRIES = 20;

export function readHistory(read: () => string | null): string[] {
  try {
    const parsed: unknown = JSON.parse(read() ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

export function createHistory(initial: string[], save: (items: string[]) => void) {
  let items = initial;

  function update(next: string[]) {
    items = next;
    save(items);
  }

  return {
    add: (ip: string) => update([ip, ...items.filter((item) => item !== ip)].slice(0, MAX_ENTRIES)),
    remove: (ip: string) => update(items.filter((item) => item !== ip)),
    clear: () => update([]),
  };
}
