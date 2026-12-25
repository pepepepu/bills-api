import { z } from "zod";

const isCalendarDay = (value: string) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
};

export const calendarDay = z
  .string()
  .regex(/^20\d{2}-\d{2}-\d{2}$/)
  .refine(isCalendarDay);
