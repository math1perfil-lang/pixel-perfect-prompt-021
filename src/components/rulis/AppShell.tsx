import type { ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  CalendarDays,
  Gift,
  Home,
  LogOut,
  Map,
  PiggyBank,
  Plus,
  Shield,
  Sparkles,
  Sun,
  User,
  Users,
  BookHeart,
  Clock,
  type LucideIcon,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { isAdminQuery } from "@/lib/queries";
import { Logo } from "./Logo";

const MAIN = [
  { to: "/inicio", label: "Início", icon: Home },
  { to: "/explorar", label: "Explorar", icon: Map },
  { to: "/agenda", label: "Agenda", icon: CalendarDays },
  { to: "/social", label: "Social", icon: Users },
  { to: "/perfil", label: "Perfil", icon: User },
] as const;

const EXTRA = [
  { to: "/agora", label: "RULIS Agora", icon: Sparkles },
  { to: "/surpresa", label: "Surpreenda-me", icon: Gift },
  { to: "/tempo-livre", label: "Meu tempo livre", icon: Clock },
  { to: "/fim-de-semana", label: "Meu fim de semana", icon: Sun },
  { to: "/meus-roles", label: "Meus rolês", icon: BookHeart },
  { to: "/orcamento", label: "Orçamento de lazer", icon: PiggyBank },
] as const;

export function useSignOut() {
  const qc = useQueryClient();
  const navigate = useNavigate();
  return async () => {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  };
}

/** Um ícone da barra inferior: círculo escuro quando ativo, com o traço laranja logo abaixo. */
function NavItem({ to, label, icon: Icon }: { to: "/inicio" | "/explorar" | "/agenda" | "/social"; label: string; icon: LucideIcon }) {
  return (
    <Link to={to} aria-label={label} className="relative grid place-items-center">
      {({ isActive }) => (
        <>
          <span
            className={`grid size-11 place-items-center rounded-full transition active:scale-95 ${
              isActive ? "bg-ink text-ink-foreground shadow-card" : "text-muted-foreground"
            }`}
          >
            <Icon className="size-5" />
          </span>
          {isActive && <span className="absolute left-1/2 top-[calc(100%+3px)] h-1 w-6 -translate-x-1/2 rounded-full bg-primary" />}
        </>
      )}
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { data: isAdmin } = useQuery(isAdminQuery);
  const signOut = useSignOut();
  const linkBase =
    "flex items-center gap-3 rounded-full px-3.5 py-2.5 text-sm font-medium text-muted-foreground transition hover:bg-card hover:text-foreground";
  const linkActive = "bg-ink text-ink-foreground hover:bg-ink hover:text-ink-foreground shadow-card";

  return (
    <div className="relative min-h-dvh overflow-x-clip bg-background bg-canvas">
      {/* Marca d'água do canto superior direito: uma onda suave em degradê pêssego, estendida sob a área do status. */}
      <svg
        aria-hidden="true"
        viewBox="0 0 320 330"
        fill="none"
        preserveAspectRatio="xMaxYMin meet"
        className="pointer-events-none absolute right-0 top-0 z-0 h-auto w-[44vw] max-w-[17rem] lg:hidden"
      >
        <defs>
          <linearGradient id="rulis-wave" x1="320" y1="0" x2="70" y2="300" gradientUnits="userSpaceOnUse">
            <stop offset="0" stopColor="#ffa07a" stopOpacity="0.75" />
            <stop offset="0.6" stopColor="#ffbd9c" stopOpacity="0.45" />
            <stop offset="1" stopColor="#ffd7c2" stopOpacity="0.08" />
          </linearGradient>
        </defs>
        <path d="M96 0 C70 56 104 112 178 148 C246 181 296 236 320 318 L320 0 Z" fill="url(#rulis-wave)" />
      </svg>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-border/60 bg-background/70 px-4 py-6 backdrop-blur-xl lg:flex">
        <Link to="/inicio" className="mb-8 px-2">
          <Logo />
        </Link>
        <nav className="flex flex-col gap-1" aria-label="Principal">
          {MAIN.map((i) => (
            <Link key={i.to} to={i.to} className={linkBase} activeProps={{ className: linkActive }}>
              <i.icon className="size-5" /> {i.label}
            </Link>
          ))}
        </nav>
        <p className="mb-2 mt-8 px-3.5 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Recursos</p>
        <nav className="flex flex-col gap-1" aria-label="Recursos">
          {EXTRA.map((i) => (
            <Link key={i.to} to={i.to} className={linkBase} activeProps={{ className: linkActive }}>
              <i.icon className="size-5" /> {i.label}
            </Link>
          ))}
          {isAdmin && (
            <Link to="/admin" className={linkBase} activeProps={{ className: linkActive }}>
              <Shield className="size-5" /> Administração
            </Link>
          )}
        </nav>
        <button onClick={signOut} className={`${linkBase} mt-auto`}>
          <LogOut className="size-5" /> Sair
        </button>
      </aside>

      {/* Mobile top row (no header bar — canvas and watermark flow to the top edge) */}
      <header className="relative z-20 flex items-center justify-between px-5 pb-2 pt-safe lg:hidden">
        <Link to="/inicio">
          <Logo />
        </Link>
        <div className="flex items-center gap-2">
          <Link to="/surpresa" aria-label="Surpreenda-me" className="grid size-10 place-items-center rounded-full bg-card text-foreground shadow-card">
            <Gift className="size-4" />
          </Link>
          <Link to="/perfil" aria-label="Meu perfil" className="grid size-10 place-items-center rounded-full bg-ink text-ink-foreground shadow-card">
            <User className="size-4" />
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-32 pt-3 lg:pl-72 lg:pr-8 lg:pb-12 lg:pt-10 xl:max-w-7xl">{children}</main>

      {/*
        Barra flutuante do celular. O formato é uma peça só: pílula com uma curva circular no meio
        (a "meia-lua"), que sobe e desce um pouco em volta do botão +. Os três pedaços (esquerda, centro e direita)
        têm a mesma cor e uma única sombra, aplicada ao conjunto, então não aparece emenda nem sombra separada.
      */}
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+0.5rem)] z-40 mx-auto h-[3.75rem] w-[min(83vw,23.75rem)] lg:hidden"
      >
        <div aria-hidden="true" className="absolute inset-0 flex items-center drop-shadow-[0_14px_22px_rgba(60,30,20,0.12)]">
          <div className="h-[60px] flex-1 rounded-l-full bg-card" />
          <svg viewBox="0 0 112 73" preserveAspectRatio="none" className="-mx-px h-[73px] w-[114px] shrink-0 fill-card">
            <path d="M0 6.5 H25 Q35.2 6.5 42.3 2.67 A36.5 36.5 0 0 1 69.7 2.67 Q76.8 6.5 87 6.5 H112 V66.5 H87 Q76.8 66.5 69.7 70.33 A36.5 36.5 0 0 1 42.3 70.33 Q35.2 66.5 25 66.5 H0 Z" />
          </svg>
          <div className="h-[60px] flex-1 rounded-r-full bg-card" />
        </div>
        <div className="relative z-10 grid h-full grid-cols-5 items-center justify-items-center px-2">
          <NavItem to="/inicio" label="Início" icon={Home} />
          <NavItem to="/explorar" label="Explorar" icon={Map} />
          <Link
            to="/agora"
            aria-label="RULIS Agora"
            className="grid size-11 place-items-center rounded-full bg-sunset text-primary-foreground shadow-glow transition active:scale-95"
          >
            <Plus className="size-6 stroke-[2.5]" />
          </Link>
          <NavItem to="/agenda" label="Agenda" icon={CalendarDays} />
          <NavItem to="/social" label="Social" icon={Users} />
        </div>
      </nav>
    </div>
  );
}
