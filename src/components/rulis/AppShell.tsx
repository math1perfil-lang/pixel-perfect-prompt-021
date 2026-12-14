import type { ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Bell,
  CalendarDays,
  Gift,
  Heart,
  Home,
  LogOut,
  Map,
  MessageCircle,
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
import { isAdminQuery, profileQuery } from "@/lib/queries";
import { unreadChatQuery, unreadNotificationsQuery } from "@/lib/chat";
import { useAvatarMap } from "@/lib/tribe";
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
  { to: "/mensagens", label: "Mensagens", icon: MessageCircle },
  { to: "/notificacoes", label: "Notificações", icon: Bell },
  { to: "/favoritos", label: "Favoritos", icon: Heart },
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
    <Link to={to} aria-label={label} preload="intent" className="relative grid place-items-center">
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

/** Ícone do topo com contador vermelho (mensagens ou notificações não lidas). */
function HeaderIcon({ to, label, icon: Icon, count }: { to: "/mensagens" | "/notificacoes"; label: string; icon: LucideIcon; count: number }) {
  return (
    <Link to={to} preload="intent" aria-label={count > 0 ? `${label}, ${count} novas` : label} className="relative grid size-10 place-items-center rounded-full bg-card text-foreground shadow-card">
      <Icon className="size-4" />
      {count > 0 && (
        <span className="absolute -right-1 -top-1 grid min-w-5 place-items-center rounded-full bg-destructive px-1 text-[11px] font-bold leading-5 text-white">
          {count > 99 ? "99+" : count}
        </span>
      )}
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const { data: isAdmin } = useQuery(isAdminQuery);
  const { data: profile } = useQuery(profileQuery);
  const chatUnread = useQuery(unreadChatQuery).data ?? 0;
  const notifUnread = useQuery(unreadNotificationsQuery).data ?? 0;
  const avatars = useAvatarMap([profile?.avatar_url]);
  const avatarUrl = profile?.avatar_url ? avatars[profile.avatar_url] : undefined;
  // resolvedLocation só muda quando a nova tela já foi montada: a barra reaparece na lista, não antes.
  const pathname = useRouterState({ select: (s) => s.resolvedLocation?.pathname ?? s.location.pathname });
  const inChat = /^\/mensagens\/[^/]+$/.test(pathname);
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
            <Link key={i.to} to={i.to} preload="intent" className={linkBase} activeProps={{ className: linkActive }}>
              <i.icon className="size-5" /> {i.label}
            </Link>
          ))}
        </nav>
        <p className="mb-2 mt-8 px-3.5 text-[11px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Recursos</p>
        <nav className="flex flex-col gap-1" aria-label="Recursos">
          {EXTRA.map((i) => (
            <Link key={i.to} to={i.to} preload="intent" className={linkBase} activeProps={{ className: linkActive }}>
              <i.icon className="size-5" /> {i.label}
            </Link>
          ))}
          {isAdmin && (
            <Link to="/admin" preload="intent" className={linkBase} activeProps={{ className: linkActive }}>
              <Shield className="size-5" /> Administração
            </Link>
          )}
        </nav>
        <button onClick={signOut} className={`${linkBase} mt-auto`}>
          <LogOut className="size-5" /> Sair
        </button>
      </aside>

      {/* Mobile top row: logo à esquerda; à direita, mensagens, notificações e o perfil com a foto */}
      <header className="relative z-20 flex items-center justify-between px-5 pb-2 pt-safe lg:hidden">
        <Link to="/inicio" preload="intent">
          <Logo />
        </Link>
        <div className="flex items-center gap-2">
          <HeaderIcon to="/mensagens" label="Mensagens" icon={MessageCircle} count={chatUnread} />
          <HeaderIcon to="/notificacoes" label="Notificações" icon={Bell} count={notifUnread} />
          <Link to="/perfil" preload="intent" aria-label="Meu perfil" className="grid size-10 place-items-center overflow-hidden rounded-full bg-ink text-ink-foreground shadow-card">
            {avatarUrl ? <img src={avatarUrl} alt="" className="size-full object-cover" referrerPolicy="no-referrer" /> : <User className="size-4" />}
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl px-4 pb-32 pt-3 lg:pl-72 lg:pr-8 lg:pb-12 lg:pt-10 xl:max-w-7xl">{children}</main>

      {/*
        Barra flutuante do celular: uma única base, com topo reto e curva apenas inferior.
        O contorno contínuo evita emendas entre o centro e as laterais. Some dentro de uma conversa.
      */}
      {!inChat && (
        <nav
          aria-label="Principal"
          className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom,0px)+0.5rem)] z-40 mx-auto h-[3.75rem] w-[min(83vw,23.75rem)] lg:hidden"
        >
          <svg aria-hidden="true" viewBox="0 0 380 67" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-0 h-[67px] w-full fill-card drop-shadow-[0_14px_22px_rgba(60,30,20,0.12)]">
            <path d="M30 0 H350 A30 30 0 0 1 350 60 H228 C212 60 210 67 190 67 C170 67 168 60 152 60 H30 A30 30 0 0 1 30 0 Z" />
          </svg>
          <div className="relative z-10 grid h-full grid-cols-5 items-center justify-items-center px-2">
            <NavItem to="/inicio" label="Início" icon={Home} />
            <NavItem to="/explorar" label="Explorar" icon={Map} />
            <Link
              to="/agora"
              aria-label="RULIS Agora"
              preload="intent"
              className="grid size-11 place-items-center rounded-full bg-sunset text-primary-foreground shadow-glow transition active:scale-95"
            >
              <Plus className="size-6 stroke-[2.5]" />
            </Link>
            <NavItem to="/agenda" label="Agenda" icon={CalendarDays} />
            <NavItem to="/social" label="Social" icon={Users} />
          </div>
        </nav>
      )}
    </div>
  );
}
