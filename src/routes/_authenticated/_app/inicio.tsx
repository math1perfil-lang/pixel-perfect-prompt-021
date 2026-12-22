import { useMemo } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useQuery } from "@tanstack/react-query";
import { ArrowRight, Calendar, CalendarClock, CalendarDays, ChevronRight, Clock, Radar, Star, Sun } from "lucide-react";
import { Button } from "@/components/ui/button";
import intervalSunset from "@/assets/interval-sunset.jpg.asset.json";
import { ActivityCard } from "@/components/rulis/ActivityCard";
import { EmptyState, ErrorBlock, HScroll, LoadingBlock, Section } from "@/components/rulis/common";
import { NowSuggestions } from "@/components/rulis/NowSuggestions";
import { OriginControl, WeatherChip } from "@/components/rulis/WeatherAndOrigin";
import { useRecoBase, type ScoredActivity } from "@/hooks/use-reco";
import { useFreeWindows } from "@/hooks/use-freetime";
import { supabase } from "@/integrations/supabase/client";
import { eventsQuery, profileQuery } from "@/lib/queries";
import { outsideTheBox } from "@/lib/recommend";
import { dateLabel } from "@/lib/format";
import { greeting, hhmm, minutesToLabel } from "@/lib/time";

export const Route = createFileRoute("/_authenticated/_app/inicio")({
  head: () => ({
    meta: [
      { title: "Início — RULIS" },
      { name: "description", content: "Seu painel de possibilidades para o tempo livre." },
      { property: "og:title", content: "Início — RULIS" },
      { property: "og:description", content: "Seu painel de possibilidades para o tempo livre." },
    ],
  }),
  component: Home,
});

/** Ícone do Meu Equilíbrio: uma gangorra em equilíbrio. Usa a cor do texto do card. */
function BalanceIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 200 160" fill="none" className={className} aria-hidden="true">
      <g stroke="currentColor" strokeWidth="11" strokeLinecap="round" strokeLinejoin="round">
        <path d="M28 55 H172" />
        <path d="M28 55 V43 M172 55 V43" />
        <path d="M17 43 H39 M161 43 H183" />
        <path d="M100 55 L75 116 H125 Z" />
        <path d="M100 55 V28" />
        <path d="M89 28 H111" />
        <path d="M75 116 H125" />
      </g>
    </svg>
  );
}

function localDayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * O rolê de hoje mais próximo: o primeiro que ainda não terminou e começa antes do fim do dia.
 * Só vale no dia dele; com vários no mesmo dia, mostra um de cada vez (o mais próximo).
 * Entram os que a pessoa agendou e os de convites aceitos (por ela ou pelo amigo), que viram evento de lazer na agenda.
 */
function todayRoleQuery(dayKey: string) {
  return queryOptions({
    queryKey: ["calendar", "today-role", dayKey],
    queryFn: async () => {
      const now = new Date();
      const endOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      const { data, error } = await supabase
        .from("user_calendar_events")
        .select("id,title,starts_at,ends_at,notes")
        .eq("kind", "leisure")
        .is("deleted_at", null)
        .gte("ends_at", now.toISOString())
        .lt("starts_at", endOfDay.toISOString())
        .order("starts_at", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return data;
    },
    staleTime: 15_000,
    refetchInterval: 5 * 60_000,
  });
}

/** Nome enxuto do lugar: só o que vem antes do primeiro " - " ou vírgula. */
function shortPlaceName(title: string): string {
  const first = title.split(/\s[-–—]\s|,/)[0]?.trim();
  return first ? first : title;
}

function startOfDay(date: Date): number {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
}

/** "Hoje", "Amanhã" ou o dia da semana ("Sexta") para qualquer outro dia. */
function roleDay(start: Date, now: Date): string {
  const days = Math.round((startOfDay(start) - startOfDay(now)) / 86_400_000);
  if (days === 0) return "Hoje";
  if (days === 1) return "Amanhã";
  const weekday = start.toLocaleDateString("pt-BR", { weekday: "long" }).split("-")[0] ?? "";
  return weekday.charAt(0).toUpperCase() + weekday.slice(1);
}

function Rail({ items, start }: { items: ScoredActivity[]; start?: Date }) {
  return (
    <HScroll>
      {items.map((s) => (
        <ActivityCard
          key={s.activity.id}
          activity={s.activity}
          reasons={s.reasons}
          distanceKm={s.distanceKm}
          travelMinutes={s.travelMinutes}
          defaultStart={start}
        />
      ))}
    </HScroll>
  );
}

function Home() {
  const { data: profile } = useQuery(profileQuery);
  const reco = useRecoBase();
  const free = useFreeWindows(7);
  const events = useQuery(eventsQuery);
  const now = new Date();
  const todayRole = useQuery(todayRoleQuery(localDayKey(now))).data ?? null;
  const next = free.windows[0];
  const first = profile?.full_name?.split(" ")[0] ?? "";
  const roleStart = todayRole ? new Date(todayRole.starts_at) : null;
  const ongoing = roleStart ? roleStart <= now : false;
  const companion = todayRole?.notes?.startsWith("Rolê com ") ? todayRole.notes.replace(/^Rolê com /, "com ") : null;

  const sections = useMemo(() => {
    if (!reco.ctx) return null;
    const all = reco.rank();
    const fitsNext = next ? reco.rank({ availableMinutes: next.minutes, when: next.start }).slice(0, 8) : [];
    const ids = (l: ScoredActivity[]) => new Set(l.map((s) => s.activity.id));
    const near = all.filter((s) => s.distanceKm != null && s.distanceKm <= 5).slice(0, 8);
    const forYou = all.filter((s) => reco.ctx!.interestGroups.has(s.activity.group_key)).slice(0, 8);
    const free = all.filter((s) => s.activity.price_level === 0 || s.activity.price_level === 1).slice(0, 8);
    const solo = all.filter((s) => s.activity.solo_friendly && s.activity.crowd === "reserved").slice(0, 8);
    const share = all.filter((s) => s.activity.vibe_tags.includes("friends") || s.activity.group_key === "gastronomia").slice(0, 8);
    const weekend = all.filter((s) => s.activity.duration_min_minutes >= 120).slice(0, 8);
    const obvious = outsideTheBox(all, { ...reco.ctx, when: now });
    void ids;
    return { all, fitsNext, near, forYou, free, solo, share, weekend, obvious };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reco.ctx, reco.activities, next?.start.getTime()]);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <WeatherChip />
      </div>
      <h1 className="text-[2.1rem] font-extrabold leading-tight md:text-5xl animate-rise">
        {/*
          Os três tracinhos ficam colados ao fim do nome, medidos em "em" (proporcionais à letra):
          afastados cerca de 0,8 do tamanho da fonte, com 1,15 de lado, subindo um pouco acima da linha.
        */}
        <span className="relative inline-block">
          {greeting(now)}, {first}.
          <svg
            aria-hidden="true"
            viewBox="0 0 100 100"
            fill="none"
            className="pointer-events-none absolute -top-[0.25em] left-full ml-[0.8em] size-[1.15em]"
          >
            <path d="M24 4 L3 54" stroke="#ee5c42" strokeWidth="9" strokeLinecap="round" />
            <path d="M33 67 L71 29" stroke="#f0724f" strokeWidth="9" strokeLinecap="round" />
            <path d="M43 95 L95 81" stroke="#f4965f" strokeWidth="9" strokeLinecap="round" />
          </svg>
        </span>
        {/* Sem rolê hoje, a pergunta continua aqui. */}
        {!todayRole && <span className="block text-muted-foreground">Qual seu próximo rolê?</span>}
      </h1>

      {/* Com rolê hoje, o nome do lugar (enxuto) e o dia + hora entram no lugar da pergunta, com atalho discreto para a agenda. */}
      {todayRole && roleStart && (
        <div className="mt-1 flex items-center justify-between gap-3 animate-rise">
          <div className="min-w-0">
            <p className="truncate text-[1.4rem] font-normal leading-tight text-muted-foreground md:text-3xl">{shortPlaceName(todayRole.title)}</p>
            <p className="mt-0.5 text-sm text-muted-foreground">
              <span className="font-medium text-primary">{ongoing ? "Agora" : `${roleDay(roleStart, now)} · ${hhmm(roleStart)}`}</span>
              {companion && <span> · {companion}</span>}
            </p>
          </div>
          <Link
            to="/agenda"
            aria-label="Abrir a agenda"
            className="grid size-9 shrink-0 place-items-center rounded-full bg-card text-muted-foreground shadow-card transition hover:-translate-y-0.5 hover:text-foreground active:scale-95"
          >
            <CalendarDays className="size-4" />
          </Link>
        </div>
      )}

      {/* "Distâncias a partir de…" e "usar minha localização" só aparecem sem rolê marcado para hoje. */}
      {!todayRole && (
        <div className="mt-3">
          <OriginControl />
        </div>
      )}

      {/* Next free time */}
      <div className="mt-6 grid gap-4 md:grid-cols-[1.3fr_1fr]">
        <div className="relative overflow-hidden rounded-[2rem] bg-ink bg-interval p-6 text-ink-foreground shadow-float animate-rise">
          <img
            src={intervalSunset.url}
            alt=""
            aria-hidden="true"
            loading="eager"
            width={1152}
            height={576}
            className="pointer-events-none absolute inset-0 size-full object-cover object-right opacity-85"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink via-ink/85 to-transparent"
          />
          <p className="relative flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-sun">
            <CalendarClock className="size-4" /> Seu próximo intervalo disponível
          </p>
          {free.isLoading ? (
            <p className="relative mt-3 opacity-70">Calculando…</p>
          ) : next ? (
            <div className="relative">
              <p className="mt-3 font-display text-3xl font-extrabold">{dateLabel(next.start, { weekday: "long", day: "numeric", month: "short" })}</p>
              <p className="mt-1 flex items-center gap-2 text-lg opacity-90">
                <Clock className="size-4 shrink-0 opacity-80" />
                <span>
                  {hhmm(next.start)} às {hhmm(next.end)} · {minutesToLabel(next.minutes)} disponíveis
                </span>
              </p>
              <Button asChild variant="hero" className="mt-5">
                <Link to="/agora" search={{ min: next.minutes, at: next.start.toISOString() }}>
                  Descobrir o que fazer <ArrowRight />
                </Link>
              </Button>
            </div>
          ) : (
            <div className="relative">
              <p className="mt-3 font-display text-2xl font-bold">
                {free.hasAvailability ? "Sua semana está cheia." : "Ainda não sabemos quando você está livre."}
              </p>
              <p className="mt-1 opacity-80">
                {free.hasAvailability
                  ? "Nenhum intervalo livre nos próximos 7 dias. Tudo bem — descansar também conta."
                  : "Conte seus horários livres e a gente encaixa os rolês."}
              </p>
              <Button asChild variant="hero" className="mt-5">
                <Link to="/tempo-livre">Configurar meu tempo livre</Link>
              </Button>
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-4">
          {/* Títulos sempre em uma linha só; o texto de apoio quebra ao lado da setinha. */}
          <Link to="/agora" className="relative flex min-h-[7.5rem] flex-col justify-between gap-1 overflow-hidden rounded-[2rem] bg-sunset p-4 text-primary-foreground shadow-glow transition hover:-translate-y-0.5">
            <Star className="size-6" />
            <div className="min-w-0">
              <p className="whitespace-nowrap font-display text-[1.05rem] font-extrabold leading-tight">RULIS Agora</p>
              <div className="mt-1 flex items-end justify-between gap-2">
                <p className="text-sm leading-snug opacity-90">Tenho um tempinho. E aí?</p>
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-foreground/20">
                  <ChevronRight className="size-4" />
                </span>
              </div>
            </div>
          </Link>
          {/* Meu Equilíbrio: como a pessoa vive o tempo além das obrigações. */}
          <Link to="/equilibrio" className="relative flex min-h-[7.5rem] flex-col justify-between gap-1 overflow-hidden rounded-[2rem] bg-lagoon-gradient p-4 text-lagoon-foreground shadow-card transition hover:-translate-y-0.5">
            <BalanceIcon className="h-7 w-[2.2rem]" />
            <div className="min-w-0">
              <p className="whitespace-nowrap font-display text-[1.05rem] font-extrabold leading-tight">Meu Equilíbrio</p>
              <div className="mt-1 flex items-end justify-between gap-2">
                <p className="text-sm leading-snug opacity-90">Como você vive seu tempo.</p>
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-card/70 text-foreground">
                  <ChevronRight className="size-4" />
                </span>
              </div>
            </div>
          </Link>
          {/* O card inteiro leva à página de planejamento do fim de semana. */}
          <Link to="/fim-de-semana" className="col-span-2 flex items-center justify-between gap-3 rounded-[2rem] bg-card p-4 shadow-card transition hover:-translate-y-0.5">
            <div className="flex items-center gap-3.5">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-primary-soft text-primary">
                <Calendar className="size-5" />
              </span>
              <div>
                <p className="font-display text-lg font-extrabold leading-snug">Sem planos pro fim de semana?</p>
                <p className="text-sm text-muted-foreground">Organize seu ritmo</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <Sun className="size-6 text-primary" />
              <ChevronRight className="size-4 text-muted-foreground" />
            </div>
          </Link>
        </div>
      </div>

      {/* Espaço maior entre o card do fim de semana e o bloco "Bora tomar um café?". */}
      <div className="mt-7">
        {/* Sugestão do momento (café da manhã, almoço, café da tarde, jantar ou bares). Ocupa o lugar do antigo "Nada dentro do seu raio e orçamento". */}
        <NowSuggestions />

        {reco.error ? (
          <ErrorBlock error={reco.error} />
        ) : sections && sections.all.length > 0 ? (
          <>
            {next && sections.fitsNext.length > 0 && (
              <Section title="Ideias para o seu próximo intervalo" subtitle={`Cabe em ${minutesToLabel(next.minutes)}, contando ida e volta.`}>
                <Rail items={sections.fitsNext} start={next.start} />
              </Section>
            )}
            {sections.forYou.length > 0 && (
              <Section title="Experiências que combinam com você">
                <Rail items={sections.forYou} />
              </Section>
            )}
            {sections.near.length > 0 && (
              <Section title="Tem coisa boa por perto" subtitle="Até 5 km de distância.">
                <Rail items={sections.near} />
              </Section>
            )}
            {sections.obvious && (
              <Section title="Saia do óbvio" subtitle="Uma ideia diferente do que você costuma escolher. Só se der vontade.">
                <div className="max-w-sm">
                  <ActivityCard
                    activity={sections.obvious.activity as ScoredActivity["activity"]}
                    reasons={["Encontramos uma experiência diferente do que você costuma escolher."]}
                    distanceKm={sections.obvious.distanceKm}
                    travelMinutes={sections.obvious.travelMinutes}
                    variant="grid"
                  />
                </div>
              </Section>
            )}
            {sections.free.length > 0 && (
              <Section title="Grátis ou quase">
                <Rail items={sections.free} />
              </Section>
            )}
            {sections.weekend.length > 0 && (
              <Section
                title="Seu fim de semana merece"
                action={
                  <Link to="/fim-de-semana" className="text-sm font-semibold text-primary">
                    Planejar
                  </Link>
                }
              >
                <Rail items={sections.weekend} />
              </Section>
            )}
            {sections.solo.length > 0 && (
              <Section title="Para fazer sozinho">
                <Rail items={sections.solo} />
              </Section>
            )}
            {sections.share.length > 0 && (
              <Section title="Para compartilhar">
                <Rail items={sections.share} />
              </Section>
            )}
            <Section title="Radar da cidade" subtitle="Eventos e programações cadastrados.">
              {events.isLoading ? (
                <LoadingBlock />
              ) : (events.data ?? []).length === 0 ? (
                <EmptyState icon={<Radar className="size-5" />} title="Nenhum evento cadastrado por enquanto">
                  Ainda não há fonte de eventos conectada. Quando a equipe cadastrar programações reais, elas aparecem aqui com data e origem.
                </EmptyState>
              ) : (
                <div className="grid gap-3 sm:grid-cols-2">
                  {events.data!.slice(0, 6).map((ev) => (
                    <div key={ev.id} className="rounded-3xl bg-card p-4 shadow-card">
                      <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                        {dateLabel(new Date(ev.starts_at), { weekday: "short", day: "numeric", month: "short" })} · {hhmm(new Date(ev.starts_at))}
                      </p>
                      <p className="mt-1 font-display text-lg font-bold">{ev.title}</p>
                      {ev.address && <p className="text-sm text-muted-foreground">{ev.address}</p>}
                      <p className="mt-2 text-xs text-muted-foreground">
                        Fonte: {ev.data_sources?.name ?? "cadastro da equipe"}
                        {ev.is_demo && " · demonstração"}
                      </p>
                      {ev.external_url && (
                        <a href={ev.external_url} target="_blank" rel="noreferrer" className="mt-2 inline-block text-sm font-semibold text-primary">
                          Ver detalhes
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Section>
          </>
        ) : null}
      </div>
    </div>
  );
}
