// المرحلة 2.7: الأدوات كانت تتجاهل أخطاء قاعدة البيانات (data = null)، فالمساعد كان يقول "ما في"
// والحقيقة "ما قدرت أجيب". هون بنسجّل كل خطأ بيرجع من أي استعلام، وبنحطه بنتيجة الأداة.

/** نسخة من الـ client بتسجّل `error` من كل استعلام بـ `errors`. */
export function trackErrors<T extends object>(db: T, errors: string[]): T {
  const wrap = <O extends object>(obj: O): O =>
    new Proxy(obj, {
      get(target, prop) {
        const value = Reflect.get(target, prop, target);
        if (typeof value !== "function") return value;
        if (prop === "then") {
          return (onFulfilled?: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
            value.call(
              target,
              (result: unknown) => {
                const error = (result as { error?: { message?: string } } | null)?.error;
                if (error) errors.push(error.message ?? "error");
                return onFulfilled ? onFulfilled(result) : result;
              },
              onRejected,
            );
        }
        return (...args: unknown[]) => {
          const out = value.apply(target, args);
          return out !== null && typeof out === "object" ? wrap(out) : out;
        };
      },
    });
  return wrap(db);
}

const UNAVAILABLE = "ما قدرت أجيب البيانات من البرنامج هلا";

/** نتيجة الأداة مع تنبيه إذا صار خطأ، أو بدل النتيجة إذا الأداة نفسها وقعت. */
export async function guardedRun(errors: string[], run: () => Promise<string>): Promise<string> {
  const before = errors.length;
  try {
    const result = await run();
    if (errors.length === before) return result;
    return JSON.stringify({
      warning: `${UNAVAILABLE}: جزء من البيانات ما وصل، فالنتيجة ممكن تكون ناقصة`,
      result: JSON.parse(result) as unknown,
    });
  } catch {
    return JSON.stringify({ error: UNAVAILABLE });
  }
}
