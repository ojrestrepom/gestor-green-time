"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { BookOpen, CircleHelp, Info, Search, X } from "lucide-react";
import { articles, explanation, searchHelp, topics, type Hint, type Topic } from "@/content/help";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

const link = "text-left font-medium text-primary underline underline-offset-4";
const heading = "text-lg font-semibold tracking-tight text-primary-hover";

function Article({ topic, open }: { topic: Topic; open?: (next: Topic) => void }) {
  const article = articles[topic];
  return <article className="grid min-w-0 gap-5 wrap-anywhere">
    <header>
      <p className="text-sm font-medium text-primary">{article.group}</p>
      <h2 className="mt-1 text-2xl font-semibold tracking-tight">{article.title}</h2>
      <p className="mt-3 rounded-lg bg-primary-soft p-4 text-primary-hover">{article.summary}</p>
    </header>
    {Object.entries(article.sections).map(([label, text]) =>
      <section key={label}>
        <h3 className={heading}>{label}</h3>
        <p className="mt-1 leading-relaxed">{text}</p>
      </section>)}
    <nav aria-label="Artículos relacionados" className="grid justify-items-start gap-3 border-t border-border pt-4">
      <h3 className={heading}>También puedes consultar</h3>
      {article.related.map(slug => open ?
        <button key={slug} type="button" className={link} onClick={() => open(slug)}>{articles[slug].title}</button> :
        <a key={slug} className={link} href={"/help/" + slug}>{articles[slug].title}</a>)}
    </nav>
  </article>;
}

function Panel({ topic, hint, close }: { topic: Topic; hint?: Hint; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const [trail, setTrail] = useState<Topic[]>(hint ? [] : [topic]);
  const active = trail.at(-1);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    dialog.current?.scrollTo(0, 0);
    title.current?.focus({ preventScroll: true });
  }, [trail]);

  return createPortal(<dialog ref={dialog} aria-labelledby={id}
    onCancel={event => event.stopPropagation()}
    onClose={event => {
      event.stopPropagation();
      if (!event.currentTarget.open) close();
    }}
    className="m-0 ml-auto h-dvh max-h-none w-full max-w-lg overflow-y-auto overscroll-contain bg-surface text-foreground shadow-xl backdrop:bg-foreground/40">
    <div className="sticky top-0 flex items-center justify-between gap-2 border-b border-border bg-surface px-4 py-2">
      <h2 ref={title} tabIndex={-1} id={id} className="flex items-center gap-2 font-semibold">
        <BookOpen className="size-5 text-primary" aria-hidden />Ayuda
        <span className="sr-only">{active ? articles[active].title : hint?.[1]}</span>
      </h2>
      <Button icon={X} variant="ghost" onClick={() => dialog.current?.close()}>Cerrar</Button>
    </div>
    <div className="grid gap-4 p-5 sm:p-6">
      {trail.length > (hint ? 0 : 1) &&
        <button type="button" className={link} onClick={() => setTrail(trail.slice(0, -1))}>← Volver</button>}
      {active ? <Article topic={active} open={next => setTrail([...trail, next])} /> :
        hint && <>
          <h3 className={heading}>{hint[1]}</h3>
          <p className="leading-relaxed">{explanation(hint)}</p>
          <button type="button" className={link} onClick={() => setTrail([topic])}>
            Ver guía · {articles[topic].title}
          </button>
        </>}
      <a className={link + " border-t border-border pt-4 text-sm"} href="/help" target="_blank" rel="noopener">
        Centro de ayuda en otra pestaña ↗
      </a>
    </div>
  </dialog>, document.body);
}

export function Help(props: { topic: Topic } | { hint: Hint }) {
  const [visible, setVisible] = useState(false);
  const hint = "hint" in props ? props.hint : undefined;
  const topic = "topic" in props ? props.topic : props.hint[0];
  return <>
    {hint ? <button type="button" aria-haspopup="dialog" aria-label={"Ayuda sobre " + hint[1]}
      className="inline-grid size-8 shrink-0 place-items-center rounded-full align-middle text-primary hover:bg-primary-soft"
      onClick={() => setVisible(true)}><Info aria-hidden className="size-4" /></button> :
      <Button icon={CircleHelp} size="sm" variant="secondary" aria-haspopup="dialog" onClick={() => setVisible(true)}>Ayuda</Button>}
    {visible && <Panel topic={topic} hint={hint} close={() => setVisible(false)} />}
  </>;
}

const groups: string[] = Array.from(new Set(topics.map(key => articles[key].group)));

export function HelpCenter({ topic }: { topic?: Topic }) {
  const [query, setQuery] = useState("");
  const results = searchHelp(query);
  const searching = !!query.trim();
  const groupId = (group: string) => "group-" + groups.indexOf(group);
  return <div className="mx-auto grid max-w-5xl gap-5">
    <h1 className="text-2xl font-semibold tracking-tight">Centro de ayuda</h1>
    {topic ? <div className="grid max-w-3xl gap-5">
      <a className={link} href={"/help#" + groupId(articles[topic].group)}>← Volver a {articles[topic].group}</a>
      <Article topic={topic} />
      <Link prefetch={false} className={link} href="/help">Todos los artículos</Link>
    </div> : <>
      <label className="grid gap-2 font-medium">Buscar en la ayuda
        <span className="relative">
          <Search aria-hidden className="absolute top-3 left-3 size-4 text-secondary" />
          <Input type="search" className="pl-10 font-normal" value={query} onChange={e => setQuery(e.target.value)}
            placeholder="Prueba con Kardex, unidad base o composición" />
        </span>
      </label>
      {searching ? <p role="status">{results.length ? "Artículos encontrados · " + results.length :
        "Sin coincidencias. Prueba otra palabra o borra la búsqueda para explorar los temas."}</p> :
        <nav className="flex flex-wrap gap-2" aria-label="Temas">
          {groups.map(group => <a key={group} href={"#" + groupId(group)}
            className="rounded-full bg-primary-soft px-3 py-2 text-sm font-medium text-primary-hover hover:underline">{group}</a>)}
        </nav>}
      {(searching ? ["Resultados"] : groups).map(group =>
        <section key={group} id={searching ? undefined : groupId(group)} className="grid gap-3">
          {!searching && <h2 className={heading}>{group}</h2>}
          <div className="grid gap-3 md:grid-cols-2">
            {results.filter(key => searching || articles[key].group === group).map(key =>
              <a href={"/help/" + key} key={key} className="rounded-xl border border-border bg-surface p-4 hover:border-primary">
                <h3 className="font-semibold text-primary">{articles[key].title}</h3>
                <p className="mt-1 text-sm text-secondary">{articles[key].summary}</p>
              </a>)}
          </div>
        </section>)}
    </>}
  </div>;
}
