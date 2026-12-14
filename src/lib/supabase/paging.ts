/**
 * كل الصفوف مش أول 1000 بس (PostgREST `max_rows = 1000`، وكان بيقص التقارير بصمت).
 * `page(from, to)` لازم يكون مرتّب ترتيب ثابت (مثلاً `order("id")`) مشان الصفحات ما تتداخل.
 */
export async function fetchAll<T>(
  page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
  label: string,
  size = 1000,
): Promise<T[]> {
  const all: T[] = [];
  for (let start = 0; ; start += size) {
    const { data, error } = await page(start, start + size - 1);
    if (error) throw new Error(`Could not load ${label}: ${error.message}`);
    all.push(...(data ?? []));
    if (!data || data.length < size) return all;
  }
}
