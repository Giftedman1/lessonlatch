"use client";

import Link from "next/link";
import { useEffect, useRef, useSyncExternalStore } from "react";

export type CurriculumSection = {
  id: string;
  title: string;
  href: string;
  status: string;
  active: boolean;
  lessons: { id: string; title: string }[];
};

function subscribe(listener: () => void) {
  window.addEventListener("hashchange", listener);
  return () => window.removeEventListener("hashchange", listener);
}
function currentAnchor() {
  return window.location.hash.slice(1);
}

export function WorkspaceCurriculum({
  sections,
}: {
  sections: CurriculumSection[];
}) {
  const disclosure = useRef<HTMLDetailsElement>(null);
  const anchor = useSyncExternalStore(subscribe, currentAnchor, () => "");
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 800px)");
    const sync = () => {
      if (disclosure.current) disclosure.current.open = wide.matches;
    };
    sync();
    wide.addEventListener("change", sync);
    return () => wide.removeEventListener("change", sync);
  }, []);

  return (
    <details className="panel workspace-curriculum" ref={disclosure}>
      <summary>Course curriculum</summary>
      <nav
        aria-label="Course curriculum"
        className="workspace-curriculum-content"
      >
        <ol>
          {sections.map((section) => {
            const selected = section.lessons.some((item) => item.id === anchor)
              ? anchor
              : section.lessons[0]?.id;
            return (
              <li key={section.id}>
                <Link
                  href={section.href}
                  prefetch={false}
                  aria-current={section.active ? "page" : undefined}
                >
                  {section.title}
                </Link>
                <p className="micro muted">{section.status}</p>
                {section.lessons.length > 0 && (
                  <ol className="workspace-lessons">
                    {section.lessons.map((lesson) => (
                      <li key={lesson.id}>
                        <a
                          href={"#" + lesson.id}
                          aria-current={
                            selected === lesson.id ? "location" : undefined
                          }
                          onClick={() => {
                            if (
                              disclosure.current &&
                              !window.matchMedia("(min-width: 800px)").matches
                            )
                              disclosure.current.open = false;
                          }}
                        >
                          {lesson.title}
                        </a>
                      </li>
                    ))}
                  </ol>
                )}
              </li>
            );
          })}
        </ol>
        {sections.some((item) => item.active && item.lessons.length > 0) && (
          <a
            className="inline-link micro"
            href="#resources"
            onClick={() => {
              if (
                disclosure.current &&
                !window.matchMedia("(min-width: 800px)").matches
              )
                disclosure.current.open = false;
            }}
          >
            Resources for this checkpoint
          </a>
        )}
      </nav>
    </details>
  );
}
