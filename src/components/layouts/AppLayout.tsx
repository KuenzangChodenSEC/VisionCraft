import { useState } from 'react';
import { Link, Outlet } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { SidebarNav } from './SidebarNav';
import { TopBar } from './TopBar';

export default function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen w-full">
      <aside className="hidden w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar md:flex">
        <div className="flex h-16 shrink-0 items-center gap-2.5 border-b border-sidebar-border px-5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-primary shadow-card">
            <Sparkles className="h-4 w-4 text-primary-foreground" />
          </span>
          <span className="truncate text-sm font-semibold tracking-tight text-sidebar-foreground">VisionCraft AI</span>
        </div>
        <div className="flex-1 overflow-y-auto px-3 py-4">
          <SidebarNav />
        </div>
        <div className="shrink-0 border-t border-sidebar-border p-3">
          <div className="rounded-lg border border-white/10 bg-white/5 p-3">
            <p className="text-xs font-medium text-sidebar-foreground">Free studio</p>
            <p className="mt-1 text-pretty text-[11px] leading-relaxed text-sidebar-foreground/55">
              No credits, no subscriptions. Every tool is unlocked.
            </p>
          </div>
        </div>
      </aside>

      <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
        <SheetContent side="left" className="w-72 border-sidebar-border bg-sidebar p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <div className="flex h-16 items-center gap-2.5 border-b border-sidebar-border px-5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-primary">
              <Sparkles className="h-4 w-4 text-primary-foreground" />
            </span>
            <Link to="/" onClick={() => setMenuOpen(false)} className="text-sm font-semibold text-sidebar-foreground">
              VisionCraft AI
            </Link>
          </div>
          <div className="px-3 py-4">
            <SidebarNav onNavigate={() => setMenuOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        <TopBar onOpenMenu={() => setMenuOpen(true)} />
        <main className="min-w-0 flex-1 px-4 py-6 md:px-8 md:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
