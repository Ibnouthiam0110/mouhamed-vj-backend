import { AppDataSource } from "../data-source";

// A concert stays "upcoming" in the agenda until twelve hours after it started.
export const PAST_AFTER_HOURS = 12;

export const isOver = (date: Date) => date.getTime() < Date.now() - PAST_AFTER_HOURS * 60 * 60 * 1000;

export const markPastConcerts = async () => {
  // For UPDATE statements TypeORM returns [rows, affectedCount].
  const [, updated] = await AppDataSource.query(
    `UPDATE concerts SET status = 'past', "updatedAt" = NOW()
      WHERE status <> 'past' AND date < NOW() - make_interval(hours => $1)`,
    [PAST_AFTER_HOURS]
  );
  return Number(updated) || 0;
};
