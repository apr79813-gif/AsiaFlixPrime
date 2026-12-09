import { computeUserAge } from './ageRatingHelper';

export const SCREEN_TIME_UPDATED_EVENT = 'asiaflix-screen-time-updated';

export type ScreenTimeChartRange = 'today' | 'yesterday' | 'this_week' | 'last_week' | 'monthly';

export interface ScreenTimeBarPoint {
  key: string;
  label: string;
  sublabel?: string;
  minutes: number;
  isToday?: boolean;
  isHoliday?: boolean;
}

export interface ScreenTimeChartData {
  bars: ScreenTimeBarPoint[];
  totalMinutes: number;
  dailyAvgMinutes: number;
}

export interface ScreenTimeStatus {
  todayDateKey: string;
  todaySeconds: number;
  todayMinutes: number;
  dailyLimitMinutes: number;
  ageYears: number | null;
  ageGroupLabel: string;
  isHoliday: boolean;
  holidayName: string | null;
  nextHolidayLabel: string;
  isPassUnlockedToday: boolean;
  passesUsedThisMonth: number;
  passesRemaining: number;
  maxPassesPerMonth: number;
  isLimitReached: boolean;
}

interface StoredScreenTimeData {
  dailySeconds: Record<string, number>;
  hourlySeconds: Record<string, number[]>;
  monthlyPasses: Record<string, { count: number; unlockedDates: string[] }>;
}

const MAX_PASSES_PER_MONTH = 3;

function getStorageKey(userId?: string | null): string {
  const safeId = (userId || 'guest').trim() || 'guest';
  return `asiaflix_screen_time_v1_${safeId}`;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getLocalMonthKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function isUnlimitedWatchHoliday(date: Date = new Date()): boolean {
  const day = date.getDay();
  return day === 0 || day === 3; // Sunday (0) & Wednesday (3)
}

export function getHolidayName(date: Date = new Date()): string | null {
  const day = date.getDay();
  if (day === 0) return 'Sunday Unlimited Holiday';
  if (day === 3) return 'Wednesday Unlimited Holiday';
  return null;
}

export function getNextUnlimitedHolidayLabel(date: Date = new Date()): string {
  const day = date.getDay();
  if (day === 0 || day === 3) return 'Today';
  // Next Wednesday (3) or Sunday (0)
  return day < 3 ? 'Wednesday' : 'Sunday';
}

export function getDailyLimitForDob(dob?: string | null): {
  limitMinutes: number;
  ageYears: number | null;
  ageGroupLabel: string;
} {
  const age = computeUserAge(dob);
  if (age !== null && age < 18) {
    return { limitMinutes: 150, ageYears: age, ageGroupLabel: 'Under 18 (2h 30m/day)' };
  }
  if (age !== null && age >= 18 && age < 24) {
    return { limitMinutes: 210, ageYears: age, ageGroupLabel: '18–23 Years (3h 30m/day)' };
  }
  if (age !== null && age >= 24 && age < 30) {
    return { limitMinutes: 270, ageYears: age, ageGroupLabel: '24–29 Years (4h 30m/day)' };
  }
  if (age !== null && age >= 30) {
    return { limitMinutes: 330, ageYears: age, ageGroupLabel: '30+ Years (5h 30m/day)' };
  }
  // Default when DOB is not entered yet
  return { limitMinutes: 210, ageYears: null, ageGroupLabel: 'Standard (3h 30m/day)' };
}

export function formatMinutesReadable(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes));
  const hrs = Math.floor(safe / 60);
  const mins = safe % 60;
  if (hrs > 0 && mins > 0) return `${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h`;
  return `${mins}m`;
}

function loadScreenTimeData(userId?: string | null): StoredScreenTimeData {
  const empty: StoredScreenTimeData = {
    dailySeconds: {},
    hourlySeconds: {},
    monthlyPasses: {},
  };
  if (typeof window === 'undefined') return empty;
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return empty;
    const parsed = JSON.parse(raw) as Partial<StoredScreenTimeData>;
    return {
      dailySeconds: parsed?.dailySeconds && typeof parsed.dailySeconds === 'object' ? parsed.dailySeconds : {},
      hourlySeconds: parsed?.hourlySeconds && typeof parsed.hourlySeconds === 'object' ? parsed.hourlySeconds : {},
      monthlyPasses: parsed?.monthlyPasses && typeof parsed.monthlyPasses === 'object' ? parsed.monthlyPasses : {},
    };
  } catch {
    return empty;
  }
}

function saveScreenTimeData(userId: string | null | undefined, data: StoredScreenTimeData): void {
  if (typeof window === 'undefined') return;
  try {
    // Prune older than 65 days to keep localStorage lightweight
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 65);
    const cutoffKey = getLocalDateKey(cutoff);

    const prunedDaily: Record<string, number> = {};
    for (const [k, v] of Object.entries(data.dailySeconds)) {
      if (k >= cutoffKey && typeof v === 'number' && v >= 0) {
        prunedDaily[k] = v;
      }
    }

    const prunedHourly: Record<string, number[]> = {};
    for (const [k, v] of Object.entries(data.hourlySeconds)) {
      if (k >= cutoffKey && Array.isArray(v) && v.length === 24) {
        prunedHourly[k] = v;
      }
    }

    localStorage.setItem(
      getStorageKey(userId),
      JSON.stringify({
        dailySeconds: prunedDaily,
        hourlySeconds: prunedHourly,
        monthlyPasses: data.monthlyPasses,
      })
    );
    window.dispatchEvent(new CustomEvent(SCREEN_TIME_UPDATED_EVENT, { detail: { userId } }));
  } catch {
    // ignore storage quota errors
  }
}

export function recordScreenTimeSeconds(userId: string | null | undefined, seconds: number): void {
  if (!Number.isFinite(seconds) || seconds <= 0) return;
  const now = new Date();
  const dateKey = getLocalDateKey(now);
  const hour = now.getHours();
  const store = loadScreenTimeData(userId);

  store.dailySeconds[dateKey] = (store.dailySeconds[dateKey] || 0) + seconds;
  const hourBuckets = Array.isArray(store.hourlySeconds[dateKey]) && store.hourlySeconds[dateKey].length === 24
    ? [...store.hourlySeconds[dateKey]]
    : new Array<number>(24).fill(0);
  hourBuckets[hour] = (hourBuckets[hour] || 0) + seconds;
  store.hourlySeconds[dateKey] = hourBuckets;

  saveScreenTimeData(userId, store);
}

export function getScreenTimeStatus(
  userId?: string | null,
  dob?: string | null,
  now: Date = new Date()
): ScreenTimeStatus {
  const dateKey = getLocalDateKey(now);
  const monthKey = getLocalMonthKey(now);
  const store = loadScreenTimeData(userId);
  const todaySeconds = Math.max(0, store.dailySeconds[dateKey] || 0);
  const todayMinutes = todaySeconds / 60;

  const { limitMinutes, ageYears, ageGroupLabel } = getDailyLimitForDob(dob);
  const holiday = isUnlimitedWatchHoliday(now);
  const holidayName = getHolidayName(now);
  const nextHolidayLabel = getNextUnlimitedHolidayLabel(now);

  const monthEntry = store.monthlyPasses[monthKey] || { count: 0, unlockedDates: [] };
  const passesUsedThisMonth = Math.min(MAX_PASSES_PER_MONTH, Math.max(0, monthEntry.count || 0));
  const isPassUnlockedToday = Array.isArray(monthEntry.unlockedDates) && monthEntry.unlockedDates.includes(dateKey);
  const passesRemaining = Math.max(0, MAX_PASSES_PER_MONTH - passesUsedThisMonth);

  const isLimitReached = !holiday && !isPassUnlockedToday && todayMinutes >= limitMinutes;

  return {
    todayDateKey: dateKey,
    todaySeconds,
    todayMinutes,
    dailyLimitMinutes: limitMinutes,
    ageYears,
    ageGroupLabel,
    isHoliday: holiday,
    holidayName,
    nextHolidayLabel,
    isPassUnlockedToday,
    passesUsedThisMonth,
    passesRemaining,
    maxPassesPerMonth: MAX_PASSES_PER_MONTH,
    isLimitReached,
  };
}

export function consumeMonthlyScreenTimePass(
  userId?: string | null,
  now: Date = new Date()
): { success: boolean; remaining: number } {
  const dateKey = getLocalDateKey(now);
  const monthKey = getLocalMonthKey(now);
  const store = loadScreenTimeData(userId);
  const existing = store.monthlyPasses[monthKey] || { count: 0, unlockedDates: [] };
  const unlockedDates = Array.isArray(existing.unlockedDates) ? [...existing.unlockedDates] : [];

  if (unlockedDates.includes(dateKey)) {
    return {
      success: true,
      remaining: Math.max(0, MAX_PASSES_PER_MONTH - Math.min(MAX_PASSES_PER_MONTH, existing.count || 0)),
    };
  }

  if ((existing.count || 0) >= MAX_PASSES_PER_MONTH) {
    return { success: false, remaining: 0 };
  }

  const nextCount = (existing.count || 0) + 1;
  unlockedDates.push(dateKey);
  store.monthlyPasses[monthKey] = {
    count: nextCount,
    unlockedDates,
  };
  saveScreenTimeData(userId, store);

  return {
    success: true,
    remaining: Math.max(0, MAX_PASSES_PER_MONTH - nextCount),
  };
}

function getMondayOfWeek(referenceDate: Date): Date {
  const d = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const jsDay = d.getDay(); // 0=Sun..6=Sat
  const diffToMonday = jsDay === 0 ? -6 : 1 - jsDay;
  d.setDate(d.getDate() + diffToMonday);
  return d;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function getScreenTimeChartData(
  userId: string | null | undefined,
  range: ScreenTimeChartRange,
  now: Date = new Date()
): ScreenTimeChartData {
  const store = loadScreenTimeData(userId);
  const todayKey = getLocalDateKey(now);

  if (range === 'today' || range === 'yesterday') {
    const targetDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (range === 'yesterday') targetDate.setDate(targetDate.getDate() - 1);
    const key = getLocalDateKey(targetDate);
    const rawHours = store.hourlySeconds[key] || new Array<number>(24).fill(0);
    const totalFromDaily = Math.round((store.dailySeconds[key] || 0) / 60);

    const bars: ScreenTimeBarPoint[] = rawHours.map((sec, hour) => {
      const h12 = hour % 12 === 0 ? 12 : hour % 12;
      const suffix = hour < 12 ? 'a' : 'p';
      const label = hour % 4 === 0 ? `${h12}${suffix}` : '';
      return {
        key: `${key}-h-${hour}`,
        label,
        sublabel: `${String(hour).padStart(2, '0')}:00`,
        minutes: Math.round((sec || 0) / 60),
        isToday: range === 'today',
        isHoliday: isUnlimitedWatchHoliday(targetDate),
      };
    });

    const sumHoursMin = bars.reduce((acc, b) => acc + b.minutes, 0);
    const totalMinutes = Math.max(totalFromDaily, sumHoursMin);
    const activeHours = bars.filter((b) => b.minutes > 0).length;
    return {
      bars,
      totalMinutes,
      dailyAvgMinutes: activeHours > 0 ? Math.round(totalMinutes / activeHours) : 0,
    };
  }

  if (range === 'this_week' || range === 'last_week') {
    const monday = getMondayOfWeek(now);
    if (range === 'last_week') monday.setDate(monday.getDate() - 7);
    const bars: ScreenTimeBarPoint[] = [];
    for (let i = 0; i < 7; i += 1) {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const key = getLocalDateKey(d);
      const mins = Math.round((store.dailySeconds[key] || 0) / 60);
      bars.push({
        key,
        label: WEEKDAY_LABELS[d.getDay()],
        sublabel: `${d.getDate()}/${d.getMonth() + 1}`,
        minutes: mins,
        isToday: key === todayKey,
        isHoliday: isUnlimitedWatchHoliday(d),
      });
    }
    const totalMinutes = bars.reduce((acc, b) => acc + b.minutes, 0);
    const elapsedDays =
      range === 'this_week' ? Math.max(1, (now.getDay() === 0 ? 7 : now.getDay())) : 7;
    return {
      bars,
      totalMinutes,
      dailyAvgMinutes: Math.round(totalMinutes / elapsedDays),
    };
  }

  // Monthly (last 30 days)
  const bars: ScreenTimeBarPoint[] = [];
  for (let offset = 29; offset >= 0; offset -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
    const key = getLocalDateKey(d);
    const mins = Math.round((store.dailySeconds[key] || 0) / 60);
    const showLabel = offset === 29 || offset === 20 || offset === 10 || offset === 0;
    bars.push({
      key,
      label: showLabel ? `${d.getDate()}/${d.getMonth() + 1}` : '',
      sublabel: `${WEEKDAY_LABELS[d.getDay()]} ${d.getDate()}/${d.getMonth() + 1}`,
      minutes: mins,
      isToday: key === todayKey,
      isHoliday: isUnlimitedWatchHoliday(d),
    });
  }
  const totalMinutes = bars.reduce((acc, b) => acc + b.minutes, 0);
  return {
    bars,
    totalMinutes,
    dailyAvgMinutes: Math.round(totalMinutes / 30),
  };
}
