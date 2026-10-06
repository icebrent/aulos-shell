export function readSetting(key: string): string | null {
  try {
    return localStorage.getItem(`aulos:${key}`);
  } catch {
    return null;
  }
}
export function writeSetting(key: string, value: string | null) {
  try {
    if (value === null) localStorage.removeItem(`aulos:${key}`);
    else localStorage.setItem(`aulos:${key}`, value);
  } catch {
    /* In-memory use remains available in restricted hosts. */
  }
}
