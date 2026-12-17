import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { CATEGORY_META, CATEGORY_ORDER, createExperience, deleteExperience, updateExperience, type CategoryKey, type ExperienceInput } from "@/lib/equilibrio";
import { cn } from "@/lib/utils";

export type ExperienceDraft = Partial<ExperienceInput> & { id?: string };

const DURATIONS = [30, 60, 120, 180, 240];
const pad = (n: number) => String(n).padStart(2, "0");
const toDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const toTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

function durationLabel(minutes: number) {
  return minutes < 60 ? `${minutes} min` : minutes % 60 === 0 ? `${minutes / 60} h` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

/** Registro rápido: poucos campos, e o resto é opcional. Serve também para editar e excluir. */
export function ExperienceSheet({ open, onOpenChange, draft }: { open: boolean; onOpenChange: (open: boolean) => void; draft: ExperienceDraft | null }) {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<CategoryKey>("lazer");
  const [date, setDate] = useState(toDate(new Date()));
  const [start, setStart] = useState("19:00");
  const [duration, setDuration] = useState(60);
  const [shared, setShared] = useState(false);
  const [participants, setParticipants] = useState("");
  const [place, setPlace] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  // Preenche o formulário toda vez que ele abre (novo registro, edição ou vindo de um lugar).
  useEffect(() => {
    if (!open) return;
    const startedAt = draft?.started_at ? new Date(draft.started_at) : null;
    const endedAt = draft?.ended_at ? new Date(draft.ended_at) : null;
    setTitle(draft?.title ?? "");
    setCategory(draft?.category ?? "lazer");
    setDate(startedAt ? toDate(startedAt) : toDate(new Date()));
    setStart(startedAt ? toTime(startedAt) : toTime(new Date(Date.now() - 60 * 60_000)));
    setDuration(startedAt && endedAt ? Math.max(5, Math.round((endedAt.getTime() - startedAt.getTime()) / 60_000)) : 60);
    setShared(draft?.shared ?? false);
    setParticipants((draft?.participants ?? []).join(", "));
    setPlace(draft?.place_name ?? "");
    setNote(draft?.note ?? "");
  }, [open, draft]);

  const refresh = () => qc.invalidateQueries({ queryKey: ["equilibrio"] });

  async function save() {
    const cleanTitle = title.trim();
    if (!cleanTitle) return toast.error("Dê um nome para a atividade.");
    const startedAt = new Date(`${date}T${start}:00`);
    if (Number.isNaN(startedAt.getTime())) return toast.error("Confira a data e o horário.");
    if (startedAt.getTime() > Date.now()) return toast.error("Só dá para registrar o que já aconteceu.");
    if (duration < 5 || duration > 24 * 60) return toast.error("A duração precisa ser entre 5 minutos e 24 horas.");
    const input: ExperienceInput = {
      title: cleanTitle.slice(0, 120),
      category,
      started_at: startedAt.toISOString(),
      ended_at: new Date(startedAt.getTime() + duration * 60_000).toISOString(),
      shared: shared || participants.trim().length > 0,
      participants: participants.split(",").map((p) => p.trim()).filter(Boolean).slice(0, 10),
      place_name: place.trim() ? place.trim().slice(0, 160) : null,
      place_id: draft?.place_id ?? null,
      note: note.trim() ? note.trim().slice(0, 500) : null,
      source_event_id: draft?.source_event_id ?? null,
      status: "done",
    };
    setBusy(true);
    try {
      if (draft?.id) await updateExperience(draft.id, input);
      else await createExperience(input);
      await refresh();
      toast.success(draft?.id ? "Registro atualizado" : "Experiência registrada");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? (/duplicate|unique/i.test(error.message) ? "Esse rolê já foi registrado." : error.message) : "Não foi possível salvar.");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!draft?.id) return;
    setBusy(true);
    try {
      await deleteExperience(draft.id);
      await refresh();
      toast.success("Registro excluído");
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Não foi possível excluir.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="max-h-[92dvh] overflow-y-auto rounded-t-[2rem]">
        <SheetHeader>
          <SheetTitle className="font-display text-2xl">{draft?.id ? "Editar registro" : "O que você viveu?"}</SheetTitle>
        </SheetHeader>
        <div className="space-y-5 px-4 pb-8">
          <div className="space-y-1.5">
            <label htmlFor="exp-title" className="text-sm font-semibold">Atividade</label>
            <Input id="exp-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="Ex.: Trilha da Lagoinha do Leste" />
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-semibold">Categoria</p>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_ORDER.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={category === key}
                  onClick={() => setCategory(key)}
                  className={cn("inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition", category === key ? "border-transparent bg-ink text-ink-foreground" : "bg-card")}
                >
                  <span className="size-2 rounded-full" style={{ background: CATEGORY_META[key].color }} />
                  {CATEGORY_META[key].short}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="exp-date" className="text-sm font-semibold">Dia</label>
              <Input id="exp-date" type="date" value={date} max={toDate(new Date())} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="exp-start" className="text-sm font-semibold">Começou às</label>
              <Input id="exp-start" type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-semibold">Duração aproximada</p>
            <div className="flex flex-wrap gap-2">
              {DURATIONS.map((minutes) => (
                <button key={minutes} type="button" aria-pressed={duration === minutes} onClick={() => setDuration(minutes)} className={cn("rounded-full border px-3 py-1.5 text-sm font-medium", duration === minutes ? "border-transparent bg-ink text-ink-foreground" : "bg-card")}>
                  {durationLabel(minutes)}
                </button>
              ))}
              <Input type="number" min={5} max={1440} step={5} value={duration} onChange={(e) => setDuration(Number(e.target.value) || 0)} className="h-9 w-24" aria-label="Duração em minutos" />
              <span className="self-center text-xs text-muted-foreground">min</span>
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-sm font-semibold">Foi...</p>
            <div className="grid grid-cols-2 gap-2">
              {[
                [false, "Só eu"],
                [true, "Com alguém"],
              ].map(([value, label]) => (
                <button key={String(label)} type="button" aria-pressed={shared === value} onClick={() => setShared(value as boolean)} className={cn("rounded-2xl border px-3 py-2.5 text-sm font-semibold", shared === value ? "border-transparent bg-ink text-ink-foreground" : "bg-card")}>
                  {label as string}
                </button>
              ))}
            </div>
            {shared && <Input value={participants} onChange={(e) => setParticipants(e.target.value)} placeholder="Com quem? (nomes separados por vírgula, opcional)" />}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-place" className="text-sm font-semibold">Onde <span className="font-normal text-muted-foreground">(opcional)</span></label>
            <Input id="exp-place" value={place} onChange={(e) => setPlace(e.target.value)} maxLength={160} placeholder="Ex.: Lagoinha do Leste" />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-note" className="text-sm font-semibold">Observação pessoal <span className="font-normal text-muted-foreground">(opcional, só você vê)</span></label>
            <textarea id="exp-note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} rows={2} className="w-full rounded-md border bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
          </div>

          <div className="flex gap-2">
            {draft?.id && (
              <Button variant="outline" className="text-destructive" disabled={busy} onClick={remove}>
                <Trash2 /> Excluir
              </Button>
            )}
            <Button variant="hero" className="flex-1" disabled={busy} onClick={save}>
              {busy && <Loader2 className="animate-spin" />} {draft?.id ? "Salvar alterações" : "Registrar"}
            </Button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  );
}
