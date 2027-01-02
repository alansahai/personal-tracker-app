/**
 * Builds a clean, collision-free named category with case-insensitive duplicate
 * detection and URL-safe slug ID generation.
 */
export function createNamedCategory<
  T extends { id: string; name: string },
>(
  name: string,
  existingCategories: T[],
  fallbackSlug: string,
  buildExtra: () => Omit<T, "id" | "name">
): { category: T; isDuplicate: boolean } | null {
  const clean = name.trim().slice(0, 50);
  if (!clean) return null;

  const existing = existingCategories.find(
    (c) => c.name.trim().toLowerCase() === clean.toLowerCase()
  );
  if (existing) {
    return {
      category: { ...existing },
      isDuplicate: true,
    };
  }

  const slugBase = clean
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 32);
  const baseId = slugBase || fallbackSlug;
  const takenIds = new Set(existingCategories.map((c) => c.id));
  let id = baseId;
  let suffix = 2;
  while (takenIds.has(id)) {
    id = `${baseId}-${suffix++}`;
  }

  return {
    category: {
      id,
      name: clean,
      ...buildExtra(),
    } as T,
    isDuplicate: false,
  };
}
