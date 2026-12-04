"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useState } from "react";

type SearchResult = {
  id: string;
  type: string;
  title: string;
  description: string;
  href: string;
  image: string | null;
};

type SearchResults = {
  people: SearchResult[];
  companies: SearchResult[];
  products: SearchResult[];
  feed: SearchResult[];
  circles: SearchResult[];
  projects: SearchResult[];
};

const sections: {key:keyof SearchResults;label:string;description:string}[]=[
  {key:"people",label:"People",description:"Public profiles and accepted connections"},
  {key:"companies",label:"Companies",description:"Active business profiles"},
  {key:"products",label:"Products",description:"Published and active product listings"},
  {key:"feed",label:"Business Feed",description:"Published business updates"},
  {key:"circles",label:"Circles",description:"Public communities and communities you belong to"},
  {key:"projects",label:"Hub Projects",description:"Projects in your authorized workspaces"},
];

export default function SearchPage() {
  const [query,setQuery]=useState("");
  const [results,setResults]=useState<SearchResults>({
    people:[],companies:[],products:[],feed:[],circles:[],projects:[],
  });
  const [searched,setSearched]=useState(false);
  const [loading,setLoading]=useState(false);
  const [error,setError]=useState("");

  const runSearch=useCallback(async(value:string)=>{
    const trimmed=value.trim();
    if(trimmed.length<2) {
      setError("Enter at least two characters.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      const response=await fetch("/api/search?q="+encodeURIComponent(trimmed),{
        credentials:"same-origin",cache:"no-store",
      });
      const data=await response.json();
      if(!response.ok)throw new Error(data.error||"Search failed.");
      setResults(data.results||{people:[],companies:[],products:[],feed:[],circles:[],projects:[]});
      setQuery(trimmed);
      setSearched(true);
    } catch(err) {
      setError(err instanceof Error?err.message:"Search is temporarily unavailable.");
    } finally {
      setLoading(false);
    }
  },[]);

  useEffect(()=>{
    const initial=new URLSearchParams(window.location.search).get("q");
    if(initial&&initial.length>=2) {
      setQuery(initial);
      void runSearch(initial);
    }
  },[runSearch]);

  function submit(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void runSearch(query);
  }

  const total=Object.values(results).reduce((sum,items)=>sum+items.length,0);

  return (
    <main className="module-page">
      <header className="module-page-header">
        <a href="/dashboard">← Workspace</a>
        <span>DISCOVER THE BLINK ECOSYSTEM</span>
        <h1>Global Search<span>.</span></h1>
        <p>Find people, companies, products, business updates, communities and authorized projects.</p>
      </header>

      <section className="module-panel">
        <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
          <input
            aria-label="Search BLINK"
            placeholder="Search the BLINK ecosystem…"
            value={query}
            onChange={(event)=>setQuery(event.target.value)}
            minLength={2}
            maxLength={80}
            className="min-w-0 flex-1"
          />
          <button type="submit" disabled={loading||query.trim().length<2}>{loading?"Searching…":"Search"}</button>
        </form>
        {searched&&<p className="mt-3 text-xs text-slate-400">{total} results for “{query}”</p>}
      </section>

      {loading&&<section className="module-panel"><p>Searching BLINK…</p></section>}
      {!loading&&searched&&sections.map((section)=>{
        const items=results[section.key]||[];
        return (
          <section className="module-panel" key={section.key}>
            <div className="module-toolbar">
              <div>
                <h2>{section.label}</h2>
                <p>{section.description}</p>
              </div>
              <span className="module-chip">{items.length}</span>
            </div>
            {items.length===0?<p className="text-sm text-slate-500">No matching {section.label.toLowerCase()}.</p>:items.map((item)=>(
              <Link key={item.id} href={item.href} className="module-list-item block transition hover:border-blue-400/30">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04] text-blue-200">
                    {section.key==="people"?"◎":section.key==="companies"?"▦":section.key==="products"?"◇":section.key==="feed"?"◈":section.key==="circles"?"◉":"▤"}
                  </span>
                  <div className="min-w-0">
                    <strong>{item.title}</strong>
                    <p className="mt-1 text-sm text-slate-400">{item.description}</p>
                  </div>
                </div>
                <span className="text-slate-500">↗</span>
              </Link>
            ))}
          </section>
        );
      })}

      {!loading&&!searched&&(
        <section className="module-panel">
          <h2>Search across BLINK</h2>
          <p className="text-sm leading-6 text-slate-400">Search respects profile visibility, private Circle membership and Hub workspace access. Private resources are not included in results for unauthorized accounts.</p>
        </section>
      )}

      {error&&<p role="alert" className="text-sm text-rose-300">{error}</p>}
    </main>
  );
}
