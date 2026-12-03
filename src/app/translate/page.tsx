"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";

const LANGUAGES=[
  "English","Indonesian","Chinese (Simplified)","Chinese (Traditional)",
  "Japanese","Korean","Spanish","French","German","Arabic",
  "Thai","Vietnamese","Portuguese","Hindi","Italian","Turkish",
];

export default function TranslatePage() {
  const [sourceText,setSourceText]=useState("");
  const [sourceLanguage,setSourceLanguage]=useState("Auto-detect");
  const [targetLanguage,setTargetLanguage]=useState("English");
  const [translation,setTranslation]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  const [remaining,setRemaining]=useState<number|null>(null);

  async function translate(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    setTranslation("");
    try {
      const response=await fetch("/api/ai/translate",{
        method:"POST",credentials:"same-origin",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({text:sourceText,sourceLanguage,targetLanguage}),
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Translation failed.");
      setTranslation(data.translation||"");
      setRemaining(Number.isFinite(data.remainingToday)?data.remainingToday:null);
      setNotice("Translation ready. Your original text has not been changed or overwritten.");
    } catch(err) {
      setError(err instanceof Error?err.message:"Translation is temporarily unavailable.");
    } finally {
      setBusy(false);
    }
  }

  async function copyTranslation() {
    try {
      await navigator.clipboard.writeText(translation);
      setNotice("Translation copied.");
    } catch {
      setError("Clipboard access is unavailable in this browser. Select and copy the translation manually.");
    }
  }

  return (
    <main className="module-page">
      <header className="module-page-header">
        <a href="/dashboard">← Workspace</a>
        <span>GLOBAL LANGUAGE SUPPORT</span>
        <h1>BLINK Translate<span>.</span></h1>
        <p>Translate business messages and documents while preserving the original source text.</p>
      </header>

      <section className="module-panel">
        <div className="module-toolbar">
          <div>
            <h2>Business translation</h2>
            <p>Names, numbers, dates, URLs and formatting are preserved where possible.</p>
          </div>
          {remaining!==null&&<span className="module-chip">{remaining} AI requests left today</span>}
        </div>
        <form onSubmit={(event)=>void translate(event)} className="space-y-3">
          <div className="module-inline-fields">
            <select aria-label="Source language" value={sourceLanguage} onChange={(event)=>setSourceLanguage(event.target.value)}>
              <option>Auto-detect</option>
              {LANGUAGES.map((language)=><option key={language}>{language}</option>)}
            </select>
            <select aria-label="Target language" value={targetLanguage} onChange={(event)=>setTargetLanguage(event.target.value)}>
              {LANGUAGES.map((language)=><option key={language}>{language}</option>)}
            </select>
          </div>
          <label htmlFor="translation-source">Original text</label>
          <textarea id="translation-source" value={sourceText} onChange={(event)=>setSourceText(event.target.value)} rows={9} maxLength={4000} placeholder="Paste business text, product details, a message or a document excerpt…" required />
          <div className="module-toolbar">
            <small className="text-slate-500">{sourceText.length} / 4000 characters</small>
            <button type="submit" disabled={busy||sourceText.trim().length<2}>{busy?"Translating…":"Translate"}</button>
          </div>
        </form>
      </section>

      {translation&&(
        <section className="module-panel">
          <div className="module-toolbar">
            <div>
              <h2>Translation</h2>
              <p>{sourceLanguage} → {targetLanguage}</p>
            </div>
            <button type="button" className="module-chip" onClick={()=>void copyTranslation()}>Copy translation</button>
          </div>
          <div className="whitespace-pre-wrap break-words rounded-xl border border-white/10 bg-white/[0.025] p-4 text-sm leading-7 text-slate-100">{translation}</div>
          <p className="mt-3 text-xs text-slate-500">Original text remains in the source field. Translation is returned separately and is not automatically published or saved to a profile, product, Feed post or message.</p>
        </section>
      )}

      {error&&<p role="alert" className="text-sm text-rose-300">{error}</p>}
      {notice&&<p role="status" className="text-sm text-emerald-300">{notice}</p>}

      <section className="module-panel">
        <p className="text-sm text-slate-400">Translation uses BLINK AI through Neon AI Gateway and shares the daily request limit with BLINK AI Assistant.</p>
        <Link href="/assistant" className="text-sm text-blue-300 underline">Open BLINK AI Assistant</Link>
      </section>
    </main>
  );
}
