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

export function AppShell({ children }: { children: ReactNode }) {
  const { data: isAdmin } = useQuery(isAdminQuery);
  const signOut = useSignOut();
  const linkBase =
    "flex items-center gap-3 rounded-full px-3.5 py-2.5 text-sm font-medium text-muted-foreground transition hover:bg-card hover:text-foreground";
  const linkActive = "bg-ink text-ink-foreground hover:bg-ink hover:text-ink-foreground shadow-card";

  return (
    <div className="min-h-dvh bg-background bg-canvas">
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

      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex items-center justify-between bg-background/70 px-5 py-3.5 backdrop-blur-xl lg:hidden">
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

      <main className="mx-auto w-full max-w-6xl px-4 pb-32 pt-5 lg:pl-72 lg:pr-8 lg:pb-12 lg:pt-10 xl:max-w-7xl">{children}</main>

      {/* Mobile floating pill nav (inspired by reference: circular buttons, Ink active, Coral center CTA) */}
      <nav
        aria-label="Principal"
        className="fixed inset-x-0 bottom-4 z-40 mx-auto flex w-fit items-center gap-2 rounded-full border border-card/80 bg-card/80 p-2 shadow-float backdrop-blur-xl lg:hidden"
      >
        {[
          { to: "/inicio" as const, label: "Início", icon: Home },
          { to: "/explorar" as const, label: "Explorar", icon: Map },
        ].map((i) => (
          <Link key={i.to} to={i.to} aria-label={i.label}>
            {({ isActive }) => (
              <span
                className={`grid size-12 place-items-center rounded-full transition active:scale-95 ${
                  isActive ? "bg-ink text-ink-foreground shadow-card" : "bg-card text-muted-foreground"
                }`}
              >
                <i.icon className="size-5" />
              </span>
            )}
          </Link>
        ))}

        <Link
          to="/agora"
          aria-label="RULIS Agora"
          className="grid size-12 place-items-center rounded-full bg-sunset text-primary-foreground shadow-glow transition active:scale-95"
        >
          <Plus className="size-5 stroke-[2.5]" />
        </Link>

        {[
          { to: "/agenda" as const, label: "Agenda", icon: CalendarDays },
          { to: "/social" as const, label: "Social", icon: Users },
        ].map((i) => (
          <Link key={i.to} to={i.to} aria-label={i.label}>
            {({ isActive }) => (
              <span
                className={`grid size-12 place-items-center rounded-full transition active:scale-95 ${
                  isActive ? "bg-ink text-ink-foreground shadow-card" : "bg-card text-muted-foreground"
                }`}
              >
                <i.icon className="size-5" />
              </span>
            )}
          </Link>
        ))}
      </nav>
    </div>
  );
}
