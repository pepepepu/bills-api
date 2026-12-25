import { z } from "zod";

export const monthKey = z.string().regex(/^20\d{2}-(0[1-9]|1[0-2])$/);
