import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { CalendarCheck, Check, Leaf, Plus, Sparkles, Users, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmptyState, ErrorBlock, LoadingBlock, PageHeader } from "@/components/rulis/common";
import { Donut, HBars, LineChart, VBars, WeekGrid, type Segment } from "@/components/rulis/EquilibrioCharts";
import { ExperienceSheet, type ExperienceDraft } from "@/components/rulis/ExperienceSheet";
import { useFreeWindows } from "@/hooks/use-freetime";
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  FREE_COLOR,
  PERIOD_LABEL,
  PERSONAL,
  SLOT_LABEL,
  analyze,
  buckets,
  buildInsights,
  createExperience,
  equilibrioEventsQuery,
  experienceFromEvent,
  experiencesQuery,
  hoursLabel,
  periodRange,
  type Analysis,
  type AvailabilityRow,
  type CategoryKey,
  type CommitmentRow,
  type Experience,
  type PeriodKey,
} from "@/lib/equilibrio";
import { availabilityQuery, commitmentsQuery, profileQuery } from "@/lib/queries";
import { greeting, hhmm } from "@/lib/time";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/_app/equilibrio")({
  head: () => ({
    meta: [
      { title: "Meu Equilíbrio — RULIS" },
      { name: "description", content: "Um retrato de como você vive o seu tempo além do trabalho e das obrigações. O objetivo não é produzir mais: é viver melhor." },
    ],
  }),
  validateSearch: (search: Record<string, unknown>) => ({
    novo: search["novo"] === 1 || search["novo"] === "1" ? (1 as const) : undefined,
    lugar: typeof search["lugar"] === "string" ? search["lugar"] : undefined,
    place_id: typeof search["place_id"] === "string" ? search["place_id"] : undefined,
  }),
  component: Equilibrio,
});

const PERIODS: PeriodKey[] = ["week", "month", "quarter", "year", "custom"];
const WEEKDAYS_SHORT = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const WEEKDAYS_LONG = ["segundas", "terças", "quartas", "quintas", "sextas", "sábados", "domingos"];

const shortDate = (iso: string | Date) => new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "short" }).replace(".", "");
const minutesBetween = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60_000);

function RecordRow({ record, onClick }: { record: Experience; onClick: () => void }) {
  const meta = CATEGORY_META[record.category];
  return (
    <button type="button" onClick={onClick} className="flex w-full items-start gap-3 rounded-2xl border bg-card p-3 text-left transition hover:border-primary/40">
      <span className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ background: meta.color }} />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{record.title}</span>
        <span className="block truncate text-xs text-muted-foreground">
          {meta.short} · {shortDate(record.started_at)} · {hoursLabel(minutesBetween(record.started_at, record.ended_at))}
          {record.place_name ? ` · ${record.place_name}` : ""}
        </span>
        <span className="block truncate text-xs text-muted-foreground">
          {record.shared ? (record.participants.length > 0 ? `Com ${record.participants.join(", ")}` : "Compartilhada") : "Individual"}
        </span>
      </span>
    </button>
  );
}

function StatCard({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-3xl bg-card p-4 shadow-card">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-2xl font-extrabold leading-tight">{value}</p>
      {hint && <p className="mt-0.5 text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

function Section({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-[2rem] bg-card p-5 shadow-card">
      <h2 className="font-display text-lg font-extrabold">{title}</h2>
      {subtitle && <p className="mt-0.5 text-sm text-muted-foreground">{subtitle}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function Equilibrio() {
  const search = Route.useSearch();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const profile = useQuery(profileQuery);
  const experiences = useQuery(experiencesQuery);
  const availability = useQuery(availabilityQuery);
  const commitments = useQuery(commitmentsQuery);
  const events = useQuery(equilibrioEventsQuery);
  const free = useFreeWindows(7);

  const [period, setPeriod] = useState<PeriodKey>("month");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [evolutionKind, setEvolutionKind] = useState<"week" | "month">("week");
  const [metric, setMetric] = useState<"count" | "hours" | "diversity">("count");
  const [bucketIndex, setBucketIndex] = useState<number | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [draft, setDraft] = useState<ExperienceDraft | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);

  // Vindo do perfil de um lugar: abre o registro já com o local preenchido.
  useEffect(() => {
    if (search.novo) {
      setDraft({ title: search.lugar ?? "", place_name: search.lugar ?? null, place_id: search.place_id ?? null });
      setFormOpen(true);
      void navigate({ to: "/equilibrio" as never, search: {} as never, replace: true });
    }
  }, [search.novo, search.lugar, search.place_id, navigate]);

  const first = profile.data?.full_name?.split(" ")[0] ?? "";
  const loading = experiences.isLoading || availability.isLoading || commitments.isLoading || events.isLoading;
  const error = experiences.error ?? availability.error ?? commitments.error ?? events.error;

  const all = experiences.data ?? [];
  const availabilityRows = (availability.data ?? []) as unknown as AvailabilityRow[];
  const commitmentRows = (commitments.data ?? []) as unknown as CommitmentRow[];
  const eventRows = events.data ?? [];

  const range = useMemo(() => periodRange(period, custom), [period, custom]);
  const previousRange = useMemo(() => {
    const length = range.to.getTime() - range.from.getTime();
    return { from: new Date(range.from.getTime() - length), to: range.from, valid: range.valid };
  }, [range]);

  const analysis = useMemo<Analysis | null>(
    () => (range.valid ? analyze({ experiences: all, availability: availabilityRows, commitments: commitmentRows, events: eventRows, range }) : null),
    [all, availabilityRows, commitmentRows, eventRows, range],
  );
  const previous = useMemo<Analysis | null>(
    () => (previousRange.valid ? analyze({ experiences: all, availability: availabilityRows, commitments: commitmentRows, events: eventRows, range: previousRange }) : null),
    [all, availabilityRows, commitmentRows, eventRows, previousRange],
  );
  const insights = useMemo(() => (analysis ? buildInsights({ analysis, previous, experiences: all, range }) : []), [analysis, previous, all, range]);

  // Rolês da agenda que já passaram e ainda não foram confirmados nem descartados.
  const pending = useMemo(() => {
    const decided = new Set(all.map((e) => e.source_event_id).filter(Boolean));
    return eventRows.filter((e) => e.kind === "leisure" && new Date(e.ends_at).getTime() < Date.now() && !decided.has(e.id)).slice(0, 5);
  }, [all, eventRows]);

  const evolution = useMemo(() => buckets(all, evolutionKind, evolutionKind === "week" ? 8 : 6), [all, evolutionKind]);
  const evolutionValues = evolution.map((b) => (metric === "count" ? b.count : metric === "hours" ? Math.round((b.personalMinutes / 60) * 10) / 10 : b.diversity));
  const metricLabel = { count: "Experiências", hours: "Horas em experiências pessoais", diversity: "Atividades diferentes" }[metric];

  const refresh = () => qc.invalidateQueries({ queryKey: ["equilibrio"] });

  function openNew() {
    setDraft(null);
    setFormOpen(true);
  }
  function openEdit(record: Experience) {
    setDraft({ ...record });
    setFormOpen(true);
  }

  async function decide(eventId: string, done: boolean) {
    const event = eventRows.find((e) => e.id === eventId);
    if (!event) return;
    setConfirming(eventId);
    try {
      await createExperience({ ...experienceFromEvent(event), status: done ? "done" : "skipped" });
      await refresh();
      toast.success(done ? "Experiência confirmada" : "Tudo bem, não vamos contar esse rolê");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Não foi possível salvar.");
    } finally {
      setConfirming(null);
    }
  }

  const hasAnything = all.some((e) => e.status === "done") || availabilityRows.length > 0;

  if (loading) return <LoadingBlock label="Montando o seu retrato…" />;
  if (error) return <ErrorBlock error={error} onRetry={() => void refresh()} />;

  const a = analysis;
  const segments: Segment[] = a
    ? [
        ...CATEGORY_ORDER.map((key) => ({ key, label: CATEGORY_META[key].label, value: a.distribution[key], color: CATEGORY_META[key].color })),
        { key: "livre", label: "Tempo livre sem atividade registrada", value: a.distribution.livre, color: FREE_COLOR },
      ]
    : [];
  const segmentTotal = segments.reduce((sum, s) => sum + s.value, 0);
  const selectedRecords = a && selectedCategory && selectedCategory !== "livre" ? a.records.filter((e) => e.category === selectedCategory) : [];
  const topWeekdays = a
    ? a.weekdayMinutes
        .map((minutes, index) => ({ minutes, index }))
        .filter((d) => d.minutes > 0)
        .sort((x, y) => y.minutes - x.minutes)
        .slice(0, 2)
    : [];
  const personalRecords = a ? a.records.filter((e) => (PERSONAL as string[]).includes(e.category)) : [];
  const byCategory = PERSONAL.map((key) => ({
    key,
    count: personalRecords.filter((e) => e.category === key).length,
    minutes: a?.distribution[key] ?? 0,
  }));
  const selectedBucket = bucketIndex != null ? evolution[bucketIndex] : null;

  return (
    <div className="space-y-6 pb-40">
      <PageHeader eyebrow="Meu equilíbrio" title={`${greeting(new Date())}${first ? `, ${first}` : ""}.`} subtitle="Um retrato de como você vive o seu tempo além do trabalho e das obrigações. O objetivo não é produzir mais: é viver melhor." />

      {!hasAnything ? (
        <Section title="Comece por aqui" subtitle="O Meu Equilíbrio mostra, com os seus próprios registros, como o seu tempo livre é vivido.">
          <ul className="space-y-3 text-sm">
            <li className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary">1</span><span>Conte quando você costuma estar livre, em <Link to="/tempo-livre" className="font-semibold text-primary underline">Meu tempo livre</Link>.</span></li>
            <li className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary">2</span><span>Registre o que você viveu: uma trilha, um café com alguém, um dia de descanso.</span></li>
            <li className="flex gap-3"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-bold text-primary">3</span><span>Volte aqui para ver gráficos e percepções. Sem notas, sem metas: só um espelho do seu tempo.</span></li>
          </ul>
          <Button variant="hero" className="mt-5 w-full" onClick={openNew}><Plus /> Registrar a primeira experiência</Button>
        </Section>
      ) : (
        <>
          {/* Período */}
          <div className="-mx-4 flex gap-2 overflow-x-auto px-4 scrollbar-none md:mx-0 md:px-0">
            {PERIODS.map((key) => (
              <button key={key} type="button" aria-pressed={period === key} onClick={() => setPeriod(key)} className={cn("shrink-0 rounded-full border px-4 py-2 text-sm font-semibold transition", period === key ? "border-transparent bg-ink text-ink-foreground" : "bg-card")}>
                {PERIOD_LABEL[key]}
              </button>
            ))}
          </div>
          {period === "custom" && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1"><label htmlFor="eq-from" className="text-xs font-semibold">De</label><Input id="eq-from" type="date" value={custom.from} max={custom.to || undefined} onChange={(e) => setCustom({ ...custom, from: e.target.value })} /></div>
              <div className="space-y-1"><label htmlFor="eq-to" className="text-xs font-semibold">Até</label><Input id="eq-to" type="date" value={custom.to} min={custom.from || undefined} onChange={(e) => setCustom({ ...custom, to: e.target.value })} /></div>
            </div>
          )}
          {!a ? (
            <EmptyState icon={<CalendarCheck className="size-5" />} title="Escolha um período">
              {period === "custom" ? "Informe o dia inicial e o final para ver o seu retrato." : "Esse período ainda não começou."}
            </EmptyState>
          ) : (
            <Tabs defaultValue="geral">
              <TabsList className="grid w-full grid-cols-4 rounded-full">
                <TabsTrigger value="geral" className="rounded-full">Geral</TabsTrigger>
                <TabsTrigger value="tempo" className="rounded-full">Tempo</TabsTrigger>
                <TabsTrigger value="experiencias" className="rounded-full">Vividas</TabsTrigger>
                <TabsTrigger value="evolucao" className="rounded-full">Evolução</TabsTrigger>
              </TabsList>

              {/* A. Visão geral + Índice + Percepções */}
              <TabsContent value="geral" className="mt-5 space-y-5">
                <p className="text-xs text-muted-foreground">{PERIOD_LABEL[period]} · {shortDate(range.from)} a {shortDate(range.to)}</p>

                {pending.length > 0 && (
                  <Section title="Isso aconteceu?" subtitle="Convites aceitos só contam depois que você confirma.">
                    <ul className="space-y-3">
                      {pending.map((event) => (
                        <li key={event.id} className="rounded-2xl border p-3">
                          <p className="truncate font-semibold">{event.title}</p>
                          <p className="text-xs text-muted-foreground">{shortDate(event.starts_at)} · {hhmm(new Date(event.starts_at))}{event.notes ? ` · ${event.notes}` : ""}</p>
                          <div className="mt-2 flex gap-2">
                            <Button size="sm" variant="soft" disabled={confirming === event.id} onClick={() => decide(event.id, true)}><Check /> Aconteceu</Button>
                            <Button size="sm" variant="ghost" disabled={confirming === event.id} onClick={() => decide(event.id, false)}><X /> Não aconteceu</Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  </Section>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <StatCard label="Horas disponíveis registradas" value={hoursLabel(a.availableMinutes)} />
                  <StatCard label="Em experiências pessoais" value={hoursLabel(a.personalMinutes)} />
                  <StatCard label="Descanso registrado" value={hoursLabel(a.restMinutes)} />
                  <StatCard label="Experiências realizadas" value={String(a.experienceCount)} hint={`${a.sharedCount} ${a.sharedCount === 1 ? "compartilhada" : "compartilhadas"}`} />
                </div>

                <Section title="Índice de Vivência" subtitle="Quanto do tempo disponível que você registrou foi vivido em experiências pessoais registradas.">
                  {a.index != null ? (
                    <div>
                      <div className="flex items-end gap-2">
                        <span className="font-display text-5xl font-extrabold leading-none">{a.index}%</span>
                        <span className="pb-1 text-sm text-muted-foreground">do tempo disponível</span>
                      </div>
                      <div className="mt-3 h-3 overflow-hidden rounded-full bg-foreground/5"><div className="h-full rounded-full bg-gradient-to-r from-[#f2c27b] to-[#e8553d]" style={{ width: `${a.index}%` }} /></div>
                      <p className="mt-3 text-sm">{hoursLabel(a.personalInAvailableMinutes)} em experiências, de {hoursLabel(a.availableMinutes)} de tempo disponível.</p>
                      <p className="mt-1 text-xs text-muted-foreground">
                        Cobertura dos registros: {a.coverage.daysWithRecords} de {a.coverage.daysWithAvailability} dias com tempo disponível têm algum registro.
                        {a.outsideAvailabilityMinutes > 0 ? ` Outras ${hoursLabel(a.outsideAvailabilityMinutes)} foram vividas fora do tempo que você informou como disponível.` : ""}
                      </p>
                      <p className="mt-2 text-xs text-muted-foreground">É só uma proporção descritiva. Não é uma nota, e não existe número certo.</p>
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">{a.indexReason}</p>
                  )}
                </Section>

                <Section title="Percepções" subtitle="Observações a partir dos seus registros, sempre com os dados que as sustentam.">
                  {insights.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Ainda não há registros suficientes neste período para uma observação confiável. Com pelo menos 3 experiências, as percepções aparecem aqui.</p>
                  ) : (
                    <ul className="space-y-3">
                      {insights.map((insight) => (
                        <li key={insight.id} className="rounded-2xl bg-secondary/60 p-3">
                          <p className="flex items-start gap-2 text-sm font-semibold"><Sparkles className="mt-0.5 size-4 shrink-0 text-primary" />{insight.text}</p>
                          <p className="mt-1 pl-6 text-xs text-muted-foreground">{insight.evidence}</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </Section>
              </TabsContent>

              {/* B + C. Distribuição do tempo e tempo disponível */}
              <TabsContent value="tempo" className="mt-5 space-y-5">
                <Section title="Distribuição do tempo" subtitle="Cada minuto conta uma vez só, mesmo quando dois registros se sobrepõem. Toque numa categoria para ver os registros.">
                  <Donut segments={segments} selected={selectedCategory} onSelect={(key) => setSelectedCategory((cur) => (cur === key ? null : key))} centerTop={hoursLabel(segmentTotal)} centerBottom="contabilizadas" />
                  <div className="mt-5">
                    <HBars
                      rows={segments.filter((s) => s.value > 0).map((s) => ({ key: s.key, label: s.label, value: s.value, color: s.color, display: `${hoursLabel(s.value)} · ${segmentTotal ? Math.round((s.value / segmentTotal) * 100) : 0}%` }))}
                      selected={selectedCategory}
                      onSelect={(key) => setSelectedCategory((cur) => (cur === key ? null : key))}
                    />
                  </div>
                  {segmentTotal === 0 && <p className="mt-3 text-sm text-muted-foreground">Ainda não há tempo contabilizado neste período.</p>}
                  {selectedCategory && (
                    <div className="mt-5 space-y-2">
                      <p className="text-sm font-semibold">{selectedCategory === "livre" ? "Dias com mais tempo livre sem registro" : CATEGORY_META[selectedCategory as CategoryKey].label}</p>
                      {selectedCategory === "livre" ? (
                        a.freeByDay.slice(0, 5).map((d) => <p key={d.date} className="rounded-2xl border bg-card p-3 text-sm">{shortDate(`${d.date}T12:00:00`)} · {hoursLabel(d.minutes)} disponíveis sem atividade registrada</p>)
                      ) : selectedRecords.length > 0 ? (
                        selectedRecords.map((record) => <RecordRow key={record.id} record={record} onClick={() => openEdit(record)} />)
                      ) : (
                        <p className="text-sm text-muted-foreground">Sem registros manuais nessa categoria. {selectedCategory === "trabalho" || selectedCategory === "compromissos" ? "O tempo mostrado vem dos compromissos da sua rotina e da agenda." : ""}</p>
                      )}
                    </div>
                  )}
                </Section>

                <Section title="Meu tempo disponível" subtitle="É o que você informou como livre, menos compromissos. Estar disponível não quer dizer que o tempo foi vivido, e isso é diferente de tempo aproveitado.">
                  <div className="grid grid-cols-2 gap-3">
                    <StatCard label="Total identificado" value={hoursLabel(a.availableMinutes)} />
                    <StatCard label="Sem atividade registrada" value={hoursLabel(a.freeUnregisteredMinutes)} hint="Pode ter sido descanso" />
                  </div>
                  <div className="mt-5"><WeekGrid grid={a.grid} dayLabels={WEEKDAYS_SHORT} slotLabels={[SLOT_LABEL.manha, SLOT_LABEL.tarde, SLOT_LABEL.noite]} /></div>
                  {topWeekdays.length > 0 && (
                    <p className="mt-4 text-sm">Os dias com mais disponibilidade: <strong>{topWeekdays.map((d) => `${WEEKDAYS_LONG[d.index]} (${hoursLabel(d.minutes)})`).join(" e ")}</strong>.</p>
                  )}
                  <div className="mt-5">
                    <p className="mb-2 text-sm font-semibold">Disponível × registrado</p>
                    <HBars rows={[
                      { key: "avail", label: "Tempo disponível", value: a.availableMinutes, color: FREE_COLOR, display: hoursLabel(a.availableMinutes) },
                      { key: "lived", label: "Experiências pessoais registradas", value: a.personalMinutes, color: "#e8553d", display: hoursLabel(a.personalMinutes) },
                      { key: "rest", label: "Descanso registrado", value: a.restMinutes, color: CATEGORY_META.descanso.color, display: hoursLabel(a.restMinutes) },
                    ]} />
                  </div>
                  <div className="mt-5">
                    <p className="mb-2 text-sm font-semibold">Próximos períodos livres, ainda sem planos</p>
                    {free.windows.length === 0 ? (
                      <p className="text-sm text-muted-foreground">Nenhum período livre nos próximos 7 dias. <Link to="/tempo-livre" className="font-semibold text-primary underline">Informar minha disponibilidade</Link></p>
                    ) : (
                      <ul className="space-y-2">
                        {free.windows.slice(0, 4).map((w) => (
                          <li key={w.start.toISOString()}>
                            <Link to="/agora" search={{ min: w.minutes, at: w.start.toISOString() }} className="flex items-center justify-between rounded-2xl border bg-card p-3 text-sm transition hover:border-primary/40">
                              <span className="font-semibold">{shortDate(w.start)} · {hhmm(w.start)} às {hhmm(w.end)}</span>
                              <span className="text-xs text-primary">Ver ideias</span>
                            </Link>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </Section>
              </TabsContent>

              {/* D. Minhas experiências */}
              <TabsContent value="experiencias" className="mt-5 space-y-5">
                {personalRecords.length === 0 ? (
                  <EmptyState icon={<Leaf className="size-5" />} title="Nenhuma experiência neste período">Registre o que você viveu para ver os gráficos aqui.</EmptyState>
                ) : (
                  <>
                    <Section title="Categorias mais exploradas">
                      <HBars rows={[...byCategory].sort((x, y) => y.minutes - x.minutes).map((c) => ({ key: c.key, label: CATEGORY_META[c.key].label, value: c.minutes, color: CATEGORY_META[c.key].color, display: `${c.count} · ${hoursLabel(c.minutes)}` }))} />
                    </Section>
                    <Section title="Individual ou compartilhada">
                      <div className="flex h-4 overflow-hidden rounded-full bg-foreground/5">
                        <div className="h-full bg-[#3d9a5e]" style={{ width: `${((personalRecords.length - a.sharedCount) / personalRecords.length) * 100}%` }} />
                        <div className="h-full bg-[#e8553d]" style={{ width: `${(a.sharedCount / personalRecords.length) * 100}%` }} />
                      </div>
                      <p className="mt-2 flex justify-between text-sm"><span><span className="mr-1.5 inline-block size-2 rounded-full bg-[#3d9a5e]" />Individuais: {personalRecords.length - a.sharedCount}</span><span><span className="mr-1.5 inline-block size-2 rounded-full bg-[#e8553d]" />Compartilhadas: {a.sharedCount}</span></p>
                    </Section>
                  </>
                )}
                <Section title="Histórico" subtitle="Toque num registro para editar ou excluir.">
                  {a.records.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Nenhum registro neste período.</p>
                  ) : (
                    <div className="space-y-2">{a.records.slice(0, 40).map((record) => <RecordRow key={record.id} record={record} onClick={() => openEdit(record)} />)}</div>
                  )}
                </Section>
              </TabsContent>

              {/* F. Minha evolução */}
              <TabsContent value="evolucao" className="mt-5 space-y-5">
                <Section title="Minha evolução" subtitle="Compare semanas ou meses. Toque num ponto para ver os valores exatos.">
                  <div className="mb-4 flex flex-wrap gap-2">
                    {(["week", "month"] as const).map((kind) => (
                      <button key={kind} type="button" aria-pressed={evolutionKind === kind} onClick={() => { setEvolutionKind(kind); setBucketIndex(null); }} className={cn("rounded-full border px-3 py-1.5 text-sm font-medium", evolutionKind === kind ? "border-transparent bg-ink text-ink-foreground" : "bg-card")}>
                        {kind === "week" ? "Semanas" : "Meses"}
                      </button>
                    ))}
                    {(["count", "hours", "diversity"] as const).map((key) => (
                      <button key={key} type="button" aria-pressed={metric === key} onClick={() => setMetric(key)} className={cn("rounded-full border px-3 py-1.5 text-sm font-medium", metric === key ? "border-transparent bg-primary-soft text-primary" : "bg-card")}>
                        {{ count: "Experiências", hours: "Horas", diversity: "Diversidade" }[key]}
                      </button>
                    ))}
                  </div>
                  <p className="mb-2 text-sm font-semibold">{metricLabel}</p>
                  <LineChart series={[{ key: metric, label: metricLabel, color: "#e8553d", values: evolutionValues }]} labels={evolution.map((b) => b.label)} selectedIndex={bucketIndex} onSelect={setBucketIndex} />
                  {selectedBucket && bucketIndex != null ? (
                    <div className="mt-4 rounded-2xl bg-secondary/60 p-3 text-sm">
                      <p className="font-semibold">{evolutionKind === "week" ? `Semana de ${selectedBucket.label}` : selectedBucket.label}</p>
                      <p>{selectedBucket.count} experiências ({selectedBucket.shared} compartilhadas) · {hoursLabel(selectedBucket.personalMinutes)} · {selectedBucket.diversity} {selectedBucket.diversity === 1 ? "atividade diferente" : "atividades diferentes"}</p>
                    </div>
                  ) : (
                    <p className="mt-3 text-xs text-muted-foreground">Toque num ponto do gráfico para ver o valor exato.</p>
                  )}
                </Section>
                <Section title="Experiências por período">
                  <VBars bars={evolution.map((b) => ({ label: b.label, value: b.count, display: String(b.count) }))} selectedIndex={bucketIndex} onSelect={setBucketIndex} />
                </Section>
                <Section title="Histórico da distribuição" subtitle="Horas por categoria em cada período.">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[22rem] text-left text-xs">
                      <thead><tr className="text-muted-foreground"><th className="py-1 pr-2 font-medium">Período</th>{CATEGORY_ORDER.filter((k) => k !== "outro").map((k) => <th key={k} className="px-1 py-1 font-medium"><span className="mr-1 inline-block size-2 rounded-full" style={{ background: CATEGORY_META[k].color }} />{CATEGORY_META[k].short}</th>)}</tr></thead>
                      <tbody>
                        {evolution.map((b, i) => (
                          <tr key={`${b.label}-${i}`} className={cn("border-t", bucketIndex === i && "bg-secondary/60")}>
                            <td className="py-1.5 pr-2 font-semibold">{b.label}</td>
                            {CATEGORY_ORDER.filter((k) => k !== "outro").map((k) => <td key={k} className="px-1 py-1.5">{b.byCategory[k] > 0 ? hoursLabel(b.byCategory[k]) : "—"}</td>)}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Section>
                {all.filter((e) => e.status === "done").length < 4 && <p className="text-center text-xs text-muted-foreground">O histórico ainda é curto: os gráficos ficam mais completos conforme você registra.</p>}
              </TabsContent>
            </Tabs>
          )}
        </>
      )}

      <button type="button" onClick={openNew} aria-label="Registrar uma experiência" className="fixed bottom-[calc(env(safe-area-inset-bottom,0px)+5.5rem)] right-4 z-30 inline-flex items-center gap-2 rounded-full bg-ink px-5 py-3.5 text-sm font-semibold text-ink-foreground shadow-float transition active:scale-95">
        <Plus className="size-5" /> Registrar
      </button>

      <ExperienceSheet open={formOpen} onOpenChange={setFormOpen} draft={draft} />
      <span className="sr-only" aria-hidden="true"><Users /></span>
    </div>
  );
}
