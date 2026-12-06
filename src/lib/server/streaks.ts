const CAMPUS_TIME_ZONE = "Asia/Kolkata";

export function getCampusDayKey(date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: CAMPUS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const value = (type: string) => parts.find((part) => part.type === type)?.value;
  return `${value("year")}-${value("month")}-${value("day")}`;
}

export function isPreviousCampusDay(previousDay: string, today: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(previousDay)) return false;
  const nextDate = new Date(`${previousDay}T00:00:00.000Z`);
  nextDate.setUTCDate(nextDate.getUTCDate() + 1);
  return nextDate.toISOString().slice(0, 10) === today;
}

export function hasCurrentSharedStreak(lastSharedDay: string, today: string) {
  return (
    lastSharedDay === today || isPreviousCampusDay(lastSharedDay, today)
  );
}

export function updateSharedStreakForMessage(
  conversation: Record<string, unknown>,
  senderUid: string,
  recipientUid: string,
  today: string
) {
  const storedDays = conversation.lastMessageDayByUid;
  const lastMessageDayByUid: Record<string, string> =
    storedDays && typeof storedDays === "object"
      ? { ...(storedDays as Record<string, string>) }
      : {};

  lastMessageDayByUid[senderUid] = today;
  const bothCheckedIn = lastMessageDayByUid[recipientUid] === today;
  let sharedStreakDays = Math.max(0, Number(conversation.sharedStreakDays) || 0);
  let sharedStreakLastDay =
    typeof conversation.sharedStreakLastDay === "string"
      ? conversation.sharedStreakLastDay
      : "";

  if (bothCheckedIn && sharedStreakLastDay !== today) {
    sharedStreakDays = isPreviousCampusDay(sharedStreakLastDay, today)
      ? sharedStreakDays + 1
      : 1;
    sharedStreakLastDay = today;
  }

  return {
    lastMessageDayByUid,
    sharedStreakDays,
    sharedStreakLastDay,
  };
}
