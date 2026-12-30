import * as Sentry from "@sentry/react";
import { lazy, Suspense } from "react";
import { createRoot } from "react-dom/client";
import { AppWrapper } from "./components/common/PageMeta.tsx";
import "./index.css";

const App = lazy(() => import("./App.tsx"));
const hasSupabaseConfig = Boolean(
  import.meta.env.VITE_SUPABASE_URL?.trim() &&
    import.meta.env.VITE_SUPABASE_ANON_KEY?.trim(),
);

Sentry.init({
  dsn: import.meta.env['VITE_SENTRY_DSN'] as string | undefined,
  environment: import.meta.env.MODE,
});

createRoot(document.getElementById("root")!).render(
  <Sentry.ErrorBoundary fallback={<p>应用发生错误，请刷新页面重试</p>}>
    <AppWrapper>
      {hasSupabaseConfig ? (
        <Suspense
          fallback={
            <div className="flex min-h-screen items-center justify-center bg-background text-sm text-muted-foreground">
              Loading dashboard...
            </div>
          }
        >
          <App />
        </Suspense>
      ) : (
        <main className="flex min-h-screen items-center justify-center bg-background px-4 py-10 text-foreground">
          <section className="w-full max-w-xl rounded-2xl border border-border bg-card p-6 shadow-xl md:p-8">
            <h1 className="text-xl font-semibold">Supabase setup required</h1>
            <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
              The dashboard needs your Supabase project settings to start. Add these values to a{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 text-foreground">.env.local</code> file in the project
              folder:
            </p>
            <pre className="mt-4 overflow-x-auto rounded-lg bg-muted p-4 text-sm text-foreground">
              <code>{`VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key`}</code>
            </pre>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">
              Find these in your Supabase project settings, then stop and restart the Vite server. The anon or
              publishable key is intended for browser use; never put a service-role key here.
            </p>
          </section>
        </main>
      )}
    </AppWrapper>
  </Sentry.ErrorBoundary>
);
