import type { ReactNode } from "react";
import { KeepI80 } from "@/components/KeepI80";

export const proseLink =
  "font-semibold text-highway underline decoration-amber underline-offset-2 hover:text-amber-dark";

/** A question or topic as a heading, with a few plain paragraphs under it. */
export function Prose({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mt-10">
      <h2 className="border-b border-ink pb-2 font-serif text-2xl font-semibold">
        <KeepI80 text={title} />
      </h2>
      <div className="mt-3 max-w-3xl space-y-3 text-base leading-relaxed text-ink-soft">{children}</div>
    </section>
  );
}
