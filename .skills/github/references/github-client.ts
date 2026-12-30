// Copy to supabase/functions/_shared/github.ts. Never import into browser code.
// Exports: GitHubError (code, status, notSent), repoName, issueNumber, neutralizeMentions, quoteVisitorText, getViewer,
// listRepositories, getRepository, listIssues, getIssue, listIssueComments, listPullRequests, listCommits,
// listReleases, createIssue, addIssueComment, updateIssue, and githubApi for other GitHub REST calls.
// Call GitHub only through these: they send the request through MeDo's Connect gateway with INTEGRATIONS_API_KEY,
// refuse the calls the platform does not allow, and never put a credential into errors or logs.
const GITHUB_API = "https://api-connect-github@app-gsqvqvdc0fsx-api-connect-github.gateway.appmedo.com";
const OWNER_OR_REPO = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,99})$/;
const MAX_RESPONSE_BYTES = 1024 * 1024;
const API_METHODS = new Set(["GET", "HEAD", "POST", "PATCH", "PUT", "DELETE"]);
const API_PATH = /^\/[A-Za-z0-9@%._~\/:+-]*$/;

// The platform refuses these calls; the table mirrors the gateway's rules (api-server GithubNativeProvider),
// one entry per rule. Paths match segment by segment, case-insensitively: "*" is one segment, a trailing "**"
// is zero or more, and a rule that blocks GET also blocks HEAD. "/repositories/{id}/..." is checked as "/repos/*/*/..." and
// "/organizations/{id}/..." as "/orgs/*/...". Checking here gives a clear error before the request leaves.
const ALL = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE"];
const WRITE = ["PUT", "POST", "PATCH", "DELETE"];
const BLOCKED: Array<[string, string[]]> = [
    ["/repos/*/*/contents/**", ["PUT", "DELETE"]],
    ["/repos/*/*/git/**", ["POST", "PATCH", "DELETE"]],
    ["/repos/*/*/merges", ["POST"]],
    ["/repos/*/*/merge-upstream", ["POST"]],
    ["/repos/*/*/pulls/*/merge", ["PUT"]],
    ["/repos/*/*/pulls/*/update-branch", ["PUT"]],
    ["/gists/**", WRITE],
    ["/graphql", ALL],
    ["/repos/*/*/tarball/**", ["GET", "HEAD"]],
    ["/repos/*/*/zipball/**", ["GET", "HEAD"]],
    ["/user/migrations/**", ALL],
    ["/orgs/*/migrations/**", ALL],
    ["/user/repos", ["POST"]],
    ["/orgs/*/repos", ["POST"]],
    ["/repos/*/*/forks", ["POST"]],
    ["/repos/*/*/generate", ["POST"]],
    ["/repos/*/*/transfer", ["POST"]],
    ["/repos/*/*", ["PATCH", "DELETE"]],
    ["/repos/*/*/keys/**", ALL],
    ["/repos/*/*/actions/secrets/**", ALL],
    ["/repos/*/*/dependabot/secrets/**", ALL],
    ["/repos/*/*/codespaces/secrets/**", ALL],
    ["/repos/*/*/environments/*/secrets/**", ALL],
    ["/orgs/*/actions/secrets/**", ALL],
    ["/orgs/*/dependabot/secrets/**", ALL],
    ["/orgs/*/codespaces/secrets/**", ALL],
    ["/user/codespaces/secrets/**", ALL],
    ["/repos/*/*/actions/runners/**", ALL],
    ["/orgs/*/actions/runners/**", ALL],
    ["/repos/*/*/hooks/**", ALL],
    ["/orgs/*/hooks/**", ALL],
    ["/repos/*/*/actions/variables/**", ALL],
    ["/repos/*/*/environments/*/variables/**", ALL],
    ["/orgs/*/actions/variables/**", ALL],
    ["/repos/*/*/collaborators/**", ["PUT", "DELETE"]],
    ["/repos/*/*/actions/permissions/**", WRITE],
    ["/orgs/*/actions/permissions/**", WRITE],
    ["/repos/*/*/vulnerability-alerts", WRITE],
    ["/repos/*/*/automated-security-fixes", WRITE],
    ["/repos/*/*/environments/**", WRITE],
    ["/repos/*/*/branches/**", WRITE],
    ["/repos/*/*/rulesets/**", WRITE],
    ["/orgs/*/rulesets/**", WRITE],
    ["/repos/*/*/actions/workflows/*/dispatches", ["POST"]],
    ["/repos/*/*/actions/workflows/*/enable", ["PUT"]],
    ["/repos/*/*/actions/workflows/*/disable", ["PUT"]],
    ["/repos/*/*/dispatches", ["POST"]],
    ["/repos/*/*/actions/runs/*/rerun", ["POST"]],
    ["/repos/*/*/actions/runs/*/rerun-failed-jobs", ["POST"]],
    ["/repos/*/*/actions/jobs/*/rerun", ["POST"]],
    ["/repos/*/*/deployments/**", WRITE],
];

export class GitHubError extends Error {
    code: string;
    status: number;
    // true only when GitHub certainly did not act: the request never left, the platform refused it,
    // or GitHub answered 4xx. Timeouts, 5xx and unreadable replies leave a write's outcome unknown.
    notSent: boolean;
    constructor(code: string, status: number, message: string, notSent = false) {
        super(message);
        this.code = code;
        this.status = status;
        this.notSent = notSent;
    }
}

export type GitHubRepository = {
    fullName: string; name: string; owner: string; private: boolean; description: string | null;
    htmlUrl: string; defaultBranch: string; stars: number; forks: number; openIssues: number; pushedAt: string | null;
};
export type GitHubIssue = {
    number: number; title: string; state: string; body: string; htmlUrl: string; labels: string[];
    author: string | null; assignees: string[]; comments: number; createdAt: string; updatedAt: string; closedAt: string | null;
};
export type GitHubPage<T> = { items: T[]; nextPage: number | null };

// Owner and repository names: letters, digits, ".", "_" and "-". Use this for every name that goes into a path.
export function repoName(value: unknown, name: string): string {
    if (typeof value !== "string" || !OWNER_OR_REPO.test(value) || value === "." || value === "..") {
        throw new GitHubError("INVALID_ARGUMENTS", 400, `${name} must be a GitHub owner or repository name`, true);
    }
    return value;
}

export function issueNumber(value: unknown, name = "issueNumber"): number {
    if (typeof value !== "number" || !Number.isInteger(value) || value < 1 || value > 1_000_000_000) {
        throw new GitHubError("INVALID_ARGUMENTS", 400, `${name} must be a positive whole number`, true);
    }
    return value;
}

// Visitor text in an issue must not notify GitHub users or teams: a zero-width space follows every "@",
// and "#" before a number, so "owner/repo#1" or "#1" does not link to or notify another issue.
export function neutralizeMentions(text: string): string {
    return text.replace(/@(?=[A-Za-z0-9])/g, "@\u200b").replace(/#(?=\d)/g, "#\u200b");
}

// Visitor text for an issue body: inside a fenced code block GitHub renders it verbatim, with no mentions,
// issue references, links or HTML. The fence is longer than any run of backticks in the text.
export function quoteVisitorText(text: string): string {
    const longest = Math.max(2, ...(text.match(/`+/g) ?? []).map((run) => run.length));
    const fence = "`".repeat(longest + 1);
    return `${fence}text\n${text.replace(/\r\n?/g, "\n")}\n${fence}`;
}

function gatewayToken(): string {
    const token = Deno.env.get("INTEGRATIONS_API_KEY")?.trim();
    if (!token) {
        throw new GitHubError("GITHUB_NOT_CONNECTED", 503,
            "GitHub is not available in this app yet. Ask the app owner to connect GitHub.", true);
    }
    return token;
}

function globMatches(pattern: string, segments: string[]): boolean {
    const parts = pattern.slice(1).split("/");
    for (let index = 0; index < parts.length; index++) {
        if (parts[index] === "**") return true;
        if (index >= segments.length || (parts[index] !== "*" && parts[index] !== segments[index])) return false;
    }
    return parts.length === segments.length;
}

function blocked(method: string, route: string): boolean {
    const path = route.replace(/\/{2,}/g, "/").replace(/\/+$/, "").toLowerCase()
        .replace(/^\/repositories\/[^/]+(?=\/|$)/, "/repos/_/_").replace(/^\/organizations\/[^/]+(?=\/|$)/, "/orgs/_");
    const segments = path.slice(1).split("/");
    return BLOCKED.some(([pattern, methods]) =>
        (methods.includes(method) || (method === "HEAD" && methods.includes("GET"))) && globMatches(pattern, segments));
}

// Platform throttling, a token the gateway is refreshing, and a GitHub 401 mean the request was not executed:
// wait as told (at most 5 seconds) and try once more.
function retryDelay(response: Response): number | null {
    const platformCode = response.headers.get("X-Medo-Connect-Error");
    const retryable = platformCode === "CONNECT_RATE_LIMITED" || platformCode === "CONNECT_UPSTREAM_UNAVAILABLE"
        || (!platformCode && response.status === 401);
    if (!retryable) return null;
    const seconds = Number(response.headers.get("retry-after"));
    return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 5) * 1000 : 1000;
}

async function request(method: string, path: string, body?: unknown, retried = false): Promise<{ data: unknown; headers: Headers }> {
    let response: Response;
    try {
        response = await fetch(`${GITHUB_API}${path}`, {
            method,
            redirect: "manual",
            headers: {
                "Accept": "application/vnd.github+json",
                "X-GitHub-Api-Version": "2022-11-28",
                "Content-Type": "application/json",
                "X-Gateway-Authorization": `Bearer ${gatewayToken()}`,
            },
            body: body === undefined ? undefined : JSON.stringify(body),
            signal: AbortSignal.timeout(15000),
        });
    } catch (error) {
        if (error instanceof GitHubError) throw error;
        throw new GitHubError("GITHUB_UNAVAILABLE", 503, "GitHub is temporarily unavailable. Try again later.");
    }
    const delay = retried ? null : retryDelay(response);
    if (delay !== null) {
        await response.body?.cancel();
        await new Promise((resolve) => setTimeout(resolve, delay));
        return request(method, path, body, true);
    }
    if (response.status >= 300 && response.status < 400) {
        await response.body?.cancel();
        // GitHub redirects a renamed or transferred repository; redirects are not followed.
        throw new GitHubError("GITHUB_MOVED", 404,
            "This repository was renamed or moved. Update the app to use its new name.", true);
    }
    const text = await response.text();
    if (text.length > MAX_RESPONSE_BYTES) {
        throw new GitHubError("GITHUB_INVALID_RESPONSE", 502, "GitHub returned an unexpectedly large response.");
    }
    let data: unknown = null;
    try {
        data = text ? JSON.parse(text) : null;
    } catch {
        data = null;
    }
    if (response.ok) return { data, headers: response.headers };

    // A platform refusal carries this header; the request never reached GitHub.
    const platformCode = response.headers.get("X-Medo-Connect-Error");
    // Server log only: GitHub's error text can echo repository or issue content.
    console.error(JSON.stringify({ githubFailure: { status: response.status, platformCode } }));
    if (platformCode === "CONNECT_PATH_NOT_ALLOWED" || platformCode === "CONNECT_RESOURCE_DELETE_NOT_ALLOWED") {
        throw new GitHubError("GITHUB_ACTION_NOT_ALLOWED", 403, "This GitHub action is not available in MeDo apps.", true);
    }
    if (platformCode === "CONNECT_BINDING_NOT_FOUND") {
        // Not connected, disconnected, or the platform found the GitHub authorization no longer valid.
        throw new GitHubError("GITHUB_NOT_CONNECTED", 503,
            "GitHub is not connected. The app owner connects or reconnects GitHub from the Skill tab in the editor's left sidebar.", true);
    }
    if (platformCode === "CONNECT_RATE_LIMITED") {
        throw new GitHubError("GITHUB_RATE_LIMITED", 429, "This app is sending too many GitHub requests. Try again in a minute.", true);
    }
    if (platformCode === "CONNECT_UPSTREAM_UNAVAILABLE") {
        throw new GitHubError("GITHUB_UNAVAILABLE", 503, "GitHub is temporarily unavailable. Try again shortly.", true);
    }
    if (platformCode === "CONNECT_CALLER_NOT_ALLOWED") {
        throw new GitHubError("GITHUB_CALLER_NOT_ALLOWED", 403, "This app is not allowed to call GitHub from here.", true);
    }
    if (platformCode === "CONNECT_INVALID_ARGUMENT") {
        throw new GitHubError("INVALID_ARGUMENTS", 400, "The GitHub request was malformed.", true);
    }
    if (platformCode) {
        throw new GitHubError("GITHUB_ERROR", 502, "GitHub could not be reached through MeDo. Try again later.", true);
    }
    if (response.status === 401) {
        // The platform checks the token within about a minute; if it is no longer valid, later calls get
        // CONNECT_BINDING_NOT_FOUND, which asks the owner to reconnect.
        throw new GitHubError("GITHUB_AUTH_REJECTED", 503, "GitHub rejected the request. Try again in a minute.", true);
    }
    if ((response.status === 403 || response.status === 429)
        && (response.headers.get("x-ratelimit-remaining") === "0" || response.headers.has("retry-after"))) {
        throw new GitHubError("GITHUB_RATE_LIMITED", 429, "GitHub's rate limit was reached. Try again later.", true);
    }
    if (response.status === 403 || response.status === 404) {
        // GitHub answers 404 for private repositories the connected account cannot see.
        throw new GitHubError("GITHUB_NOT_FOUND", 404,
            "The repository, issue or pull request was not found, or the connected GitHub account cannot see it.", true);
    }
    if (response.status >= 400 && response.status < 500) {
        throw new GitHubError("GITHUB_REJECTED", 400, "GitHub rejected the request.", true);
    }
    throw new GitHubError("GITHUB_ERROR", 502, "GitHub could not complete the request.");
}

function nextPage(headers: Headers): number | null {
    const match = /<[^>]*[?&]page=(\d+)[^>]*>;\s*rel="next"/.exec(headers.get("link") ?? "");
    return match ? Number(match[1]) : null;
}

function pageQuery(options: { page?: number; perPage?: number }, extra: Record<string, string> = {}): string {
    const perPage = options.perPage ?? 30;
    const page = options.page ?? 1;
    if (!Number.isInteger(perPage) || perPage < 1 || perPage > 100 || !Number.isInteger(page) || page < 1) {
        throw new GitHubError("INVALID_ARGUMENTS", 400, "perPage must be 1 to 100 and page a positive whole number", true);
    }
    return new URLSearchParams({ ...extra, per_page: String(perPage), page: String(page) }).toString();
}

// Any other GitHub REST call, e.g. githubApi("GET", `/repos/${owner}/${repo}/labels`).
// Pass owner and repository names through repoName() and numbers through issueNumber() before building the path.
export async function githubApi(method: string, path: string, body?: Record<string, unknown>): Promise<unknown> {
    const verb = typeof method === "string" ? method.toUpperCase() : "";
    if (!API_METHODS.has(verb)) {
        throw new GitHubError("INVALID_ARGUMENTS", 400, "method must be GET, HEAD, POST, PATCH, PUT or DELETE", true);
    }
    const [route, query = "", extra] = typeof path === "string" ? path.split("?") : [];
    if (typeof route !== "string" || !API_PATH.test(route) || extra !== undefined || /[#\s]/.test(query)
        || route.split("/").some((part) => part.startsWith(".")) || /%2e|%2f|%5c|%25/i.test(route)) {
        throw new GitHubError("INVALID_ARGUMENTS", 400, "path must be a GitHub REST path such as /repos/{owner}/{repo}", true);
    }
    if (blocked(verb, route)) {
        throw new GitHubError("GITHUB_ACTION_NOT_ALLOWED", 403, "This GitHub action is not available in MeDo apps.", true);
    }
    if (body !== undefined
        && (body === null || typeof body !== "object" || Array.isArray(body) || verb === "GET" || verb === "HEAD")) {
        throw new GitHubError("INVALID_ARGUMENTS", 400, "body must be a JSON object, and GET or HEAD takes no body", true);
    }
    return (await request(verb, path, body)).data;
}

function toRepository(repo: any): GitHubRepository {
    return {
        fullName: String(repo.full_name), name: String(repo.name), owner: String(repo.owner?.login ?? ""),
        private: repo.private === true, description: typeof repo.description === "string" ? repo.description : null,
        htmlUrl: String(repo.html_url), defaultBranch: String(repo.default_branch ?? ""),
        stars: Number(repo.stargazers_count ?? 0), forks: Number(repo.forks_count ?? 0),
        openIssues: Number(repo.open_issues_count ?? 0), pushedAt: repo.pushed_at ? String(repo.pushed_at) : null,
    };
}

function toIssue(issue: any): GitHubIssue {
    return {
        number: Number(issue.number), title: String(issue.title ?? ""), state: String(issue.state ?? ""),
        body: typeof issue.body === "string" ? issue.body : "", htmlUrl: String(issue.html_url),
        labels: Array.isArray(issue.labels) ? issue.labels.map((l: any) => String(l?.name ?? l)) : [],
        author: issue.user?.login ? String(issue.user.login) : null,
        assignees: Array.isArray(issue.assignees) ? issue.assignees.map((a: any) => String(a.login)) : [],
        comments: Number(issue.comments ?? 0), createdAt: String(issue.created_at), updatedAt: String(issue.updated_at),
        closedAt: issue.closed_at ? String(issue.closed_at) : null,
    };
}

function asArray(data: unknown): any[] {
    if (!Array.isArray(data)) throw new GitHubError("GITHUB_INVALID_RESPONSE", 502, "Unexpected GitHub response.");
    return data;
}

export async function getViewer(): Promise<{ login: string; name: string | null; htmlUrl: string }> {
    const { data } = await request("GET", "/user") as { data: any };
    return { login: String(data?.login ?? ""), name: data?.name ? String(data.name) : null, htmlUrl: String(data?.html_url ?? "") };
}

// Repositories the connected account can access, most recently pushed first. Includes private ones.
export async function listRepositories(options: { page?: number; perPage?: number } = {}): Promise<GitHubPage<GitHubRepository>> {
    const { data, headers } = await request("GET", `/user/repos?${pageQuery(options, { sort: "pushed" })}`);
    return { items: asArray(data).map(toRepository), nextPage: nextPage(headers) };
}

export async function getRepository(owner: string, repo: string): Promise<GitHubRepository> {
    const { data } = await request("GET", `/repos/${repoName(owner, "owner")}/${repoName(repo, "repo")}`);
    return toRepository(data);
}

// Issues only: GitHub's issue list also returns pull requests, which are dropped here.
export async function listIssues(owner: string, repo: string, options: {
    state?: "open" | "closed" | "all"; labels?: string[]; page?: number; perPage?: number;
} = {}): Promise<GitHubPage<GitHubIssue>> {
    const extra: Record<string, string> = { state: options.state ?? "open" };
    if (options.labels?.length) extra.labels = options.labels.join(",");
    const { data, headers } = await request("GET",
        `/repos/${repoName(owner, "owner")}/${repoName(repo, "repo")}/issues?${pageQuery(options, extra)}`);
    return { items: asArray(data).filter((i) => !i.pull_request).map(toIssue), nextPage: nextPage(headers) };
}

export async function getIssue(owner: string, repo: string, number: number): Promise<GitHubIssue> {
    const { data } = await request("GET", `/repos/${repoName(owner, "owner")}/${repoName(repo, "repo")}/issues/${issueNumber(number)}`);
    return toIssue(data);
}

export async function listIssueComments(owner: string, repo: string, number: number,
    options: { page?: number; perPage?: number } = {}): Promise<GitHubPage<{ id: number; author: string | null; body: string; createdAt: string; htmlUrl: string }>> {
    const { data, headers } = await request("GET",
        `/repos/${repoName(owner, "owner")}/${repoName(repo, "repo")}/issues/${issueNumber(number)}/comments?${pageQuery(options)}`);
    return {
        items: asArray(data).map((c) => ({ id: Number(c.id), author: c.user?.login ? String(c.user.login) : null,
            body: typeof c.body === "string" ? c.body : "", createdAt: String(c.created_at), htmlUrl: String(c.html_url) })),
        nextPage: nextPage(headers),
    };
}

export async function listPullRequests(owner: string, repo: string, options: {
    state?: "open" | "closed" | "all"; page?: number; perPage?: number;
} = {}) {
    const { data, headers } = await request("GET",
        `/repos/${repoName(owner, "owner")}/${repoName(repo, "repo")}/pulls?${pageQuery(options, { state: options.state ?? "open" })}`);
    return {
        items: asArray(data).map((p) => ({ number: Number(p.number), title: String(p.title ?? ""), state: String(p.state),
            draft: p.draft === true, merged: Boolean(p.merged_at), author: p.user?.login ? String(p.user.login) : null,
            head: String(p.head?.ref ?? ""), base: String(p.base?.ref ?? ""), htmlUrl: String(p.html_url),
            createdAt: String(p.created_at), updatedAt: String(p.updated_at) })),
        nextPage: nextPage(headers),
    };
}

export async function listCommits(owner: string, repo: string, options: { branch?: string; page?: number; perPage?: number } = {}) {
    const extra: Record<string, string> = {};
    if (options.branch) extra.sha = options.branch;
    const { data, headers } = await request("GET",
        `/repos/${repoName(owner, "owner")}/${repoName(repo, "repo")}/commits?${pageQuery(options, extra)}`);
    return {
        items: asArray(data).map((c) => ({ sha: String(c.sha), message: String(c.commit?.message ?? ""),
            author: c.author?.login ? String(c.author.login) : (c.commit?.author?.name ? String(c.commit.author.name) : null),
            date: String(c.commit?.author?.date ?? ""), htmlUrl: String(c.html_url) })),
        nextPage: nextPage(headers),
    };
}

export async function listReleases(owner: string, repo: string, options: { page?: number; perPage?: number } = {}) {
    const { data, headers } = await request("GET",
        `/repos/${repoName(owner, "owner")}/${repoName(repo, "repo")}/releases?${pageQuery(options)}`);
    return {
        items: asArray(data).map((r) => ({ id: Number(r.id), tag: String(r.tag_name ?? ""), name: String(r.name ?? r.tag_name ?? ""),
            body: typeof r.body === "string" ? r.body : "", draft: r.draft === true, prerelease: r.prerelease === true,
            publishedAt: r.published_at ? String(r.published_at) : null, htmlUrl: String(r.html_url) })),
        nextPage: nextPage(headers),
    };
}

// Writes: the page shows the exact text and the user confirms first. Send once; never retry when notSent is false.
export async function createIssue(owner: string, repo: string, issue: { title: string; body?: string; labels?: string[] }): Promise<GitHubIssue> {
    if (typeof issue.title !== "string" || !issue.title.trim() || issue.title.length > 256) {
        throw new GitHubError("INVALID_ARGUMENTS", 400, "title must be 1 to 256 characters", true);
    }
    if (issue.body !== undefined && (typeof issue.body !== "string" || issue.body.length > 60000)) {
        throw new GitHubError("INVALID_ARGUMENTS", 400, "body must be text of at most 60,000 characters", true);
    }
    const { data } = await request("POST", `/repos/${repoName(owner, "owner")}/${repoName(repo, "repo")}/issues`,
        { title: issue.title, body: issue.body ?? "", ...(issue.labels?.length ? { labels: issue.labels } : {}) });
    return toIssue(data);
}

export async function addIssueComment(owner: string, repo: string, number: number, body: string) {
    if (typeof body !== "string" || !body.trim() || body.length > 60000) {
        throw new GitHubError("INVALID_ARGUMENTS", 400, "body must be 1 to 60,000 characters", true);
    }
    const { data } = await request("POST",
        `/repos/${repoName(owner, "owner")}/${repoName(repo, "repo")}/issues/${issueNumber(number)}/comments`, { body }) as { data: any };
    return { id: Number(data?.id), htmlUrl: String(data?.html_url ?? "") };
}

export async function updateIssue(owner: string, repo: string, number: number,
    change: { state?: "open" | "closed"; title?: string; labels?: string[]; assignees?: string[] }): Promise<GitHubIssue> {
    const { data } = await request("PATCH",
        `/repos/${repoName(owner, "owner")}/${repoName(repo, "repo")}/issues/${issueNumber(number)}`, change);
    return toIssue(data);
}
