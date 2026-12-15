import { z } from "zod";

const month = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

/** ?months=2026-10,2026-11,... (até 13 meses, sem repetir). */
export const monthFlowQuerySchema = z.object({
  months: z
    .string()
    .transform((value) => [
      ...new Set(
        value
          .split(",")
          .map((m) => m.trim())
          .filter(Boolean),
      ),
    ])
    .pipe(z.array(month).min(1).max(13)),
});
