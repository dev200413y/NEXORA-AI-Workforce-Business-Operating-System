"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  BookOpenText,
  ChevronDown,
  ChevronRight,
  FileUp,
  Loader2,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { apiRequest, ApiError, formatRelativeTime } from "@/lib/api";
import { getStoredToken } from "@/lib/api";

const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL?.replace(/\/$/, "") || "http://localhost:8000";

interface KnowledgeDoc {
  id: string;
  doc_code: string;
  title: string;
  doc_type: string;
  section_count: number;
  char_count: number;
  embedding_model: string;
  is_demo: boolean;
  created_at: string;
}

interface SearchResult {
  doc_id: string;
  doc_code: string;
  title: string;
  doc_type: string;
  score: number;
  content: string;
}

export default function KnowledgeBasePage() {
  const [docs, setDocs] = useState<KnowledgeDoc[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [showPaste, setShowPaste] = useState(false);
  const [pasteTitle, setPasteTitle] = useState("");
  const [pasteType, setPasteType] = useState("SOP");
  const [pasteContent, setPasteContent] = useState("");
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Test a question
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SearchResult[] | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadDocs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest<{ total: number; items: KnowledgeDoc[] }>("/api/v1/knowledge/docs");
      setDocs(res.items);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load documents.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  const uploadFiles = async (files: FileList | File[]) => {
    const list = Array.from(files).slice(0, 20);
    if (list.length === 0) return;
    setUploading(true);
    setError(null);
    setNotice(null);
    let okCount = 0;
    try {
      const token = getStoredToken();
      for (const file of list) {
        const form = new FormData();
        form.append("file", file);
        const res = await fetch(`${API_BASE}/api/v1/knowledge/upload`, {
          method: "POST",
          headers: token ? { Authorization: `Bearer ${token}` } : {},
          credentials: "include",
          body: form,
        });
        if (!res.ok) {
          const err = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
          throw new Error(err?.error?.message || `Upload failed for ${file.name}`);
        }
        okCount += 1;
      }
      setNotice(`Indexed ${okCount} document(s) — live inside NEXORA Voice & Chat!`);
      await loadDocs();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed.");
    } finally {
      setUploading(false);
    }
  };

  const handlePaste = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pasteTitle.trim() || !pasteContent.trim()) return;
    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const created = await apiRequest<KnowledgeDoc>("/api/v1/knowledge/paste", {
        method: "POST",
        body: JSON.stringify({
          title: pasteTitle.trim(),
          doc_type: pasteType,
          content: pasteContent.trim(),
        }),
      });
      setPasteTitle("");
      setPasteContent("");
      setShowPaste(false);
      setNotice(`Saved ${created.doc_code} (${created.section_count} sections, ${created.embedding_model}).`);
      await loadDocs();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not save document.");
    } finally {
      setUploading(false);
    }
  };

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setError(null);
    try {
      const res = await apiRequest<{ results: SearchResult[] }>(
        `/api/v1/knowledge/search?q=${encodeURIComponent(query.trim())}`
      );
      setResults(res.results);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Search failed.");
    } finally {
      setSearching(false);
    }
  };

  const removeDoc = async (id: string) => {
    try {
      await apiRequest(`/api/v1/knowledge/docs/${id}`, { method: "DELETE" });
      await loadDocs();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Delete failed.");
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-widest text-[var(--primary)]">
            Admin Access · Grounded AI
          </p>
          <h1
            className="text-2xl font-extrabold tracking-tight"
            style={{ fontFamily: "var(--font-bricolage), sans-serif" }}
          >
            Knowledge Base
          </h1>
          <p className="text-sm text-[var(--muted)]">
            Upload policies, FAQs, return rules, SOPs, or timings. NEXORA answers callers &amp;
            chats directly from these passages — powered by Sarvam{" "}
            <code className="text-xs">embeddinggemma-2</code>.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--surface)] px-3.5 py-1.5 text-xs font-bold">
          <Sparkles className="h-3.5 w-3.5 text-[var(--primary)]" />
          Auto-RAG active in Voice Studio
        </span>
      </div>

      {error && (
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs font-medium text-red-700 dark:text-red-300">
          {error}
        </div>
      )}
      {notice && (
        <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-2.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}

      {/* Top 2-Column Workspace: Bulk Upload + Test a Question */}
      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold">Add knowledge in bulk</h2>
            <p className="text-xs text-[var(--muted)]">
              Policies, return rules, delivery timings, pricing FAQs, or SOPs — NEXORA replies in
              Hindi, Hinglish, English &amp; 8 more Indian languages.
            </p>
          </div>

          <input
            ref={fileRef}
            type="file"
            multiple
            accept=".txt,.md,.markdown,.csv"
            className="hidden"
            onChange={(e) => {
              if (e.target.files) void uploadFiles(e.target.files);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (e.dataTransfer.files) void uploadFiles(e.dataTransfer.files);
            }}
            className={`flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-8 text-center transition ${
              dragging
                ? "border-[var(--primary)] bg-[var(--primary)]/5"
                : "border-[var(--border)] bg-[var(--surface-2)]/60 hover:border-[var(--primary)]/60"
            }`}
          >
            {uploading ? (
              <Loader2 className="mb-2 h-6 w-6 animate-spin text-[var(--primary)]" />
            ) : (
              <FileUp className="mb-2 h-6 w-6 text-[var(--primary)]" />
            )}
            <span className="text-sm font-bold">Drop files here or click to choose</span>
            <span className="mt-1 text-[11px] text-[var(--muted)]">
              Markdown (.md), text (.txt) or CSV (.csv with Question,Answer columns → FAQ)
            </span>
          </button>

          <button
            type="button"
            onClick={() => setShowPaste((v) => !v)}
            className="inline-flex items-center gap-1 text-xs font-bold text-[var(--primary)] hover:underline"
          >
            {showPaste ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
            Or paste text directly
          </button>

          {showPaste && (
            <form onSubmit={handlePaste} className="space-y-2.5 border-t border-[var(--border)] pt-3">
              <div className="grid gap-2 sm:grid-cols-[1fr_110px]">
                <input
                  required
                  value={pasteTitle}
                  onChange={(e) => setPasteTitle(e.target.value)}
                  placeholder="Title (e.g. Return & Delivery Policy)"
                  className="rounded-lg border border-[var(--border)] bg-transparent px-3 py-2 text-xs"
                />
                <select
                  value={pasteType}
                  onChange={(e) => setPasteType(e.target.value)}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2.5 py-2 text-xs font-semibold"
                >
                  <option value="SOP">SOP</option>
                  <option value="FAQ">FAQ</option>
                  <option value="POLICY">Policy</option>
                  <option value="PRICING">Pricing</option>
                </select>
              </div>
              <textarea
                required
                rows={4}
                value={pasteContent}
                onChange={(e) => setPasteContent(e.target.value)}
                placeholder="Paste FAQs, hours, refund rules, delivery areas, warranty info..."
                className="w-full rounded-lg border border-[var(--border)] bg-transparent p-3 text-xs focus:border-[var(--primary)] focus:outline-none"
              />
              <button
                type="submit"
                disabled={uploading}
                className="inline-flex items-center gap-1.5 rounded-full bg-[var(--primary)] px-5 py-2 text-xs font-bold text-white"
              >
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
                Save &amp; Index Document
              </button>
            </form>
          )}
        </div>

        {/* Right: Test a Question */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div>
            <h2 className="text-base font-bold">Test a question</h2>
            <p className="text-xs text-[var(--muted)]">
              Preview which passages NEXORA will answer from. Try Hindi or Hinglish too — e.g.
              &ldquo;delivery timing kya hai?&rdquo; or &ldquo;return policy&rdquo;.
            </p>
          </div>
          <form onSubmit={runSearch} className="flex gap-2">
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ask anything from your docs…"
              className="flex-1 rounded-xl border border-[var(--border)] bg-transparent px-3.5 py-2.5 text-sm focus:border-[var(--primary)] focus:outline-none"
            />
            <button
              type="submit"
              disabled={searching || !query.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--primary)] px-5 py-2.5 text-xs font-bold text-white disabled:opacity-40"
            >
              {searching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}
              Search
            </button>
          </form>

          <div className="space-y-2.5">
            {results === null ? (
              <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[var(--border)] py-10 text-center text-xs text-[var(--muted)]">
                <BookOpenText className="mb-2 h-6 w-6 opacity-50" />
                Run a test query to inspect real RAG matches.
              </div>
            ) : results.length === 0 ? (
              <p className="rounded-xl bg-[var(--surface-2)] px-4 py-6 text-center text-xs text-[var(--muted)]">
                No matching passages yet — upload or paste a document on the left.
              </p>
            ) : (
              results.map((r, idx) => (
                <div
                  key={`${r.doc_id}-${idx}`}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold">
                      {r.title}{" "}
                      <span className="font-mono text-[10px] text-[var(--muted)]">
                        {r.doc_code}
                      </span>
                    </span>
                    <span className="rounded-full bg-[var(--primary)]/15 px-2 py-0.5 text-[10px] font-bold text-[var(--primary)]">
                      score {r.score}
                    </span>
                  </div>
                  <p className="mt-1.5 whitespace-pre-line text-[11px] leading-relaxed text-[var(--muted)]">
                    {r.content}
                  </p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Document Table */}
      <div className="overflow-x-auto rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
        <div className="flex items-center justify-between border-b border-[var(--border)] px-5 py-3.5">
          <h2 className="text-sm font-bold">Workspace documents ({docs.length})</h2>
          <span className="text-[11px] text-[var(--muted)]">
            Strictly isolated per workspace
          </span>
        </div>
        {loading ? (
          <div className="flex items-center gap-2 p-6 text-xs text-[var(--muted)]">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading documents…
          </div>
        ) : docs.length === 0 ? (
          <p className="p-8 text-center text-xs text-[var(--muted)]">
            No documents uploaded yet. Drop a `.txt`, `.md`, or `.csv` FAQ file above!
          </p>
        ) : (
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[var(--border)] bg-[var(--surface-2)] text-[var(--muted)]">
              <tr>
                <th className="px-5 py-2.5 font-bold">Document</th>
                <th className="px-3 py-2.5 font-bold">Type</th>
                <th className="px-3 py-2.5 font-bold">Sections</th>
                <th className="px-3 py-2.5 font-bold">Size</th>
                <th className="px-3 py-2.5 font-bold">Engine</th>
                <th className="px-3 py-2.5 font-bold">Added</th>
                <th className="px-5 py-2.5 text-right font-bold" />
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {docs.map((d) => (
                <tr key={d.id}>
                  <td className="px-5 py-3">
                    <p className="font-bold">{d.title}</p>
                    <p className="font-mono text-[10px] text-[var(--muted)]">{d.doc_code}</p>
                  </td>
                  <td className="px-3 py-3">
                    <span className="rounded-full bg-[var(--surface-2)] px-2.5 py-0.5 text-[10px] font-bold">
                      {d.doc_type}
                    </span>
                  </td>
                  <td className="px-3 py-3 tabular-nums">{d.section_count}</td>
                  <td className="px-3 py-3 tabular-nums">{d.char_count} chars</td>
                  <td className="px-3 py-3 font-mono text-[10px] text-[var(--muted)]">
                    {d.embedding_model}
                  </td>
                  <td className="px-3 py-3 text-[11px] text-[var(--muted)]">
                    {formatRelativeTime(d.created_at)}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => void removeDoc(d.id)}
                      className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-3 py-1 text-[11px] font-bold text-red-700 hover:bg-red-500/20 dark:text-red-300"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
