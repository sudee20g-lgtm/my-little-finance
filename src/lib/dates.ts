export const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
export const MONTHS_SHORT = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
export const WEEKDAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
export const WEEKDAYS_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];

const pad = (n: number) => String(n).padStart(2, '0');

/** Yerel saatle YYYY-MM-DD */
export function toISODate(d: Date) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
export function todayISO() {
  return toISODate(new Date());
}
export function parseISO(s: string) {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
/** GG.AA.YYYY */
export function formatDate(s: string) {
  const [y, m, d] = s.split('-');
  return `${d}.${m}.${y}`;
}
export function formatDateLong(s: string) {
  const d = parseISO(s);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${WEEKDAYS[(d.getDay() + 6) % 7]}`;
}

/** 'YYYY-MM' */
export function monthKey(y: number, m0: number) {
  const d = new Date(y, m0, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}
export function splitKey(key: string) {
  const [y, m] = key.split('-').map(Number);
  return { y, m0: m - 1 };
}
export function addMonths(key: string, n: number) {
  const { y, m0 } = splitKey(key);
  return monthKey(y, m0 + n);
}
export function monthLabel(key: string) {
  const { y, m0 } = splitKey(key);
  return `${MONTHS[m0]} ${y}`;
}
export function monthShortLabel(key: string) {
  const { y, m0 } = splitKey(key);
  return `${MONTHS_SHORT[m0]} ${String(y).slice(2)}`;
}

/**
 * Bütçe dönemi: kullanıcının "aylık başlangıç günü"ne göre.
 * Başlangıç günü 15 ise "Aralık 2026" dönemi 15.12.2026 – 14.01.2027 aralığıdır.
 */
export function periodOf(dateISO: string, startDay: number) {
  const [y, m, d] = dateISO.split('-').map(Number);
  return d >= startDay ? monthKey(y, m - 1) : monthKey(y, m - 2);
}
export function periodRange(key: string, startDay: number) {
  const { y, m0 } = splitKey(key);
  const start = new Date(y, m0, startDay);
  const end = new Date(y, m0 + 1, startDay - 1);
  return { start: toISODate(start), end: toISODate(end) };
}
export function currentPeriod(startDay: number) {
  return periodOf(todayISO(), startDay);
}
export function daysInPeriod(key: string, startDay: number) {
  const { start, end } = periodRange(key, startDay);
  return Math.round((parseISO(end).getTime() - parseISO(start).getTime()) / 86400000) + 1;
}

export function addDays(iso: string, n: number) {
  const d = parseISO(iso);
  d.setDate(d.getDate() + n);
  return toISODate(d);
}
export function diffDays(a: string, b: string) {
  return Math.round((parseISO(a).getTime() - parseISO(b).getTime()) / 86400000);
}

/** Ay sonu taşmasını gün sınırına sabitleyerek ay ekler (31 Ocak + 1 ay = 28/29 Şubat). */
export function addMonthsToDate(iso: string, n: number, anchorDay?: number) {
  const d = parseISO(iso);
  const day = anchorDay ?? d.getDate();
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1);
  const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(day, last));
  return toISODate(target);
}
