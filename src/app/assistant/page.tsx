"use client";

import { FormEvent, useEffect, useState } from "react";

type Message = {
  role: "user" | "assistant";
  content: string;
};

type Usage = {
  dailyLimit: number;
  usedToday: number;
  remainingToday: number;
};

type ModelStatus = {
  available: boolean;
  defaultModel: string;
  defaultModelAvailable?: boolean;
  error?: string;
};

export default function AssistantPage() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [usage, setUsage] = useState<Usage>({ dailyLimit: 20, usedToday: 0, remainingToday: 20 });
  const [modelStatus, setModelStatus] = useState<ModelStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadingUsage, setLoadingUsage] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    Promise.all([
      fetch("/api/ai/chat", { credentials: "same-origin", cache: "no-store" }),
      fetch("/api/ai/models", { credentials: "same-origin", cache: "no-store" }),
    ])
      .then(async ([usageResponse, modelResponse]) => {
        const usageData = await usageResponse.json();
        const modelData = await modelResponse.json();
        if (!usageResponse.ok) throw new Error(usageData.error || "Unable to load AI usage.");
        if (active) {
          setUsage(usageData);
          setModelStatus(modelData);
        }
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : "Unable to load AI status.");
      })
      .finally(() => {
        if (active) setLoadingUsage(false);
      });
    return () => { active = false; };
  }, []);

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = input.trim();
    if (!message || busy || usage.remainingToday <= 0) return;

    const history = messages.slice(-8);
    setMessages((current) => [...current, { role: "user", content: message }]);
    setInput("");
    setBusy(true);
    setError("");

    try {
      const response = await fetch("/api/ai/chat", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, history }),
      });
      const data = await response.json();
      if (typeof data.remainingToday === "number") {
        setUsage((current) => ({
          ...current,
          dailyLimit: data.dailyLimit ?? current.dailyLimit,
          usedToday: data.usedToday ?? current.usedToday,
          remainingToday: data.remainingToday,
        }));
      }
      if (!response.ok) throw new Error(data.error || "BLINK AI could not answer.");
      setMessages((current) => [...current, { role: "assistant", content: data.message }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : "BLINK AI is temporarily unavailable.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="module-page">
      <header className="module-page-header">
        <a href="/dashboard">← Workspace</a>
        <span>NEON AI GATEWAY · GPT</span>
        <h1>BLINK AI<span>.</span></h1>
        <p>Business writing, sourcing support, planning, and practical guidance inside BLINK.</p>
      </header>

      <section className="module-panel">
        <div className="module-toolbar">
          <div>
            <h2>AI Assistant</h2>
            <p>Ask about business communication, product descriptions, RFQs, projects, or how to use BLINK.</p>
          </div>
          <div className="module-toolbar">
            <span className="module-chip">
              {loadingUsage ? "Checking usage…" : `${usage.remainingToday} / ${usage.dailyLimit} requests left today`}
            </span>
            <span className="module-chip">
              {loadingUsage ? "Checking GPT…" : modelStatus?.defaultModelAvailable ? "GPT model available" : "GPT model unavailable"}
            </span>
          </div>
        </div>

        <div className="min-h-[280px] space-y-4 rounded-2xl border border-white/5 bg-[#081321] p-4 sm:p-6">
          {messages.length === 0 ? (
            <div className="mx-auto max-w-lg py-12 text-center">
              <div className="mb-4 text-4xl">✦</div>
              <h3 className="text-lg font-semibold text-white">What can I help you with?</h3>
              <p className="mt-2 text-sm leading-6 text-slate-400">Start with a business question, a draft you want improved, or a plan you want to organize.</p>
            </div>
          ) : messages.map((message, index) => (
            <article key={index} className={`max-w-[92%] rounded-2xl p-4 sm:max-w-[82%] ${message.role === "user" ? "ml-auto bg-blue-600/20 text-blue-50" : "mr-auto border border-white/10 bg-[#112238] text-slate-200"}`}>
              <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">{message.role === "user" ? "You" : "BLINK AI"}</p>
              <p className="whitespace-pre-wrap break-words text-sm leading-7">{message.content}</p>
            </article>
          ))}
          {busy && (
            <div className="mr-auto rounded-2xl border border-white/10 bg-[#112238] p-4 text-sm text-slate-400">
              BLINK AI is preparing a response…
            </div>
          )}
        </div>

        <form onSubmit={(event) => void sendMessage(event)} className="mt-4 grid gap-3">
          <textarea
            aria-label="Message BLINK AI"
            placeholder="Write your message…"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            maxLength={3000}
            rows={3}
            className="w-full rounded-2xl border border-white/10 bg-[#091525] px-4 py-3 text-sm text-white outline-none transition placeholder:text-slate-500 focus:border-blue-400"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">Daily request limit helps control usage and costs.</p>
            <button type="submit" disabled={busy || !input.trim() || usage.remainingToday <= 0 || loadingUsage}>
              {busy ? "Sending…" : "Send message"}
            </button>
          </div>
        </form>
        {error && <p role="alert" className="mt-3 text-sm text-rose-300">{error}</p>}
      </section>

      <section className="module-panel">
        <h2>About BLINK AI</h2>
        <p>BLINK AI uses the branch-scoped Neon AI Gateway. It does not automatically read private company records, messages, products, or orders. Only information included in your message is sent for the answer.</p>
      </section>
    </main>
  );
}
