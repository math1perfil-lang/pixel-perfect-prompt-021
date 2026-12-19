import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/* ------------------------------------------------------------------ */
/* Categorias                                                          */
/* ------------------------------------------------------------------ */

export type CategoryKey = "trabalho" | "compromissos" | "lazer" | "social" | "individual" | "descanso" | "outro";

export const CATEGORY_ORDER: CategoryKey[] = ["lazer", "social", "individual", "descanso", "trabalho", "compromissos", "outro"];

export const CATEGORY_META: Record<CategoryKey, { label: string; short: string; color: string }> = {
  trabalho: { label: "Trabalho", short: "Trabalho", color: "#64748b" },
  compromissos: { label: "Compromissos e responsabilidades", short: "Compromissos", color: "#94a3b8" },
  lazer: { label: "Lazer e entretenimento", short: "Lazer", color: "#8b6fe0" },
  social: { label: "Experiências sociais", short: "Social", color: "#e8553d" },
  individual: { label: "Atividades individuais", short: "Individual", color: "#3d9a5e" },
  descanso: { label: "Descanso", short: "Descanso", color: "#3b82c4" },
  outro: { label: "Não categorizado", short: "Outros", color: "#cbd5e1" },
};

/** Cor do tempo livre sem atividade registrada (calculado a partir da disponibilidade informada). */
export const FREE_COLOR = "#f2c27b";

/** Categorias que contam como experiências pessoais (base do Índice de Vivência). Descanso fica separado. */
export const PERSONAL: CategoryKey[] = ["lazer", "social", "individual"];

/* ------------------------------------------------------------------ */
/* Registros (user_experiences)                                        */
/* ------------------------------------------------------------------ */

export type Experience = {
  id: string;
  title: string;
  category: CategoryKey;
  started_at: string;
  ended_at: string;
  shared: boolean;
  participants: string[];
  place_name: string | null;
  place_id: string | null;
  note: string | null;
  source_event_id: string | null;
  status: "done" | "skipped";
};

export type ExperienceInput = {
  title: string;
  category: CategoryKey;
  started_at: string;
  ended_at: string;
  shared: boolean;
  participants: string[];
  place_name: string | null;
  place_id: string | null;
  note: string | null;
  source_event_id?: string | null;
  status?: "done" | "skipped";
};

type DbError = { message: string } | null;
type ExperiencesTable = {
  select: (columns: string) => {
    order: (column: string, options: { ascending: boolean }) => { limit: (n: number) => PromiseLike<{ data: Experience[] | null; error: DbError }> };
  };
  insert: (values: Record<string, unknown>) => PromiseLike<{ error: DbError }>;
  update: (values: Record<string, unknown>) => { eq: (column: string, value: string) => PromiseLike<{ error: DbError }> };
  delete: () => { eq: (column: string, value: string) => PromiseLike<{ error: DbError }> };
};
const table = () => (supabase.from as unknown as (name: string) => ExperiencesTable).call(supabase, "user_experiences");

const COLUMNS = "id,title,category,started_at,ended_at,shared,participants,place_name,place_id,note,source_event_id,status";

export const experiencesQuery = queryOptions({
  queryKey: ["equilibrio", "experiences"],
  queryFn: async () => {
    const { data, error } = await table().select(COLUMNS).order("started_at", { ascending: false }).limit(3000);
    if (error) throw new Error(error.message);
    return (data ?? []).map((row) => ({ ...row, participants: row.participants ?? [] }));
  },
  staleTime: 30_000,
});

export type CalendarRow = { id: string; title: string; kind: string; starts_at: string; ends_at: string; notes: string | null };

/** Agenda dos últimos 13 meses até agora: compromissos entram na distribuição; rolês passados esperam a confirmação da pessoa. */
export const equilibrioEventsQuery = queryOptions({
  queryKey: ["equilibrio", "events"],
  queryFn: async () => {
    const since = new Date(Date.now() - 400 * 86_400_000).toISOString();
    const { data, error } = await supabase
      .from("user_calendar_events")
      .select("id,title,kind,starts_at,ends_at,notes")
      .is("deleted_at", null)
      .gte("ends_at", since)
      .lte("starts_at", new Date().toISOString())
      .order("starts_at", { ascending: false })
      .limit(2000);
    if (error) throw error;
    return (data ?? []) as CalendarRow[];
  },
  staleTime: 30_000,
});

export async function createExperience(input: ExperienceInput) {
  const { error } = await table().insert({ ...input, status: input.status ?? "done", source_event_id: input.source_event_id ?? null });
  if (error) throw new Error(error.message);
}

export async function updateExperience(id: string, input: ExperienceInput) {
  const { error } = await table().update({ ...input }).eq("id", id);
  if (error) throw new Error(error.message);
}

export async function deleteExperience(id: string) {
  const { error } = await table().delete().eq("id", id);
  if (error) throw new Error(error.message);
}

/** A pessoa confirma que um rolê da agenda aconteceu: vira uma experiência (sem duplicar). */
export function experienceFromEvent(event: CalendarRow): ExperienceInput {
  const withSomeone = event.notes?.startsWith("Rolê com ") ?? false;
  const companion = withSomeone ? event.notes!.replace(/^Rolê com /, "").trim() : "";
  return {
    title: event.title.split(/\s[-–—]\s|,/)[0]?.trim() || event.title,
    category: withSomeone ? "social" : "lazer",
    started_at: event.starts_at,
    ended_at: event.ends_at,
    shared: withSomeone,
    participants: companion ? [companion] : [],
    place_name: event.title,
    place_id: null,
    note: null,
    source_event_id: event.id,
    status: "done",
  };
}

/* ------------------------------------------------------------------ */
/* Intervalos de tempo (sem contar duas vezes o que se sobrepõe)       */
/* ------------------------------------------------------------------ */

export type Interval = [number, number];
const MIN = 60_000;

export function mergeIntervals(list: Interval[]): Interval[] {
  const sorted = list.filter(([a, b]) => b > a).sort((x, y) => x[0] - y[0]);
  const out: Interval[] = [];
  for (const [a, b] of sorted) {
    const last = out[out.length - 1];
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else out.push([a, b]);
  }
  return out;
}

export function subtractIntervals(base: Interval[], cut: Interval[]): Interval[] {
  const cuts = mergeIntervals(cut);
  const out: Interval[] = [];
  for (const [a, b] of mergeIntervals(base)) {
    let cursor = a;
    for (const [x, y] of cuts) {
      if (y <= cursor) continue;
      if (x >= b) break;
      if (x > cursor) out.push([cursor, x]);
      cursor = Math.max(cursor, y);
      if (cursor >= b) break;
    }
    if (cursor < b) out.push([cursor, b]);
  }
  return out;
}

export function intersectIntervals(a: Interval[], b: Interval[]): Interval[] {
  const A = mergeIntervals(a);
  const B = mergeIntervals(b);
  const out: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < A.length && j < B.length) {
    const left = A[i]!;
    const right = B[j]!;
    const start = Math.max(left[0], right[0]);
    const end = Math.min(left[1], right[1]);
    if (end > start) out.push([start, end]);
    if (left[1] < right[1]) i++;
    else j++;
  }
  return out;
}

export const totalMinutes = (list: Interval[]) => Math.round(list.reduce((sum, [a, b]) => sum + (b - a), 0) / MIN);

/* ------------------------------------------------------------------ */
/* Períodos                                                            */
/* ------------------------------------------------------------------ */

export type PeriodKey = "week" | "month" | "quarter" | "year" | "custom";

export const PERIOD_LABEL: Record<PeriodKey, string> = {
  week: "Esta semana",
  month: "Este mês",
  quarter: "Últimos 3 meses",
  year: "Este ano",
  custom: "Personalizado",
};

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

export type Range = { from: Date; to: Date; valid: boolean };

/** O período vai do começo até AGORA: o que ainda não aconteceu não entra nas contas. */
export function periodRange(key: PeriodKey, custom: { from: string; to: string }, now = new Date()): Range {
  let from: Date;
  let to: Date = now;
  if (key === "week") {
    const today = startOfDay(now);
    from = addDays(today, -((today.getDay() + 6) % 7));
  } else if (key === "month") {
    from = new Date(now.getFullYear(), now.getMonth(), 1);
  } else if (key === "quarter") {
    from = startOfDay(new Date(now.getFullYear(), now.getMonth() - 3, now.getDate()));
  } else if (key === "year") {
    from = new Date(now.getFullYear(), 0, 1);
  } else {
    from = custom.from ? new Date(`${custom.from}T00:00:00`) : now;
    const end = custom.to ? addDays(new Date(`${custom.to}T00:00:00`), 1) : now;
    to = end < now ? end : now;
  }
  return { from, to, valid: to.getTime() - from.getTime() >= MIN };
}

/* ------------------------------------------------------------------ */
/* Análise                                                             */
/* ------------------------------------------------------------------ */

export type AvailabilityRow = { weekday: number; start_time: string; end_time: string };
export type CommitmentRow = { title?: string; kind: string; weekdays: number[]; start_time: string; end_time: string; is_active: boolean };

export type AnalysisInput = {
  experiences: Experience[];
  availability: AvailabilityRow[];
  commitments: CommitmentRow[];
  events: CalendarRow[];
  range: Range;
};

export type Slot = "manha" | "tarde" | "noite";
export const SLOT_LABEL: Record<Slot, string> = { manha: "Manhã", tarde: "Tarde", noite: "Noite" };
const SLOTS: [Slot, number, number][] = [
  ["manha", 5, 12],
  ["tarde", 12, 18],
  ["noite", 18, 29],
];

export type Analysis = {
  /** Minutos por categoria (cada minuto conta uma vez só) + livre sem registro. */
  distribution: Record<CategoryKey | "livre", number>;
  availableMinutes: number;
  personalMinutes: number;
  personalInAvailableMinutes: number;
  outsideAvailabilityMinutes: number;
  restMinutes: number;
  freeUnregisteredMinutes: number;
  experienceCount: number;
  sharedCount: number;
  /** Índice de Vivência em %, ou null quando não há dados suficientes. */
  index: number | null;
  indexReason: string | null;
  coverage: { daysWithAvailability: number; daysWithRecords: number };
  /** Disponibilidade líquida por dia da semana (segunda = 0 … domingo = 6) e por turno. */
  weekdayMinutes: number[];
  grid: number[][];
  freeByDay: { date: string; minutes: number }[];
  records: Experience[];
};

const parseClock = (value: string) => {
  const [h, m] = value.split(":");
  return Number(h) * 60 + Number(m ?? 0);
};
const dayAt = (day: Date, minutes: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, minutes).getTime();
const dayKey = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export function analyze({ experiences, availability, commitments, events, range }: AnalysisInput): Analysis {
  const fromMs = range.from.getTime();
  const toMs = range.to.getTime();
  const window: Interval[] = [[fromMs, toMs]];
  const clip = (list: Interval[]) => intersectIntervals(list, window);

  // 1) Disponibilidade informada, dia a dia, e compromissos recorrentes.
  const availIntervals: Interval[] = [];
  const commitWork: Interval[] = [];
  const commitOther: Interval[] = [];
  for (let day = startOfDay(range.from); day.getTime() < toMs; day = addDays(day, 1)) {
    const weekday = day.getDay();
    for (const row of availability) {
      if (row.weekday !== weekday) continue;
      availIntervals.push([dayAt(day, parseClock(row.start_time)), dayAt(day, parseClock(row.end_time))]);
    }
    for (const c of commitments) {
      if (!c.is_active || !c.weekdays.includes(weekday)) continue;
      const start = parseClock(c.start_time);
      let end = parseClock(c.end_time);
      if (end <= start) end += 24 * 60;
      (c.kind === "work" ? commitWork : commitOther).push([dayAt(day, start), dayAt(day, end)]);
    }
  }

  // 2) Eventos da agenda que não são lazer (lazer só entra depois de confirmado).
  const eventWork: Interval[] = [];
  const eventOther: Interval[] = [];
  for (const event of events) {
    if (event.kind === "leisure") continue;
    const interval: Interval = [new Date(event.starts_at).getTime(), new Date(event.ends_at).getTime()];
    (event.kind === "work" ? eventWork : eventOther).push(interval);
  }

  // 3) Registros confirmados pela pessoa, dentro do período.
  const records = experiences.filter((e) => e.status === "done" && new Date(e.ended_at).getTime() > fromMs && new Date(e.started_at).getTime() < toMs);
  const logs: Record<CategoryKey, Interval[]> = { trabalho: [], compromissos: [], lazer: [], social: [], individual: [], descanso: [], outro: [] };
  for (const e of records) logs[e.category].push([new Date(e.started_at).getTime(), new Date(e.ended_at).getTime()]);

  // 4) Cada minuto vai para uma categoria só (prioridade: trabalho > compromissos > social > lazer > individual > descanso > outro).
  const sources: Record<CategoryKey, Interval[]> = {
    trabalho: [...commitWork, ...eventWork, ...logs.trabalho],
    compromissos: [...commitOther, ...eventOther, ...logs.compromissos],
    social: logs.social,
    lazer: logs.lazer,
    individual: logs.individual,
    descanso: logs.descanso,
    outro: logs.outro,
  };
  const priority: CategoryKey[] = ["trabalho", "compromissos", "social", "lazer", "individual", "descanso", "outro"];
  const distribution = { trabalho: 0, compromissos: 0, lazer: 0, social: 0, individual: 0, descanso: 0, outro: 0, livre: 0 } as Analysis["distribution"];
  let assigned: Interval[] = [];
  for (const key of priority) {
    const own = subtractIntervals(clip(sources[key]), assigned);
    distribution[key] = totalMinutes(own);
    assigned = mergeIntervals([...assigned, ...own]);
  }

  // 5) Tempo disponível líquido = disponibilidade informada − tudo que é trabalho ou compromisso.
  const busy = mergeIntervals(clip([...sources.trabalho, ...sources.compromissos]));
  const netAvail = subtractIntervals(clip(availIntervals), busy);
  const availableMinutes = totalMinutes(netAvail);

  const lived = mergeIntervals(clip([...logs.lazer, ...logs.social, ...logs.individual, ...logs.descanso, ...logs.outro]));
  const freeUnregistered = subtractIntervals(netAvail, lived);
  distribution.livre = totalMinutes(freeUnregistered);

  const personalAll = mergeIntervals(clip([...logs.lazer, ...logs.social, ...logs.individual]));
  const personalMinutes = totalMinutes(personalAll);
  const personalInAvail = intersectIntervals(personalAll, netAvail);
  const personalInAvailableMinutes = totalMinutes(personalInAvail);

  // 6) Cobertura dos registros e Índice de Vivência.
  const availDays = new Set<string>();
  const freeByDayMap = new Map<string, number>();
  for (const [a, b] of netAvail) availDays.add(dayKey(new Date(a)));
  for (const [a, b] of freeUnregistered) {
    const key = dayKey(new Date(a));
    freeByDayMap.set(key, (freeByDayMap.get(key) ?? 0) + Math.round((b - a) / MIN));
  }
  const recordDays = new Set(records.filter((e) => e.category !== "trabalho" && e.category !== "compromissos").map((e) => dayKey(new Date(e.started_at))));
  const daysWithRecords = [...availDays].filter((d) => recordDays.has(d)).length;

  const personalRecords = records.filter((e) => (PERSONAL as string[]).includes(e.category));
  let index: number | null = null;
  let indexReason: string | null = null;
  if (availableMinutes < 120) indexReason = "Ainda falta informar sua disponibilidade (pelo menos 2 horas no período) para calcular o índice.";
  else if (personalRecords.length === 0) indexReason = "Ainda não há experiências registradas neste período.";
  else index = Math.min(100, Math.round((personalInAvailableMinutes / availableMinutes) * 100));

  // 7) Disponibilidade por dia da semana e por turno (segunda = 0).
  const weekdayMinutes = [0, 0, 0, 0, 0, 0, 0];
  const grid: number[][] = Array.from({ length: 7 }, () => [0, 0, 0]);
  for (let day = startOfDay(range.from); day.getTime() < toMs; day = addDays(day, 1)) {
    const idx = (day.getDay() + 6) % 7;
    const dayAvail = intersectIntervals(netAvail, [[day.getTime(), addDays(day, 1).getTime()]]);
    weekdayMinutes[idx] = (weekdayMinutes[idx] ?? 0) + totalMinutes(dayAvail);
    SLOTS.forEach(([, startHour, endHour], slotIndex) => {
      const slot = intersectIntervals(netAvail, [[dayAt(day, startHour * 60), dayAt(day, endHour * 60)]]);
      grid[idx]![slotIndex] = (grid[idx]![slotIndex] ?? 0) + totalMinutes(slot);
    });
  }

  return {
    distribution,
    availableMinutes,
    personalMinutes,
    personalInAvailableMinutes,
    outsideAvailabilityMinutes: Math.max(0, personalMinutes - personalInAvailableMinutes),
    restMinutes: distribution.descanso,
    freeUnregisteredMinutes: distribution.livre,
    experienceCount: personalRecords.length,
    sharedCount: personalRecords.filter((e) => e.shared).length,
    index,
    indexReason,
    coverage: { daysWithAvailability: availDays.size, daysWithRecords },
    weekdayMinutes,
    grid,
    freeByDay: [...freeByDayMap].map(([date, minutes]) => ({ date, minutes })).sort((x, y) => y.minutes - x.minutes),
    records: records.sort((x, y) => new Date(y.started_at).getTime() - new Date(x.started_at).getTime()),
  };
}

/* ------------------------------------------------------------------ */
/* Evolução por semana ou mês                                          */
/* ------------------------------------------------------------------ */

export type Bucket = {
  label: string;
  start: number;
  end: number;
  count: number;
  shared: number;
  personalMinutes: number;
  diversity: number;
  byCategory: Record<CategoryKey, number>;
};

const normalizeTitle = (title: string) => title.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

export function buckets(experiences: Experience[], kind: "week" | "month", count: number, now = new Date()): Bucket[] {
  const result: Bucket[] = [];
  const today = startOfDay(now);
  for (let i = count - 1; i >= 0; i--) {
    let start: Date;
    let end: Date;
    let label: string;
    if (kind === "week") {
      const monday = addDays(today, -((today.getDay() + 6) % 7) - i * 7);
      start = monday;
      end = addDays(monday, 7);
      label = `${String(monday.getDate()).padStart(2, "0")}/${String(monday.getMonth() + 1).padStart(2, "0")}`;
    } else {
      start = new Date(now.getFullYear(), now.getMonth() - i, 1);
      end = new Date(now.getFullYear(), now.getMonth() - i + 1, 1);
      label = start.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "");
    }
    const inside = experiences.filter((e) => e.status === "done" && new Date(e.started_at) >= start && new Date(e.started_at) < end);
    const personal = inside.filter((e) => (PERSONAL as string[]).includes(e.category));
    const byCategory = { trabalho: 0, compromissos: 0, lazer: 0, social: 0, individual: 0, descanso: 0, outro: 0 } as Record<CategoryKey, number>;
    for (const key of CATEGORY_ORDER) {
      const list = mergeIntervals(inside.filter((e) => e.category === key).map((e): Interval => [new Date(e.started_at).getTime(), new Date(e.ended_at).getTime()]));
      byCategory[key] = totalMinutes(list);
    }
    result.push({
      label,
      start: start.getTime(),
      end: end.getTime(),
      count: personal.length,
      shared: personal.filter((e) => e.shared).length,
      personalMinutes: totalMinutes(mergeIntervals(personal.map((e): Interval => [new Date(e.started_at).getTime(), new Date(e.ended_at).getTime()]))),
      diversity: new Set(personal.map((e) => normalizeTitle(e.title))).size,
      byCategory,
    });
  }
  return result;
}

/* ------------------------------------------------------------------ */
/* Percepções: sempre com os dados que as sustentam                    */
/* ------------------------------------------------------------------ */

export type Insight = { id: string; text: string; evidence: string };

const hoursLabel = (minutes: number) => {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h === 0 ? `${m} min` : m === 0 ? `${h} h` : `${h} h ${m} min`;
};
export { hoursLabel };

export function buildInsights(params: { analysis: Analysis; previous: Analysis | null; experiences: Experience[]; range: Range }): Insight[] {
  const { analysis, previous, experiences, range } = params;
  const personal = analysis.records.filter((e) => (PERSONAL as string[]).includes(e.category));
  const insights: Insight[] = [];
  if (personal.length < 3) return insights;

  const weekend = personal.filter((e) => {
    const d = new Date(e.started_at).getDay();
    return d === 0 || d === 6;
  });
  const weekendShare = Math.round((weekend.length / personal.length) * 100);
  if (weekendShare >= 60) {
    insights.push({ id: "weekend", text: "Boa parte das suas experiências aconteceu nos fins de semana.", evidence: `${weekend.length} de ${personal.length} experiências (${weekendShare}%) foram no sábado ou no domingo.` });
  } else if (weekendShare <= 20) {
    insights.push({ id: "weekdays", text: "Suas experiências estão distribuídas ao longo da semana.", evidence: `${personal.length - weekend.length} de ${personal.length} experiências (${100 - weekendShare}%) foram em dias úteis.` });
  }

  const byCategory = PERSONAL.map((key) => ({ key, minutes: analysis.distribution[key], count: personal.filter((e) => e.category === key).length })).sort((a, b) => b.minutes - a.minutes);
  const top = byCategory[0];
  if (top && top.minutes > 0) {
    insights.push({ id: "top", text: `${CATEGORY_META[top.key].label} é a categoria a que você mais dedicou tempo.`, evidence: `${hoursLabel(top.minutes)} em ${top.count} ${top.count === 1 ? "registro" : "registros"} no período.` });
  }

  if (previous && previous.experienceCount >= 3) {
    const social = personal.filter((e) => e.category === "social").length;
    const before = previous.records.filter((e) => e.category === "social").length;
    if (social !== before) {
      insights.push({ id: "social", text: social > before ? "Houve mais experiências sociais do que no período anterior." : "Houve menos experiências sociais do que no período anterior.", evidence: `${social} agora, ${before} no período anterior de mesma duração.` });
    }
    const diff = analysis.personalMinutes - previous.personalMinutes;
    if (Math.abs(diff) >= 60) {
      insights.push({ id: "time", text: diff > 0 ? "O tempo dedicado a experiências pessoais aumentou em relação ao período anterior." : "O tempo dedicado a experiências pessoais foi menor do que no período anterior.", evidence: `${hoursLabel(analysis.personalMinutes)} agora, ${hoursLabel(previous.personalMinutes)} antes.` });
    }
  }

  if (analysis.freeUnregisteredMinutes >= 120) {
    insights.push({ id: "free", text: "Há períodos disponíveis sem atividade registrada.", evidence: `${hoursLabel(analysis.freeUnregisteredMinutes)} de tempo disponível sem registro. Isso não quer dizer que foi tempo perdido: pode ter sido descanso, ou só não foi registrado.` });
  }

  const seenBefore = new Set(experiences.filter((e) => e.status === "done" && new Date(e.started_at) < range.from).map((e) => normalizeTitle(e.title)));
  const fresh = [...new Set(personal.map((e) => normalizeTitle(e.title)))].filter((t) => !seenBefore.has(t));
  if (seenBefore.size > 0 && fresh.length > 0) {
    const names = personal.filter((e) => fresh.includes(normalizeTitle(e.title))).map((e) => e.title);
    insights.push({ id: "new", text: "Novas experiências entraram na sua rotina.", evidence: `${fresh.length} ${fresh.length === 1 ? "atividade nova" : "atividades novas"}: ${[...new Set(names)].slice(0, 3).join(", ")}.` });
  }
  return insights;
}
