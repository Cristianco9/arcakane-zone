import { useId, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDownIcon } from "../../../components/icons";
import { cn } from "../../../lib/cn";
import type { HelpQuestion } from "../content";

interface FaqAccordionProps {
  questions: readonly HelpQuestion[];
}

export function FaqAccordion({ questions }: FaqAccordionProps) {
  const baseId = useId();
  const [openId, setOpenId] = useState<string | null>(null);

  return (
    <ul className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10 bg-ink-950/60">
      {questions.map((question) => {
        const open = openId === question.id;
        const buttonId = `${baseId}-button-${question.id}`;
        const panelId = `${baseId}-panel-${question.id}`;

        return (
          <li key={question.id}>
            <h3>
              <button
                id={buttonId}
                type="button"
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => setOpenId(open ? null : question.id)}
                className="flex w-full items-center justify-between gap-4 px-4 py-4 text-left text-sm font-semibold text-white transition hover:bg-white/5 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none sm:px-5"
              >
                <span>{question.question}</span>
                <ChevronDownIcon
                  className={cn(
                    "h-4 w-4 shrink-0 text-brand-300 transition-transform motion-reduce:transition-none",
                    open && "rotate-180",
                  )}
                />
              </button>
            </h3>

            <div
              id={panelId}
              role="region"
              aria-labelledby={buttonId}
              hidden={!open}
              className="px-4 pb-4 text-sm leading-relaxed text-slate-300 sm:px-5 sm:pb-5"
            >
              <p>{question.answer}</p>
              {question.links?.length ? (
                <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-2">
                  {question.links.map((link) => (
                    <li key={`${question.id}-${link.to}-${link.label}`}>
                      <Link
                        to={link.to}
                        className="inline-flex items-center rounded text-sm font-semibold text-brand-300 underline-offset-2 transition hover:text-brand-200 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-300 motion-reduce:transition-none"
                      >
                        {link.label}
                      </Link>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
