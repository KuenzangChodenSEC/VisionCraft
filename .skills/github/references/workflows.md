# Workflows

Read this whole file before writing any GitHub function, page, table or policy. It contains, in order:

- **Shared helpers**: function helpers (CORS, JSON responses, turning a `GitHubError` into a response) and the browser helper `callGitHubFunction` that shows connection guidance. Every app uses them.
- **Access control**: the administrator check every private function runs, and the feedback table policies. Needed for any app with sign-in or a public form.
- **Build-time repository lookup**: `github_repo_lookup`, a service-role-only function to learn the owner's repositories while building.
- **Issue board**: `github_issues`, an administrator board that lists, comments on and closes issues.
- **Feedback form that files issues**: the `feedback` table, the browser snippet, `file_feedback_issue` (files each saved submission once, at most 20 per hour) and the administrator-review variant.
- **Release page**: `github_releases`, a public changelog from one fixed public repository.

## Shared helpers

Copy [github-client.ts](github-client.ts) to `supabase/functions/_shared/github.ts`. Every browser-facing function starts with these helpers:

```ts
import { GitHubError } from "../_shared/github.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
const failure = (error: unknown) => {
  if (error instanceof GitHubError) return json({ error: { code: error.code, message: error.message } }, error.status);
  console.error(JSON.stringify({ functionFailure: String(error) }));
  return json({ error: { code: "INTERNAL_ERROR" } }, 500);
};
```

Send the browser only `{ error: { code, message } }`; the helper already logged GitHub's status for the owner. Do not set `verify_jwt = false`, and do not have browser code build an `Authorization` header from the publishable key.

On any non-2xx answer `supabase.functions.invoke` returns only a generic error, so pages call functions through one helper that reads the code:

```ts
// Browser
const GITHUB_GUIDANCE: Record<string, string> = {
  GITHUB_NOT_CONNECTED: "GitHub is not connected. The app owner connects or reconnects GitHub from the Skill tab in the editor's left sidebar.",
  GITHUB_AUTH_REJECTED: "GitHub rejected the request. Try again in a minute.",
  GITHUB_ACTION_NOT_ALLOWED: "This GitHub action is not available in MeDo apps.",
  GITHUB_NOT_FOUND: "This repository is not available to the connected GitHub account.",
  GITHUB_MOVED: "This repository was renamed or moved. The app owner updates the app to use its new name.",
  GITHUB_RATE_LIMITED: "GitHub is busy right now. Try again in a few minutes.",
  LOGIN_REQUIRED: "Sign in as the app administrator to do this.",
  FORBIDDEN: "Only the app administrator can do this.",
};

async function callGitHubFunction<T>(name: string, body?: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (!error) return data as T;
  let code = "INTERNAL_ERROR";
  let message = "";
  try {
    const payload = await error.context.json();
    code = payload?.error?.code ?? code;
    message = payload?.error?.message ?? "";
  } catch { /* keep INTERNAL_ERROR */ }
  throw Object.assign(new Error(GITHUB_GUIDANCE[code] ?? (message || "Something went wrong. Try again later.")), { code });
}
```

Show the thrown message where the feature would appear, and keep the rest of the page working. A Supabase anonymous session counts as a visitor.

## Access control

Use the login setup's roles (`profiles.role`). Check the profile policies after its roles/admin step:

```sql
select policyname, cmd, roles, qual, with_check from pg_policies
where schemaname = 'public' and tablename = 'profiles';
```

Ordinary users have no INSERT policy, and every UPDATE policy they match keeps `role` unchanged, as in `with check (role is not distinct from get_user_role(auth.uid()))`. `auth.uid() = id` alone, or a `role` default of `'admin'`, fails: fix it with a migration and check again.

Every administrator-only function runs this check first:

```ts
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

async function requireAdmin(req: Request) {
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  const jwt = req.headers.get("Authorization")?.replace("Bearer ", "") ?? "";
  const { data: { user } } = await admin.auth.getUser(jwt);
  if (!user || user.is_anonymous) return { response: json({ error: { code: "LOGIN_REQUIRED" } }, 401) };
  const { data: profile } = await admin.from("profiles").select("role").eq("id", user.id).maybeSingle();
  if (profile?.role !== "admin") return { response: json({ error: { code: "FORBIDDEN" } }, 403) };
  return { admin };
}
```

Feedback rows: visitors insert only (policy in SKILL.md, table in [Feedback form that files issues](#feedback-form-that-files-issues)). Administrators read them through an administrator-only policy, never `using (true)`:

```sql
drop policy if exists "admins read feedback" on public.feedback;
create policy "admins read feedback" on public.feedback for select to authenticated
  using (exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin'));
```

## Build-time repository lookup

Only for learning the owner's repositories while building, when your tools can call the app's deployed functions. It answers only the project's service role key, so browsers and visitors can never use it.

```ts
// github_repo_lookup/index.ts
import { GitHubError, getViewer, listRepositories } from "../_shared/github.ts";

Deno.serve(async (req) => {
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!serviceKey || req.headers.get("Authorization") !== `Bearer ${serviceKey}`) {
    return new Response(JSON.stringify({ error: { code: "FORBIDDEN" } }), { status: 403 });
  }
  try {
    const viewer = await getViewer();
    const { items } = await listRepositories({ perPage: 50 });
    return new Response(JSON.stringify({ login: viewer.login,
      repositories: items.map(({ fullName, private: isPrivate, defaultBranch }) => ({ fullName, private: isPrivate, defaultBranch })) }));
  } catch (error) {
    const code = error instanceof GitHubError ? error.code : "INTERNAL_ERROR";
    return new Response(JSON.stringify({ error: { code } }), { status: error instanceof GitHubError ? error.status : 500 });
  }
});
```

Match the repository the owner named. If the lookup answers `GITHUB_NOT_CONNECTED`, give the owner the connection steps from SKILL.md and continue building; ask for `owner/repo` in chat if needed. Never print the service role key, and never guess a repository.

## Issue board

An administrator board for one repository: list issues, read comments, comment, close or reopen. The repository is fixed in the function.

```ts
// github_issues/index.ts
import { addIssueComment, getIssue, issueNumber, listIssueComments, listIssues, updateIssue } from "../_shared/github.ts";
// corsHeaders, json, failure and requireAdmin from the sections above.

const OWNER = "acme";
const REPO = "website";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: { code: "METHOD_NOT_ALLOWED" } }, 405);
  try {
    const gate = await requireAdmin(req);
    if (gate.response) return gate.response;
    const body = await req.json().catch(() => ({}));
    switch (body?.op) {
      case "list": {
        const state = ["open", "closed", "all"].includes(body.state) ? body.state : "open";
        const page = Number.isInteger(body.page) && body.page > 0 ? body.page : 1;
        return json(await listIssues(OWNER, REPO, { state, page, perPage: 30 }));
      }
      case "detail": {
        const number = issueNumber(body.number);
        return json({ issue: await getIssue(OWNER, REPO, number), comments: (await listIssueComments(OWNER, REPO, number)).items });
      }
      // Writes: the page showed the exact text or change and the administrator confirmed it.
      case "comment":
        return json(await addIssueComment(OWNER, REPO, issueNumber(body.number), String(body.text ?? "")));
      case "set_state":
        if (body.state !== "open" && body.state !== "closed") return json({ error: { code: "INVALID_ARGUMENTS" } }, 400);
        return json(await updateIssue(OWNER, REPO, issueNumber(body.number), { state: body.state }));
      default:
        return json({ error: { code: "INVALID_ARGUMENTS" } }, 400);
    }
  } catch (error) {
    return failure(error);
  }
});
```

Render titles, bodies and comments as plain text or sanitized Markdown. Link each row to its `htmlUrl` so the administrator can open it on GitHub.

## Feedback form that files issues

Visitors submit feedback; the function files one issue per saved row from a fixed template, at most `ISSUES_PER_HOUR` per hour. The table, with the visitor policy from SKILL.md; only the function writes the `github_` columns:

```sql
create table if not exists public.feedback (
  id uuid primary key,
  email text,
  message text not null check (char_length(message) between 1 and 4000),
  created_at timestamptz not null default now(),
  github_filed_at timestamptz,
  github_issue_number integer,
  github_issue_url text
);
```

The browser creates the row ID itself and does not read the row back:

```ts
// Browser
const id = crypto.randomUUID();
const { error } = await supabase.from("feedback").insert({ id, email, message });
if (error) throw error;
await callGitHubFunction("file_feedback_issue", { id });
```

```ts
// file_feedback_issue/index.ts
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { createIssue, GitHubError, neutralizeMentions, quoteVisitorText } from "../_shared/github.ts";
// corsHeaders, json and failure from Shared helpers.

const OWNER = "acme";
const REPO = "website";
const ISSUES_PER_HOUR = 20;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: { code: "METHOD_NOT_ALLOWED" } }, 405);
  try {
    const { id } = await req.json().catch(() => ({}));
    if (typeof id !== "string" || !/^[0-9a-f-]{36}$/.test(id)) return json({ error: { code: "INVALID_ARGUMENTS" } }, 400);
    const db = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const release = { github_issue_number: null, github_filed_at: null };
    // Claim the row once: only a recent row that was never filed. A second call finds nothing to claim.
    const now = Date.now();
    const { data: claimed, error: claimError } = await db.from("feedback")
      .update({ github_issue_number: 0, github_filed_at: new Date(now).toISOString() })
      .eq("id", id).is("github_issue_number", null).gte("created_at", new Date(now - 10 * 60 * 1000).toISOString())
      .select("id, message").maybeSingle();
    if (claimError) throw claimError;
    if (!claimed) return json({ filed: false });
    // Hourly cap, counted after claiming so parallel calls cannot all slip under it.
    const { count, error: countError } = await db.from("feedback").select("id", { count: "exact", head: true })
      .gte("github_filed_at", new Date(now - 60 * 60 * 1000).toISOString());
    if (countError) throw countError;
    if ((count ?? 0) > ISSUES_PER_HOUR) {
      const { error } = await db.from("feedback").update(release).eq("id", id);
      if (error) throw error;
      return json({ filed: false, held: true }); // kept in the app; an administrator can file it later
    }
    const text = String(claimed.message ?? "").slice(0, 4000);
    try {
      const issue = await createIssue(OWNER, REPO, {
        title: `Feedback: ${neutralizeMentions(text.split("\n")[0].slice(0, 80)) || "(no subject)"}`,
        body: `${quoteVisitorText(text)}\n\n_Submitted through the app's feedback form._`,
        labels: ["feedback"],
      });
      const { error } = await db.from("feedback")
        .update({ github_issue_number: issue.number, github_issue_url: issue.htmlUrl }).eq("id", id);
      if (error) console.error(JSON.stringify({ feedbackSaveFailure: error.message }));
      return json({ filed: true });
    } catch (error) {
      // Release the claim only when GitHub certainly did not create the issue.
      if (error instanceof GitHubError && error.notSent) {
        const { error: releaseError } = await db.from("feedback").update(release).eq("id", id);
        if (releaseError) console.error(JSON.stringify({ feedbackReleaseFailure: releaseError.message }));
      }
      throw error;
    }
  } catch (error) {
    return failure(error);
  }
});
```

The page thanks the visitor whether `filed` is true or not; the submission is saved either way. The visitor's email stays in the app's table and is not copied into the issue: issues in a public repository are visible to everyone. The `feedback` label must exist in the repository, or drop it. Never return the issue URL of a private repository to visitors.

**Administrator review instead** (when the owner wants to read submissions before they reach GitHub): the form only inserts, and `file_feedback_issue` starts with `requireAdmin` from Access control, drops the 10-minute window and the hourly cap, and files the row the administrator picked after the page shows the exact title and body. Held rows (`github_issue_number is null`) appear in the same administrator list.

## Release page

A public changelog from one fixed **public** repository. Visitors send only an optional page number.

```ts
// github_releases/index.ts
import { getRepository, listReleases } from "../_shared/github.ts";
// corsHeaders, json and failure from Shared helpers.

const OWNER = "acme";
const REPO = "website"; // public repository chosen by the owner

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: corsHeaders });
  if (req.method !== "POST") return json({ error: { code: "METHOD_NOT_ALLOWED" } }, 405);
  try {
    const body = await req.json().catch(() => ({}));
    const page = Number.isInteger(body?.page) && body.page > 0 && body.page <= 50 ? body.page : 1;
    // Visitors never see a private repository, even if it was made private later.
    if ((await getRepository(OWNER, REPO)).private) return json({ error: { code: "FORBIDDEN" } }, 403);
    const { items, nextPage } = await listReleases(OWNER, REPO, { page, perPage: 10 });
    return json({ nextPage, releases: items.filter((r) => !r.draft)
      .map(({ tag, name, body: notes, publishedAt, htmlUrl }) => ({ tag, name, notes, publishedAt, htmlUrl })) });
  } catch (error) {
    return failure(error);
  }
});
```

Confirm with `github_repo_lookup` that the repository is public before building this; the function also refuses if it is private. Render release notes as sanitized Markdown with raw HTML disabled.
