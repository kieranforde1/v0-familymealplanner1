"use client";

// Two things that start from pasted text: a shopping note (e.g. Kaylee's phone note) turned into
// Ocado products, best value first; and the Ocado basket page checked for cheaper swaps.

import { useMemo, useState } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { ExternalLink, Loader2 } from "lucide-react";
import type {
  BasketCheck,
  NoteItem,
  PickedOption,
} from "@/lib/ocado/quick-list";
import { formatPence } from "@/lib/ocado/select-product";
import {
  noteAsText,
  noteForClaude,
  noteTotal,
  ocadoSearchUrl,
  swapsForClaude,
  type NotePick,
} from "@/lib/ocado/quick-list-text";

interface QuickListProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

async function post<T>(url: string, text: string): Promise<T> {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? "Something went wrong");
  return data;
}

async function copy(text: string, what: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast({ title: `Copied ${what}` });
  } catch {
    toast({ title: "Couldn't copy", variant: "destructive" });
  }
}

function OptionLine({ o }: { o: PickedOption }) {
  return (
    <span className="min-w-0">
      {o.packs > 1 && <span className="font-medium">{o.packs} × </span>}
      {o.url ? (
        <a
          href={o.url}
          target="_blank"
          rel="noreferrer"
          className="hover:underline"
        >
          {o.name}
        </a>
      ) : (
        o.name
      )}
      <span className="text-muted-foreground">
        {" "}
        · {formatPence(o.costPence)}
        {o.unitPrice && ` · ${o.unitPrice}`}
        {o.leftover && ` · ${o.leftover}`}
      </span>
    </span>
  );
}

function NoteTab() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [items, setItems] = useState<NoteItem[] | null>(null);
  // Per item: the chosen product id, "" to search for it, or missing for the value rule's pick
  const [chosen, setChosen] = useState<Record<number, string>>({});
  const [skipped, setSkipped] = useState<Set<number>>(new Set());
  const [expanded, setExpanded] = useState<number | null>(null);

  const go = async () => {
    setBusy(true);
    try {
      const data = await post<{ items: NoteItem[] }>("/api/ocado/note", text);
      setItems(data.items);
      setChosen({});
      setSkipped(new Set());
      setExpanded(null);
    } catch (e: any) {
      toast({
        title: "Couldn't read the note",
        description: e?.message,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const pickFor = (item: NoteItem, i: number): PickedOption | null => {
    const id = chosen[i];
    if (id === "") return null;
    if (id) return item.options.find((o) => o.productId === id) ?? null;
    return item.status === "ok" ? item.choice : null;
  };
  // Questions are left out until answered
  const included = (item: NoteItem, i: number) =>
    !skipped.has(i) && (item.status !== "choose" || i in chosen);

  const picks: NotePick[] = useMemo(
    () =>
      (items ?? []).flatMap((item, i) =>
        included(item, i) ? [{ item, pick: pickFor(item, i) }] : [],
      ),
    [items, chosen, skipped],
  );
  const questions = (items ?? []).filter(
    (item, i) => item.status === "choose" && !(i in chosen) && !skipped.has(i),
  ).length;

  const toggle = (i: number) =>
    setSkipped((prev) => {
      const next = new Set(prev);
      if (next.has(i)) next.delete(i);
      else next.add(i);
      return next;
    });

  return (
    <div className="flex flex-col gap-4">
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={
          "Paste the note here, e.g.\nmilk x2\nbananas\nsomething for Nora's lunches\nbin bags"
        }
        className="min-h-32 text-sm"
        aria-label="Shopping note"
      />
      <div>
        <Button variant="outline" onClick={go} disabled={busy || !text.trim()}>
          {busy && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
          {busy ? "Reading…" : "Go"}
        </Button>
      </div>

      {items && items.length === 0 && (
        <p className="text-sm text-muted-foreground">
          Nothing to buy found in that note.
        </p>
      )}

      {items && items.length > 0 && (
        <>
          <div className="flex flex-col divide-y rounded-lg border">
            {items.map((item, i) => {
              const pick = pickFor(item, i);
              const on = !skipped.has(i);
              return (
                <div
                  key={i}
                  className={`p-3 text-sm flex flex-col gap-1.5 ${on ? "" : "opacity-50"}`}
                >
                  <div className="flex items-start gap-2">
                    <Checkbox
                      checked={on}
                      onCheckedChange={() => toggle(i)}
                      aria-label={`Include ${item.name}`}
                      className="mt-0.5"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-medium leading-snug">
                        {item.name}{" "}
                        <span className="font-normal text-muted-foreground">
                          · {item.amount}
                        </span>
                      </p>
                      {item.line.toLowerCase() !== item.name.toLowerCase() && (
                        <p className="text-xs text-muted-foreground">
                          “{item.line}”
                        </p>
                      )}
                      {item.note && (
                        <p className="text-xs text-muted-foreground">
                          {item.note}
                        </p>
                      )}
                    </div>
                    {item.status === "search" && (
                      <Badge variant="outline">search</Badge>
                    )}
                    {item.status === "choose" && !(i in chosen) && (
                      <Badge className="bg-amber-500 hover:bg-amber-500">
                        choose
                      </Badge>
                    )}
                  </div>

                  {on && item.status === "choose" && (
                    <div className="pl-6 flex flex-col gap-1">
                      <p className="text-xs font-medium text-amber-700 dark:text-amber-500">
                        {item.question}
                      </p>
                      {item.options.map((o) => (
                        <button
                          key={o.productId}
                          type="button"
                          onClick={() =>
                            setChosen((c) => ({ ...c, [i]: o.productId }))
                          }
                          className={`text-left text-xs rounded-md border px-2 py-1.5 ${chosen[i] === o.productId ? "border-primary bg-primary/5" : "hover:bg-muted"}`}
                        >
                          <OptionLine o={o} />
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={() => setChosen((c) => ({ ...c, [i]: "" }))}
                        className={`text-left text-xs rounded-md border px-2 py-1.5 ${chosen[i] === "" ? "border-primary bg-primary/5" : "hover:bg-muted"}`}
                      >
                        Something else: search Ocado
                      </button>
                    </div>
                  )}

                  {on && item.status !== "choose" && (
                    <div className="pl-6 text-xs flex flex-col gap-1">
                      {pick ? (
                        <OptionLine o={pick} />
                      ) : (
                        <a
                          href={ocadoSearchUrl(item.name)}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 hover:underline"
                        >
                          Search Ocado for “{item.name}”{" "}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                      {item.options.length > 1 && (
                        <button
                          type="button"
                          className="self-start text-muted-foreground hover:underline"
                          onClick={() => setExpanded(expanded === i ? null : i)}
                        >
                          {expanded === i
                            ? "Hide other options"
                            : `${item.options.length - 1} other option${item.options.length === 2 ? "" : "s"}`}
                        </button>
                      )}
                      {expanded === i && (
                        <div className="flex flex-col gap-1">
                          {item.options.map((o) => (
                            <button
                              key={o.productId}
                              type="button"
                              onClick={() =>
                                setChosen((c) => ({ ...c, [i]: o.productId }))
                              }
                              className={`text-left rounded-md border px-2 py-1.5 ${pick?.productId === o.productId ? "border-primary bg-primary/5" : "hover:bg-muted"}`}
                            >
                              <OptionLine o={o} />
                            </button>
                          ))}
                          <p className="text-muted-foreground">{item.reason}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="flex flex-col gap-2 rounded-lg bg-muted/50 p-3 text-sm">
            <p>
              <span className="font-medium">
                {formatPence(noteTotal(picks))}
              </span>{" "}
              for {picks.filter((p) => p.pick).length} known product
              {picks.filter((p) => p.pick).length === 1 ? "" : "s"}
              {picks.some((p) => !p.pick) &&
                `, plus ${picks.filter((p) => !p.pick).length} to search for`}
              {questions > 0 && (
                <span className="text-amber-700 dark:text-amber-500">
                  {" "}
                  · {questions} still to choose
                </span>
              )}
            </p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={picks.length === 0}
                onClick={() =>
                  copy(noteForClaude(picks), "for Claude in Chrome")
                }
              >
                Copy for Claude in Chrome
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={picks.length === 0}
                onClick={() => copy(noteAsText(picks), "the list")}
              >
                Copy list
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Give the Claude in Chrome text to Claude on an ocado.com tab where
              you&apos;re logged in, and it adds them to the basket.
            </p>
          </div>
        </>
      )}
    </div>
  );
}

function BasketTab() {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BasketCheck | null>(null);
  const [dropped, setDropped] = useState<Set<number>>(new Set());

  const check = async () => {
    setBusy(true);
    try {
      const { data } = await post<{ data: BasketCheck }>(
        "/api/ocado/basket-check",
        text,
      );
      setResult(data);
      setDropped(new Set());
    } catch (e: any) {
      toast({
        title: "Couldn't check the basket",
        description: e?.message,
        variant: "destructive",
      });
    } finally {
      setBusy(false);
    }
  };

  const swaps = (result?.suggestions ?? []).filter((_, i) => !dropped.has(i));
  const saving = swaps.reduce((sum, s) => sum + s.savingPence, 0);

  return (
    <div className="flex flex-col gap-4">
      <ol className="list-decimal pl-5 text-sm text-muted-foreground space-y-1">
        <li>On ocado.com, open your basket (trolley).</li>
        <li>
          Select everything on the page (Ctrl+A, or ⌘A on a Mac) and copy it.
        </li>
        <li>
          Paste it here and press Check. It compares against products and prices
          the app already knows.
        </li>
      </ol>
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder="Paste the basket page here"
        className="min-h-32 text-xs font-mono"
        aria-label="Basket page"
      />
      <div>
        <Button
          variant="outline"
          onClick={check}
          disabled={busy || !text.trim()}
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin mr-2" />}
          {busy ? "Checking…" : "Check"}
        </Button>
      </div>

      {result && (
        <>
          <p className="text-sm">
            {result.items} item{result.items === 1 ? "" : "s"},{" "}
            {formatPence(result.totalPence)}.{" "}
            {result.suggestions.length === 0
              ? "Nothing cheaper found among the products the app knows."
              : `${result.suggestions.length} possible swap${result.suggestions.length === 1 ? "" : "s"}${saving > 0 ? `, saving ${formatPence(saving)}` : ""}.`}
          </p>
          {result.suggestions.length > 0 && (
            <div className="flex flex-col divide-y rounded-lg border">
              {result.suggestions.map((s, i) => (
                <div
                  key={i}
                  className={`p-3 text-sm flex items-start gap-2 ${dropped.has(i) ? "opacity-50" : ""}`}
                >
                  <Checkbox
                    checked={!dropped.has(i)}
                    className="mt-0.5"
                    aria-label={`Swap ${s.name}`}
                    onCheckedChange={() =>
                      setDropped((prev) => {
                        const next = new Set(prev);
                        if (next.has(i)) next.delete(i);
                        else next.add(i);
                        return next;
                      })
                    }
                  />
                  <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                    <p className="leading-snug">
                      {s.quantity > 1 && `${s.quantity} × `}
                      {s.name}{" "}
                      <span className="text-muted-foreground">
                        · {formatPence(s.costPence)}
                      </span>
                    </p>
                    <p className="text-xs">
                      → <OptionLine o={s.swap} />
                    </p>
                    <p className="text-xs text-muted-foreground">{s.reason}</p>
                  </div>
                  {s.kind === "cheaper" ? (
                    <Badge className="bg-emerald-600 hover:bg-emerald-600 shrink-0">
                      −{formatPence(s.savingPence)}
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="shrink-0">
                      better value
                    </Badge>
                  )}
                </div>
              ))}
            </div>
          )}
          {swaps.length > 0 && (
            <div>
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  copy(swapsForClaude(swaps), "for Claude in Chrome")
                }
              >
                Copy swaps for Claude in Chrome
              </Button>
            </div>
          )}
          {result.unchecked.length > 0 && (
            <details className="text-xs text-muted-foreground">
              <summary className="cursor-pointer">
                {result.unchecked.length} item
                {result.unchecked.length === 1 ? "" : "s"} with nothing known to
                compare
              </summary>
              <p className="mt-1">{result.unchecked.join(", ")}</p>
            </details>
          )}
        </>
      )}
    </div>
  );
}

export function QuickList({ open, onOpenChange }: QuickListProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-xl overflow-y-auto p-4">
        <SheetHeader className="p-0 mb-4">
          <SheetTitle>Paste a list</SheetTitle>
          <SheetDescription>
            Turn a shopping note into Ocado products, best value first, or check
            your Ocado basket for cheaper swaps. Experimental.
          </SheetDescription>
        </SheetHeader>
        <Tabs defaultValue="note">
          <TabsList className="mb-4">
            <TabsTrigger value="note">Shopping note</TabsTrigger>
            <TabsTrigger value="basket">Check my basket</TabsTrigger>
          </TabsList>
          <TabsContent value="note">
            <NoteTab />
          </TabsContent>
          <TabsContent value="basket">
            <BasketTab />
          </TabsContent>
        </Tabs>
      </SheetContent>
    </Sheet>
  );
}
