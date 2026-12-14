"use client";

import { useState } from "react";

/**
 * مفتاح ثابت لهالشاشة: نفس المفتاح لكل إعادة، فالسيرفر ما بيحفظ مرتين (`once` بـ `src/lib/submission.ts`).
 * فورم بيضل مفتوح بعد الحفظ (متل التالف) لازم ينادي `renew()` بعد النجاح، وإلا الحفظ الجاي برجّع القديم.
 */
export function useSubmitKey(): { key: string; renew: () => void } {
  const [key, setKey] = useState(() => crypto.randomUUID());
  return { key, renew: () => setKey(crypto.randomUUID()) };
}
