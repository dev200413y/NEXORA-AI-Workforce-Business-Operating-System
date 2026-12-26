"use client";

import { useCallback, useEffect, useState } from "react";
import { Copy, Loader2, Plus, Send, Wand2 } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { apiRequest, ApiError, formatRelativeTime } from "@/lib/api";
import type { BrandProfile, ContentPack, Paginated } from "@/lib/types";
import { StatusBadge } from "@/components/status-badge";
import { EmptyPanel, ErrorPanel, LoadingPanel } from "@/components/state-panels";

const VARIANT_LABELS: Array<{ key: keyof ContentPack["variants_json"]; label: string }> = [
  { key: "linkedin_post", label: "LinkedIn Post" },
  { key: "instagram_caption", label: "Instagram Caption" },
  { key: "video_script", label: "Short-Video Script" },
  { key: "blog_outline", label: "Blog Outline" },
  { key: "creative_brief", label: "Creative Brief" },
];

export default function CreatorStudioPage() {
  const { activeWorkspace } = useAuth();
  const [brands, setBrands] = useState<BrandProfile[]>([]);
  const [packs, setPacks] = useState<ContentPack[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showBrand, setShowBrand] = useState(false);
  const [bName, setBName] = useState("");
  const [bAudience, setBAudience] = useState("");
  const [bTone, setBTone] = useState("practical, crisp, trustworthy");
  const [bProhibited, setBProhibited] = useState("");

  const [selectedBrandId, setSelectedBrandId] = useState("");
  const [topic, setTopic] = useState("");
  const [objective, setObjective] = useState("lead generation");
  const [language, setLanguage] = useState("English");
  const [generating, setGenerating] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [b, p] = await Promise.all([
        apiRequest<Paginated<BrandProfile>>("/api/v1/creator/brands"),
        apiRequest<Paginated<ContentPack>>("/api/v1/creator/packs"),
      ]);
      setBrands(b.items);
      setPacks(p.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load Creator Studio.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, activeWorkspace?.workspace_id]);

  const handleCreateBrand = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const created = await apiRequest<BrandProfile>("/api/v1/creator/brands", {
        method: "POST",
        body: JSON.stringify({
          name: bName,
          audience: bAudience,
          tone: bTone,
          prohibited_claims: bProhibited,
        }),
      });
      setBName("");
      setBAudience("");
      setBProhibited("");
      setShowBrand(false);
      setSelectedBrandId(created.id);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save brand profile.");
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) return;
    setGenerating(true);
    setError(null);
    try {
      await apiRequest<ContentPack>("/api/v1/creator/generate", {
        method: "POST",
        body: JSON.stringify({
          brand_profile_id: selectedBrandId || null,
          topic,
          objective,
          language,
        }),
      });
      setTopic("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Content generation failed.");
    } finally {
      setGenerating(false);
    }
  };

  const queuePublish = async (packId: string) => {
    try {
      await apiRequest(`/api/v1/creator/packs/${packId}/queue-publish`, { method: "POST" });
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not queue for approval.");
    }
  };

  const copyText = (key: string, text: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(key);
    setTimeout(() => setCopiedKey(null), 1500);
  };

  if (loading) return <LoadingPanel label="Loading Creator Studio..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-semibold tracking-tight text-ink">
              Universal Creator Studio
            </h1>
            <StatusBadge status="live" label="Sarvam Chat V2" />
          </div>
          <p className="mt-0.5 text-sm text-ink-muted">
            One brief → 5-channel brand-safe content pack. Copy/export immediately or queue for
            Tier 3 approval.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowBrand((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-md border bg-surface px-3 py-1.5 text-xs font-medium text-ink hover:bg-surface-muted"
        >
          <Plus className="h-3.5 w-3.5" />
          New Brand Profile
        </button>
      </div>

      {error && <ErrorPanel message={error} onRetry={load} />}

      {showBrand && (
        <form onSubmit={handleCreateBrand} className="rounded-lg border bg-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold text-ink">Brand Voice Memory</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <input
              required
              placeholder="Brand name"
              value={bName}
              onChange={(e) => setBName(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
            />
            <input
              placeholder="Target audience"
              value={bAudience}
              onChange={(e) => setBAudience(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
            />
            <input
              placeholder="Tone (e.g. crisp, witty, warm)"
              value={bTone}
              onChange={(e) => setBTone(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
            />
            <input
              placeholder="Prohibited claims"
              value={bProhibited}
              onChange={(e) => setBProhibited(e.target.value)}
              className="rounded-md border bg-canvas px-3 py-1.5 text-sm text-ink"
            />
          </div>
          <button
            type="submit"
            className="rounded-md bg-accent px-3 py-1.5 text-xs font-semibold text-white"
          >
            Save brand profile
          </button>
        </form>
      )}

      <form onSubmit={handleGenerate} className="rounded-lg border bg-surface p-5 space-y-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-ink">
          <Wand2 className="h-4 w-4 text-accent" />
          Generate Multi-Channel Content Pack
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <select
            value={selectedBrandId}
            onChange={(e) => setSelectedBrandId(e.target.value)}
            className="rounded-md border bg-canvas px-3 py-2 text-xs text-ink"
          >
            <option value="">Workspace default voice ({activeWorkspace?.workspace_name})</option>
            {brands.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} — {b.tone}
              </option>
            ))}
          </select>
          <select
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
            className="rounded-md border bg-canvas px-3 py-2 text-xs text-ink"
          >
            <option value="English">English</option>
            <option value="Hinglish">Hinglish</option>
            <option value="Hindi">Hindi</option>
            <option value="Tamil">Tamil</option>
            <option value="Telugu">Telugu</option>
            <option value="Marathi">Marathi</option>
          </select>
          <input
            placeholder="Objective (e.g. product launch)"
            value={objective}
            onChange={(e) => setObjective(e.target.value)}
            className="rounded-md border bg-canvas px-3 py-2 text-xs text-ink"
          />
        </div>
        <textarea
          required
          rows={2}
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="Brief topic: e.g., Monsoon energy-saving campaign for our Warm White Smart LED Panels..."
          className="w-full rounded-md border bg-canvas px-3 py-2 text-sm text-ink"
        />
        <button
          type="submit"
          disabled={generating}
          className="inline-flex items-center gap-1.5 rounded-md bg-accent px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
        >
          {generating ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Generating via Sarvam...
            </>
          ) : (
            <>
              <Wand2 className="h-3.5 w-3.5" />
              Generate 5-channel pack
            </>
          )}
        </button>
      </form>

      {packs.length === 0 ? (
        <EmptyPanel
          title="No content packs yet"
          description="Enter one brief above to create LinkedIn, Instagram, video script, blog outline, and creative brief drafts."
        />
      ) : (
        <div className="space-y-4">
          {packs.map((pack) => (
            <div key={pack.id} className="rounded-lg border bg-surface p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-semibold text-ink">{pack.topic}</h2>
                  <p className="text-[11px] text-ink-muted">
                    {pack.language} • {pack.objective} • {formatRelativeTime(pack.created_at)}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge
                    status={pack.provider_mode === "live_sarvam" ? "live" : "demo"}
                    label={pack.provider_mode === "live_sarvam" ? pack.model_id : "Demo fallback"}
                  />
                  <StatusBadge status={pack.status} />
                  {pack.status === "draft" && (
                    <button
                      type="button"
                      onClick={() => void queuePublish(pack.id)}
                      className="inline-flex items-center gap-1 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-[11px] font-medium text-amber-700 hover:bg-amber-500/20 dark:text-amber-300"
                    >
                      <Send className="h-3 w-3" />
                      Queue for approval
                    </button>
                  )}
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                {VARIANT_LABELS.map(({ key, label }) => {
                  const text = pack.variants_json[key];
                  if (!text) return null;
                  const copyId = `${pack.id}-${key}`;
                  return (
                    <div key={key} className="rounded-md border bg-canvas p-3 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-ink">{label}</span>
                        <button
                          type="button"
                          onClick={() => copyText(copyId, text)}
                          className="inline-flex items-center gap-1 text-[10px] text-accent hover:underline"
                        >
                          <Copy className="h-3 w-3" />
                          {copiedKey === copyId ? "Copied" : "Copy"}
                        </button>
                      </div>
                      <p className="whitespace-pre-wrap text-xs text-ink-muted">{text}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
