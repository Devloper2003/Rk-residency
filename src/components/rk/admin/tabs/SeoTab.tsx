"use client";

/**
 * SeoTab — Admin → SEO Manager.
 *
 * Sub-modules (spec):
 *   • Overview        — counts + quick health
 *   • Pages           — per-page editor: 14 SEO fields per page (Static Pages,
 *                       Rooms, Blog, Offers, Experiences, Locations) with
 *                       Google search preview, char counters and live warnings
 *   • Global SEO      — site-wide default title/description/OG image
 *   • Schema          — JSON-LD type toggles (Hotel/Organization/WebSite/FAQ/
 *                       BlogPosting/Breadcrumb/WebPage)
 *   • Redirects       — 301/302 rules (applied by middleware)
 *   • Audit Dashboard — missing/duplicate titles & descriptions, missing H1,
 *                       missing alt, missing canonical, invalid schema,
 *                       broken links, noindex-in-sitemap, redirect chains
 *
 * Data: GET/POST/DELETE /api/admin/seo · GET /api/admin/seo/audit ·
 *       CRUD /api/admin/redirects (all verifyAdmin, Bearer via adminFetch).
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Search, Globe, Save, RotateCcw, AlertTriangle, CheckCircle2, Info, XCircle,
  Link2, Network, ScanSearch, ArrowRight, Trash2, Plus, ToggleLeft, ToggleRight,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { LoadingSpinner, ErrorState, adminFetch } from "./_shared";

type SeoMeta = {
  pageKey: string;
  seoTitle: string | null; metaDescription: string | null;
  focusKeyword: string | null; secondaryKeywords: string | null;
  customH1: string | null; canonicalUrl: string | null;
  robotsIndex: boolean; robotsFollow: boolean;
  ogTitle: string | null; ogDescription: string | null;
  ogImage: string | null; twitterImage: string | null;
  imageAltText: string | null;
};
type PageDef = {
  pageKey: string; path: string; kind: string; group: string; label: string;
  defaultTitle: string; defaultDescription: string; defaultImage?: string;
  defaultH1?: string; article?: boolean; meta: SeoMeta | null;
};
type AuditIssue = { severity: "error" | "warning" | "info"; category: string; pageKey?: string; path?: string; message: string };
type RedirectRule = { id: string; sourcePath: string; targetPath: string; statusCode: number; isActive: boolean; notes?: string | null };

const TITLE_MAX = 60;
const DESC_MAX = 155;
const GROUPS = ["Static Pages", "Rooms", "Blog", "Offers", "Experiences", "Locations"] as const;
const SUBTABS = [
  { id: "overview", label: "Overview", icon: Globe },
  { id: "pages", label: "Pages", icon: Search },
  { id: "global", label: "Global", icon: Globe },
  { id: "schema", label: "Schema", icon: Network },
  { id: "redirects", label: "Redirects", icon: ArrowRight },
  { id: "audit", label: "Audit", icon: ScanSearch },
] as const;
type SubTab = (typeof SUBTABS)[number]["id"];

const emptyForm = {
  seoTitle: "", metaDescription: "", focusKeyword: "", secondaryKeywords: "",
  customH1: "", canonicalUrl: "", robotsIndex: true, robotsFollow: true,
  ogTitle: "", ogDescription: "", ogImage: "", twitterImage: "", imageAltText: "",
};
type FormState = typeof emptyForm;

function charBadge(value: string, max: number) {
  const n = [...value].length;
  const over = n > max;
  return (
    <span className={`font-display text-[10px] ${over ? "text-marsala" : n > max * 0.9 ? "text-gold-deep" : "text-teal"}`}>
      {n}/{max}{over ? " — too long" : ""}
    </span>
  );
}

export function SeoTab() {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pages, setPages] = useState<PageDef[]>([]);
  const [global, setGlobal] = useState({ metaTitle: "", metaDescription: "", ogImage: "" });
  const [schemaToggles, setSchemaToggles] = useState<Record<string, boolean>>({});
  const [sub, setSub] = useState<SubTab>("overview");
  const [activeKey, setActiveKey] = useState<string>("home");
  const [form, setForm] = useState<FormState>(emptyForm);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [groupFilter, setGroupFilter] = useState<(typeof GROUPS)[number] | "All">("All");

  // Audit + redirects state
  const [audit, setAudit] = useState<{ generatedAt: string; summary: { checkedPages: number; errors: number; warnings: number; info: number }; issues: AuditIssue[] } | null>(null);
  const [auditing, setAuditing] = useState(false);
  const [rules, setRules] = useState<RedirectRule[]>([]);
  const [newRule, setNewRule] = useState({ sourcePath: "", targetPath: "", statusCode: "301" });

  // IMPORTANT: adminFetch THROWS on 4xx/5xx responses (it only returns null
  // for 401-after-logout and dead-network cases). An unhandled throw here
  // used to skip setLoading(false) entirely — the tab spun forever with no
  // error message and no retry (owner-reported bug). Every await below is
  // therefore wrapped, and failures surface as an error card with a Retry
  // button instead of an eternal spinner.
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await adminFetch<{ pages: PageDef[]; global: { metaTitle: string; metaDescription: string; ogImage: string }; schemaToggles: Record<string, boolean>; degraded?: string[] }>("/api/admin/seo");
      if (data) {
        setPages(data.pages || []);
        setGlobal({ metaTitle: data.global?.metaTitle || "", metaDescription: data.global?.metaDescription || "", ogImage: data.global?.ogImage || "" });
        setSchemaToggles(data.schemaToggles || {});
        if (data.degraded?.length) {
          toast.info(`Live data for ${data.degraded.join(", ")} could not be read right now — the built-in pages are still shown.`);
        }
      } else {
        setLoadError("The server did not return SEO data. Your admin session may have expired — sign in again, or press retry.");
      }
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : "Failed to load SEO data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const active = pages.find((p) => p.pageKey === activeKey) || pages[0];

  // Load the selected page into the editor (DB values first, then defaults).
  useEffect(() => {
    if (!active) return;
    const m = active.meta;
    setForm({
      ...emptyForm,
      seoTitle: m?.seoTitle || active.defaultTitle || "",
      metaDescription: m?.metaDescription || active.defaultDescription || "",
      focusKeyword: m?.focusKeyword || "",
      secondaryKeywords: m?.secondaryKeywords ? safeJoin(m.secondaryKeywords) : "",
      customH1: m?.customH1 || active.defaultH1 || "",
      canonicalUrl: m?.canonicalUrl || "",
      robotsIndex: m ? m.robotsIndex : true,
      robotsFollow: m ? m.robotsFollow : true,
      ogTitle: m?.ogTitle || "",
      ogDescription: m?.ogDescription || "",
      ogImage: m?.ogImage || active.defaultImage || "",
      twitterImage: m?.twitterImage || "",
      imageAltText: m?.imageAltText || "",
    });
    setDirty(false);
  }, [activeKey, pages.length]);

  const shownPages = useMemo(() => (groupFilter === "All" ? pages : pages.filter((p) => p.group === groupFilter)), [pages, groupFilter]);

  // Live Google preview + warnings (spec: SEO preview with char counts)
  const previewTitle = form.seoTitle || active?.defaultTitle || "";
  const previewDesc = form.metaDescription || active?.defaultDescription || "";
  const warnings = useMemo(() => {
    const w: string[] = [];
    if ([...previewTitle].length > TITLE_MAX) w.push(`Title is ${[...previewTitle].length} chars — Google truncates around ${TITLE_MAX}.`);
    if ([...previewDesc].length > DESC_MAX) w.push(`Description is ${[...previewDesc].length} chars — Google truncates around ${DESC_MAX}.`);
    if ([...previewTitle].length < 25) w.push("Title is short — aim for 30–60 chars with the page's main keyword.");
    if ([...previewDesc].length < 70) w.push("Description is short — aim for 120–155 chars with a call to action.");
    if (form.canonicalUrl && !/^https?:\/\//i.test(form.canonicalUrl) && !form.canonicalUrl.startsWith("/")) w.push("Canonical should be an absolute URL or a site path starting with \"/\".");
    if (active?.meta && !active.meta.robotsIndex) w.push("This page is set to noindex — it will be excluded from sitemap.xml and may drop out of Google.");
    return w;
  }, [previewTitle, previewDesc, form.canonicalUrl, active]);

  const savePage = async () => {
    if (!active) return;
    setSaving(true);
    try {
      const res = await adminFetch<{ ok: boolean }>("/api/admin/seo", {
        method: "POST",
        body: JSON.stringify({ action: "page", pageKey: active.pageKey, ...form }),
      });
      if (res?.ok) {
        toast.success("SEO saved — live on the website");
        setDirty(false);
        load();
      } else toast.error("Save failed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const resetPage = async () => {
    if (!active) return;
    try {
      const res = await adminFetch<{ ok: boolean }>(`/api/admin/seo?pageKey=${encodeURIComponent(active.pageKey)}`, { method: "DELETE" });
      if (res?.ok) {
        toast.success("Reverted to built-in defaults");
        load();
      } else toast.error("Reset failed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Reset failed");
    }
  };

  const saveGlobal = async (key: string, value: string) => {
    try {
      const res = await adminFetch<{ ok: boolean }>("/api/admin/seo", { method: "POST", body: JSON.stringify({ action: "global", key, value }) });
      if (res?.ok) toast.success("Global SEO saved");
      else toast.error("Save failed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
    }
  };

  const toggleSchema = async (key: string, enabled: boolean) => {
    setSchemaToggles((s) => ({ ...s, [key]: enabled }));
    try {
      const res = await adminFetch<{ ok: boolean }>("/api/admin/seo", { method: "POST", body: JSON.stringify({ action: "schema", key, enabled }) });
      if (res?.ok) toast.success(`Schema ${enabled ? "enabled" : "disabled"}`);
      else { toast.error("Save failed"); setSchemaToggles((s) => ({ ...s, [key]: !enabled })); }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Save failed");
      setSchemaToggles((s) => ({ ...s, [key]: !enabled }));
    }
  };

  const runAudit = async () => {
    setAuditing(true);
    try {
      const data = await adminFetch<{ generatedAt: string; summary: { checkedPages: number; errors: number; warnings: number; info: number }; issues: AuditIssue[] }>("/api/admin/seo/audit");
      if (data) { setAudit(data); setSub("audit"); }
      else toast.error("Audit failed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Audit failed");
    } finally {
      setAuditing(false);
    }
  };

  const loadRules = useCallback(async () => {
    try {
      const data = await adminFetch<{ rules: RedirectRule[] }>("/api/admin/redirects");
      if (data) setRules(data.rules || []);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Redirect rules could not be loaded");
    }
  }, []);

  const addRule = async () => {
    try {
      const res = await adminFetch<{ ok: boolean; error?: string }>("/api/admin/redirects", {
        method: "POST",
        body: JSON.stringify({ ...newRule, statusCode: Number(newRule.statusCode) }),
      });
      if (res?.ok) { toast.success("Redirect live (up to ~5 min cache)"); setNewRule({ sourcePath: "", targetPath: "", statusCode: "301" }); loadRules(); }
      else toast.error(res?.error || "Create failed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Create failed");
    }
  };

  const deleteRule = async (id: string) => {
    try {
      const res = await adminFetch<{ ok: boolean }>(`/api/admin/redirects?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res?.ok) { toast.success("Redirect removed"); setRules((rs) => rs.filter((r) => r.id !== id)); }
      else toast.error("Delete failed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Delete failed");
    }
  };

  const createLocation = async (slugInput: string) => {
    const slug = slugInput.trim().toLowerCase().replace(/\s+/g, "-").replace(/[^a-z0-9-]/g, "");
    if (!slug) { toast.error("Enter a slug, e.g. near-iskcon-temple"); return; }
    try {
      const res = await adminFetch<{ ok: boolean }>("/api/admin/seo", {
        method: "POST",
        body: JSON.stringify({ action: "page", pageKey: `location:${slug}`, robotsIndex: true, robotsFollow: true }),
      });
      if (res?.ok) {
        toast.success(`Location landing page created: /location/${slug}`);
        await load();
        setActiveKey(`location:${slug}`);
        setSub("pages");
      } else toast.error("Create failed");
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Create failed");
    }
  };

  if (loading) return <LoadingSpinner />;
  // First-load failure: show a real error card with Retry — never an infinite
  // spinner. If pages were already loaded once, keep showing the (possibly
  // stale) data and only surface the error through the banner below.
  if (loadError && pages.length === 0) {
    return <ErrorState title="SEO data could not be loaded" message={`${loadError} — press retry, or reload the console if it keeps failing.`} onRetry={() => load()} />;
  }

  const configured = pages.filter((p) => p.meta).length;
  const noindexCount = pages.filter((p) => p.meta && !p.meta.robotsIndex).length;
  const groupsPresent = Array.from(new Set(pages.map((p) => p.group)));

  return (
    <div className="space-y-6">
      {/* Header + sub-tab nav */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-xl font-semibold text-charcoal">SEO Manager</h2>
          <p className="font-display text-xs text-charcoal-soft">Database-driven on-page SEO — admin values override code defaults.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {SUBTABS.map((t) => (
            <button
              key={t.id}
              onClick={() => setSub(t.id)}
              className={`flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 font-display text-xs font-semibold transition-all ${
                sub === t.id ? "border-teal bg-teal text-ivory" : "border-charcoal/15 bg-white text-charcoal-soft hover:border-teal/40"
              }`}
            >
              <t.icon className="h-3.5 w-3.5" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* ---------------- OVERVIEW ---------------- */}
      {sub === "overview" && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-2xl border border-charcoal/10 bg-white p-4">
              <div className="font-serif text-2xl font-bold text-charcoal">{pages.length}</div>
              <div className="font-display text-[10px] uppercase tracking-wider text-charcoal-soft">Manageable pages</div>
            </div>
            <div className="rounded-2xl border border-charcoal/10 bg-white p-4">
              <div className="font-serif text-2xl font-bold text-teal">{configured}</div>
              <div className="font-display text-[10px] uppercase tracking-wider text-charcoal-soft">With saved overrides</div>
            </div>
            <div className="rounded-2xl border border-charcoal/10 bg-white p-4">
              <div className="font-serif text-2xl font-bold text-marsala">{noindexCount}</div>
              <div className="font-display text-[10px] uppercase tracking-wider text-charcoal-soft">Set to noindex</div>
            </div>
            <div className="rounded-2xl border border-charcoal/10 bg-white p-4">
              <div className="font-serif text-2xl font-bold text-charcoal">{rules.length}</div>
              <div className="font-display text-[10px] uppercase tracking-wider text-charcoal-soft">Active redirects</div>
            </div>
          </div>
          <div className="rounded-2xl border border-teal/25 bg-teal/5 p-5">
            <h3 className="font-serif text-base font-semibold text-charcoal">How it works</h3>
            <ul className="mt-2 space-y-1.5 font-display text-sm text-charcoal-soft">
              <li>• Values saved here are stored in the database (SeoMeta) and <strong>override the built-in defaults</strong> on the live site — in the server HTML, not just after hydration.</li>
              <li>• Every page always keeps a unique, self-referencing canonical unless you set a custom one.</li>
              <li>• noindex pages are automatically excluded from sitemap.xml; drafts and scheduled posts are always noindex.</li>
              <li>• Focus/secondary keywords are editorial management fields — Google does not use meta keywords for ranking.</li>
            </ul>
            <Button onClick={runAudit} disabled={auditing} className="mt-4 rounded-full bg-teal px-5 py-2 text-ivory hover:bg-teal-deep">
              <ScanSearch className="mr-2 h-4 w-4" /> {auditing ? "Auditing…" : "Run SEO audit"}
            </Button>
          </div>
        </div>
      )}

      {/* ---------------- PAGES ---------------- */}
      {sub === "pages" && active && (
        <div className="grid gap-6 lg:grid-cols-[290px_1fr]">
          {/* Page list */}
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {(["All", ...groupsPresent] as const).map((g) => (
                <button
                  key={g}
                  onClick={() => setGroupFilter(g as (typeof GROUPS)[number] | "All")}
                  className={`rounded-full border px-2.5 py-1 font-display text-[10px] font-semibold ${groupFilter === g ? "border-teal bg-teal text-ivory" : "border-charcoal/15 bg-white text-charcoal-soft"}`}
                >
                  {g}
                </button>
              ))}
            </div>
            <div className="max-h-[560px] overflow-y-auto rounded-2xl border border-charcoal/10 bg-white">
              {shownPages.map((p) => (
                <button
                  key={p.pageKey}
                  onClick={() => setActiveKey(p.pageKey)}
                  className={`block w-full border-b border-charcoal/5 px-3.5 py-2.5 text-left transition-colors ${p.pageKey === activeKey ? "bg-teal/10" : "hover:bg-charcoal/5"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-xs font-semibold text-charcoal">{p.label}</span>
                    {p.meta ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal" /> : <Info className="h-3.5 w-3.5 shrink-0 text-charcoal/30" />}
                  </div>
                  <div className="font-display text-[10px] text-charcoal-soft">{p.path}</div>
                </button>
              ))}
            </div>
            {active?.group === "Locations" && (
              <LocationCreator onCreate={createLocation} />
            )}
            {groupFilter !== "Locations" && (
              <div className="rounded-2xl border border-dashed border-charcoal/20 bg-white p-3">
                <LocationCreator onCreate={createLocation} />
              </div>
            )}
          </div>

          {/* Editor */}
          <div className="space-y-5">
            {/* Google preview */}
            <div className="rounded-2xl border border-charcoal/10 bg-white p-4">
              <div className="mb-2 flex items-center gap-2">
                <Search className="h-4 w-4 text-teal" />
                <span className="font-display text-xs font-semibold uppercase tracking-wider text-charcoal-soft">Google preview — {active.pageKey}</span>
              </div>
              <div className="rounded-xl bg-white p-3 font-sans" style={{ maxWidth: 620 }}>
                <div className="text-[11px] text-[#4d5156]">{`https://www.rkresidencyvrindavan.in${active.path}`}</div>
                <div className="mt-0.5 text-lg leading-snug text-[#1a0dab] hover:underline" style={{ display: "-webkit-box", WebkitLineClamp: 1, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                  {previewTitle || "Untitled page"}
                </div>
                <div className="mt-0.5 text-[13px] leading-snug text-[#4d5156]" style={{ display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                  {previewDesc || "No description set."}
                </div>
              </div>
              {warnings.length > 0 && (
                <div className="mt-3 space-y-1.5">
                  {warnings.map((w, i) => (
                    <div key={i} className="flex items-start gap-2 rounded-lg bg-gold/10 px-3 py-1.5 font-display text-xs text-gold-deep">
                      <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {w}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 14 SEO fields */}
            <div className="rounded-2xl border border-charcoal/10 bg-white p-5">
              <h3 className="font-serif text-base font-semibold text-charcoal">SEO fields</h3>
              <div className="mt-4 grid gap-4">
                <div>
                  <div className="flex items-center justify-between"><Label className="font-display text-[11px] uppercase tracking-wider text-charcoal-soft">SEO title</Label>{charBadge(form.seoTitle, TITLE_MAX)}</div>
                  <Input value={form.seoTitle} onChange={(e) => { setForm({ ...form, seoTitle: e.target.value }); setDirty(true); }} className="mt-1" placeholder={active.defaultTitle} />
                </div>
                <div>
                  <div className="flex items-center justify-between"><Label className="font-display text-[11px] uppercase tracking-wider text-charcoal-soft">Meta description</Label>{charBadge(form.metaDescription, DESC_MAX)}</div>
                  <Textarea rows={3} value={form.metaDescription} onChange={(e) => { setForm({ ...form, metaDescription: e.target.value }); setDirty(true); }} className="mt-1" placeholder={active.defaultDescription} />
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label className="font-display text-[11px] uppercase tracking-wider text-charcoal-soft">Focus keyword</Label>
                    <Input value={form.focusKeyword} onChange={(e) => { setForm({ ...form, focusKeyword: e.target.value }); setDirty(true); }} className="mt-1" placeholder="e.g. hotels near iskcon vrindavan" />
                  </div>
                  <div>
                    <Label className="font-display text-[11px] uppercase tracking-wider text-charcoal-soft">Secondary keywords (comma-separated)</Label>
                    <Input value={form.secondaryKeywords} onChange={(e) => { setForm({ ...form, secondaryKeywords: e.target.value }); setDirty(true); }} className="mt-1" placeholder="vrindavan family hotel, satvik hotel vrindavan" />
                  </div>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label className="font-display text-[11px] uppercase tracking-wider text-charcoal-soft">Custom H1</Label>
                    <Input value={form.customH1} onChange={(e) => { setForm({ ...form, customH1: e.target.value }); setDirty(true); }} className="mt-1" placeholder={active.defaultH1 || "Page heading"} />
                  </div>
                  <div>
                    <Label className="font-display text-[11px] uppercase tracking-wider text-charcoal-soft">Canonical URL (empty = self)</Label>
                    <Input value={form.canonicalUrl} onChange={(e) => { setForm({ ...form, canonicalUrl: e.target.value }); setDirty(true); }} className="mt-1" placeholder={`https://www.rkresidencyvrindavan.in${active.path}`} />
                  </div>
                </div>
                <div className="flex flex-wrap gap-3">
                  <button onClick={() => { setForm({ ...form, robotsIndex: !form.robotsIndex }); setDirty(true); }} className="flex items-center gap-2 rounded-full border border-charcoal/15 px-3 py-1.5 font-display text-xs font-semibold text-charcoal">
                    {form.robotsIndex ? <ToggleRight className="h-4 w-4 text-teal" /> : <ToggleLeft className="h-4 w-4 text-marsala" />}
                    index / noindex: <span className={form.robotsIndex ? "text-teal" : "text-marsala"}>{form.robotsIndex ? "index" : "noindex"}</span>
                  </button>
                  <button onClick={() => { setForm({ ...form, robotsFollow: !form.robotsFollow }); setDirty(true); }} className="flex items-center gap-2 rounded-full border border-charcoal/15 px-3 py-1.5 font-display text-xs font-semibold text-charcoal">
                    {form.robotsFollow ? <ToggleRight className="h-4 w-4 text-teal" /> : <ToggleLeft className="h-4 w-4 text-marsala" />}
                    follow / nofollow: <span className={form.robotsFollow ? "text-teal" : "text-marsala"}>{form.robotsFollow ? "follow" : "nofollow"}</span>
                  </button>
                </div>
                <div className="mt-1 border-t border-charcoal/10 pt-3">
                  <div className="font-display text-[11px] font-semibold uppercase tracking-wider text-gold-deep">Open Graph (social share)</div>
                  <div className="mt-3 grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label className="font-display text-[11px] uppercase tracking-wider text-charcoal-soft">OG title</Label>
                      <Input value={form.ogTitle} onChange={(e) => { setForm({ ...form, ogTitle: e.target.value }); setDirty(true); }} className="mt-1" placeholder="Defaults to SEO title" />
                    </div>
                    <div>
                      <Label className="font-display text-[11px] uppercase tracking-wider text-charcoal-soft">OG description</Label>
                      <Input value={form.ogDescription} onChange={(e) => { setForm({ ...form, ogDescription: e.target.value }); setDirty(true); }} className="mt-1" placeholder="Defaults to meta description" />
                    </div>
                  </div>
                  <div className="mt-4 grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label className="font-display text-[11px] uppercase tracking-wider text-charcoal-soft">OG image</Label>
                      <Input value={form.ogImage} onChange={(e) => { setForm({ ...form, ogImage: e.target.value }); setDirty(true); }} className="mt-1" placeholder={active.defaultImage || "/images/hero-vrindavan.webp"} />
                    </div>
                    <div>
                      <Label className="font-display text-[11px] uppercase tracking-wider text-charcoal-soft">Twitter card image</Label>
                      <Input value={form.twitterImage} onChange={(e) => { setForm({ ...form, twitterImage: e.target.value }); setDirty(true); }} className="mt-1" placeholder="Defaults to OG image" />
                    </div>
                  </div>
                  <div className="mt-4">
                    <Label className="font-display text-[11px] uppercase tracking-wider text-charcoal-soft">Image alt text</Label>
                    <Input value={form.imageAltText} onChange={(e) => { setForm({ ...form, imageAltText: e.target.value }); setDirty(true); }} className="mt-1" placeholder="Describe the page's social image" />
                  </div>
                </div>
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Button onClick={savePage} disabled={saving} className="rounded-full bg-teal px-5 py-2 text-ivory hover:bg-teal-deep">
                  <Save className="mr-2 h-4 w-4" /> {saving ? "Saving…" : "Save SEO"}
                </Button>
                <Button onClick={resetPage} variant="outline" className="rounded-full border-charcoal/20 px-4 py-2">
                  <RotateCcw className="mr-2 h-4 w-4" /> Reset to defaults
                </Button>
                {dirty && <span className="font-display text-xs text-gold-deep">Unsaved changes</span>}
                {active.meta && !dirty && <span className="font-display text-xs text-teal">Saved overrides active</span>}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ---------------- GLOBAL ---------------- */}
      {sub === "global" && (
        <div className="max-w-2xl space-y-4 rounded-2xl border border-charcoal/10 bg-white p-5">
          <h3 className="font-serif text-base font-semibold text-charcoal">Global SEO</h3>
          <p className="font-display text-xs text-charcoal-soft">Site-wide defaults used by the root layout (pages that don&apos;t define their own metadata). Per-page values in Pages always win.</p>
          <div>
            <div className="flex items-center justify-between"><Label className="font-display text-[11px] uppercase tracking-wider text-charcoal-soft">Default site title</Label>{charBadge(global.metaTitle, TITLE_MAX)}</div>
            <Input value={global.metaTitle} onChange={(e) => setGlobal({ ...global, metaTitle: e.target.value })} className="mt-1" placeholder="Hotel near Banke Bihari Mandir, Vrindavan | RK Residency" />
          </div>
          <div>
            <div className="flex items-center justify-between"><Label className="font-display text-[11px] uppercase tracking-wider text-charcoal-soft">Default meta description</Label>{charBadge(global.metaDescription, DESC_MAX)}</div>
            <Textarea rows={3} value={global.metaDescription} onChange={(e) => setGlobal({ ...global, metaDescription: e.target.value })} className="mt-1" placeholder="A peaceful, family-friendly stay 1.6 km from ISKCON Vrindavan…" />
          </div>
          <div>
            <Label className="font-display text-[11px] uppercase tracking-wider text-charcoal-soft">Default social share image (path or URL)</Label>
            <Input value={global.ogImage} onChange={(e) => setGlobal({ ...global, ogImage: e.target.value })} className="mt-1" placeholder="/images/hero-vrindavan.webp" />
          </div>
          <Button
            onClick={async () => {
              await saveGlobal("meta_title", global.metaTitle);
              await saveGlobal("meta_description", global.metaDescription);
              await saveGlobal("og_image_url", global.ogImage);
            }}
            className="rounded-full bg-teal px-5 py-2 text-ivory hover:bg-teal-deep"
          >
            <Save className="mr-2 h-4 w-4" /> Save Global SEO
          </Button>
        </div>
      )}

      {/* ---------------- SCHEMA ---------------- */}
      {sub === "schema" && (
        <div className="max-w-2xl space-y-4 rounded-2xl border border-charcoal/10 bg-white p-5">
          <h3 className="font-serif text-base font-semibold text-charcoal">Schema Management</h3>
          <p className="font-display text-xs text-charcoal-soft">
            JSON-LD structured data blocks and where they render. Toggles apply immediately (server-rendered HTML).
            Schema uses ONLY verified business data — the Hotel rating comes from the verified Google Business Profile figures.
          </p>
          <div className="divide-y divide-charcoal/10">
            {Object.entries(schemaToggles).map(([key, on]) => (
              <div key={key} className="flex items-center justify-between py-3">
                <div>
                  <div className="font-display text-sm font-semibold text-charcoal">{schemaLabel(key)}</div>
                  <div className="font-display text-[10px] text-charcoal-soft">{key}</div>
                </div>
                <button
                  onClick={() => toggleSchema(key, !on)}
                  className={`flex items-center gap-2 rounded-full px-3 py-1.5 font-display text-xs font-semibold ${on ? "bg-teal/10 text-teal" : "bg-marsala/10 text-marsala"}`}
                >
                  {on ? <ToggleRight className="h-4 w-4" /> : <ToggleLeft className="h-4 w-4" />}
                  {on ? "ON" : "OFF"}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---------------- REDIRECTS ---------------- */}
      {sub === "redirects" && (
        <div className="space-y-5">
          <div className="rounded-2xl border border-charcoal/10 bg-white p-5">
            <h3 className="font-serif text-base font-semibold text-charcoal">Add 301 / 302 redirect</h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_90px_auto]">
              <div>
                <Label className="font-display text-[10px] uppercase tracking-wider text-charcoal-soft">Old path (source)</Label>
                <Input value={newRule.sourcePath} onChange={(e) => setNewRule({ ...newRule, sourcePath: e.target.value })} className="mt-1" placeholder="/old-page" />
              </div>
              <div>
                <Label className="font-display text-[10px] uppercase tracking-wider text-charcoal-soft">New path or full URL</Label>
                <Input value={newRule.targetPath} onChange={(e) => setNewRule({ ...newRule, targetPath: e.target.value })} className="mt-1" placeholder="/new-page" />
              </div>
              <div>
                <Label className="font-display text-[10px] uppercase tracking-wider text-charcoal-soft">Code</Label>
                <select value={newRule.statusCode} onChange={(e) => setNewRule({ ...newRule, statusCode: e.target.value })} className="mt-1 h-9 w-full rounded-md border border-input bg-transparent px-2 font-display text-xs">
                  <option value="301">301</option>
                  <option value="302">302</option>
                </select>
              </div>
              <div className="flex items-end">
                <Button onClick={addRule} className="rounded-full bg-teal px-4 py-2 text-ivory hover:bg-teal-deep">
                  <Plus className="mr-1.5 h-4 w-4" /> Add
                </Button>
              </div>
            </div>
            <p className="mt-2 font-display text-[10px] text-charcoal-soft">Applied in production middleware (cached up to 5 minutes). Chain-loops are blocked by the audit.</p>
          </div>

          <div className="overflow-hidden rounded-2xl border border-charcoal/10 bg-white">
            <div className="border-b border-charcoal/10 bg-charcoal/5 px-4 py-2 font-display text-[11px] font-semibold uppercase tracking-wider text-charcoal-soft">
              Active &amp; inactive rules ({rules.length})
            </div>
            {rules.length === 0 && <div className="px-4 py-6 text-center font-display text-sm text-charcoal-soft">No redirects yet.</div>}
            {rules.map((r) => (
              <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 border-b border-charcoal/5 px-4 py-3">
                <div className="flex flex-wrap items-center gap-2 font-display text-sm">
                  <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${r.statusCode === 301 ? "bg-teal/10 text-teal" : "bg-gold/15 text-gold-deep"}`}>{r.statusCode}</span>
                  <span className="font-semibold text-charcoal">{r.sourcePath}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-charcoal-soft" />
                  <span className="text-charcoal-soft">{r.targetPath}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`rounded-full px-2 py-0.5 font-display text-[10px] font-semibold ${r.isActive ? "bg-teal/10 text-teal" : "bg-charcoal/10 text-charcoal-soft"}`}>{r.isActive ? "active" : "off"}</span>
                  <button
                    onClick={async () => {
                      try {
                        const res = await adminFetch<{ ok: boolean }>("/api/admin/redirects", { method: "PATCH", body: JSON.stringify({ id: r.id, isActive: !r.isActive }) });
                        if (res?.ok) { toast.success(r.isActive ? "Redirect disabled" : "Redirect enabled"); loadRules(); } else toast.error("Failed");
                      } catch (e) {
                        toast.error(e instanceof Error ? e.message : "Failed");
                      }
                    }}
                    className="rounded-full border border-charcoal/15 px-2.5 py-1 font-display text-[10px] font-semibold text-charcoal-soft hover:border-teal/40"
                  >
                    {r.isActive ? "Disable" : "Enable"}
                  </button>
                  <button onClick={() => deleteRule(r.id)} className="rounded-full border border-marsala/30 px-2.5 py-1 font-display text-[10px] font-semibold text-marsala hover:bg-marsala/10">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---------------- AUDIT ---------------- */}
      {sub === "audit" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-serif text-base font-semibold text-charcoal">SEO Audit Dashboard</h3>
              {audit && (
                <p className="font-display text-xs text-charcoal-soft">
                  Last run {new Date(audit.generatedAt).toLocaleString("en-IN")} · {audit.summary.checkedPages} pages checked
                </p>
              )}
            </div>
            <Button onClick={runAudit} disabled={auditing} className="rounded-full bg-teal px-5 py-2 text-ivory hover:bg-teal-deep">
              <ScanSearch className="mr-2 h-4 w-4" /> {auditing ? "Auditing…" : audit ? "Re-run audit" : "Run audit"}
            </Button>
          </div>

          {!audit && !auditing && (
            <div className="rounded-2xl border border-dashed border-charcoal/20 bg-white p-8 text-center font-display text-sm text-charcoal-soft">
              Run the audit to scan every page for missing/duplicate titles &amp; descriptions, missing H1s and alt text,
              missing canonicals, invalid schema, broken internal links, noindex pages in the sitemap, and redirect chains.
            </div>
          )}

          {audit && (
            <>
              <div className="grid gap-4 sm:grid-cols-3">
                <div className={`rounded-2xl border p-4 ${audit.summary.errors ? "border-marsala/30 bg-marsala/5" : "border-teal/25 bg-teal/5"}`}>
                  <div className="flex items-center gap-2">
                    {audit.summary.errors ? <XCircle className="h-4 w-4 text-marsala" /> : <CheckCircle2 className="h-4 w-4 text-teal" />}
                    <span className="font-serif text-2xl font-bold text-charcoal">{audit.summary.errors}</span>
                  </div>
                  <div className="font-display text-[10px] uppercase tracking-wider text-charcoal-soft">Errors</div>
                </div>
                <div className="rounded-2xl border border-gold/30 bg-gold/5 p-4">
                  <div className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-gold-deep" /><span className="font-serif text-2xl font-bold text-charcoal">{audit.summary.warnings}</span></div>
                  <div className="font-display text-[10px] uppercase tracking-wider text-charcoal-soft">Warnings</div>
                </div>
                <div className="rounded-2xl border border-charcoal/10 bg-white p-4">
                  <div className="flex items-center gap-2"><Info className="h-4 w-4 text-teal" /><span className="font-serif text-2xl font-bold text-charcoal">{audit.summary.info}</span></div>
                  <div className="font-display text-[10px] uppercase tracking-wider text-charcoal-soft">Info</div>
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-charcoal/10 bg-white">
                {audit.issues.length === 0 && (
                  <div className="px-4 py-8 text-center font-display text-sm text-teal">All clear — no issues found.</div>
                )}
                {audit.issues.map((i, idx) => (
                  <div key={idx} className="flex items-start gap-3 border-b border-charcoal/5 px-4 py-3">
                    {i.severity === "error" ? <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-marsala" /> : i.severity === "warning" ? <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-gold-deep" /> : <Info className="mt-0.5 h-4 w-4 shrink-0 text-teal" />}
                    <div>
                      <span className="font-display text-[10px] font-bold uppercase tracking-wider text-charcoal-soft">{i.category}</span>
                      <div className="font-display text-sm text-charcoal">{i.message}</div>
                      {(i.pageKey || i.path) && <div className="font-display text-[10px] text-charcoal-soft">{i.pageKey ? `${i.pageKey} · ` : ""}{i.path || ""}</div>}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function LocationCreator({ onCreate }: { onCreate: (slug: string) => void }) {
  const [slug, setSlug] = useState("");
  return (
    <div className="space-y-2">
      <Label className="font-display text-[10px] uppercase tracking-wider text-charcoal-soft">New location landing page</Label>
      <div className="flex gap-2">
        <Input value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="near-iskcon-temple" className="h-9 text-xs" />
        <Button onClick={() => { onCreate(slug); setSlug(""); }} className="h-9 shrink-0 rounded-full bg-teal px-3 text-ivory hover:bg-teal-deep">
          <Link2 className="h-4 w-4" />
        </Button>
      </div>
      <p className="font-display text-[10px] text-charcoal-soft">Creates /location/&lt;slug&gt; with editable SEO. Add its intro copy in Content (location.&lt;slug&gt;.intro).</p>
    </div>
  );
}

function safeJoin(json: string): string {
  try {
    const arr = JSON.parse(json);
    return Array.isArray(arr) ? arr.join(", ") : json;
  } catch {
    return json;
  }
}

function schemaLabel(key: string): string {
  const map: Record<string, string> = {
    schema_hotel_enabled: "Hotel / LodgingBusiness — homepage",
    schema_organization_enabled: "Organization — homepage",
    schema_website_enabled: "WebSite — homepage",
    schema_faq_enabled: "FAQPage — homepage FAQ section",
    schema_blogposting_enabled: "BlogPosting — blog posts",
    schema_webpage_enabled: "WebPage — location + festival pages",
  };
  return map[key] || key;
}

export default SeoTab;
