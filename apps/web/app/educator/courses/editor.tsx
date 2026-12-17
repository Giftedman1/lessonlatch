"use client";

import { useState } from "react";
import type { DraftDocument } from "../../../lib/marketplace";
import { PendingSubmit } from "../../pending-submit";
import { manageCourse } from "./actions";

export function CourseEditor({
  id,
  revision,
  initial,
}: {
  id: string;
  revision: number;
  initial: DraftDocument;
}) {
  const [doc, setDoc] = useState(initial);
  const [suggestSlug, setSuggestSlug] = useState(!initial.slug);
  function changeTitle(title: string) {
    const slug = (
      title
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .match(/[a-z0-9]+/g) ?? []
    )
      .slice(0, 5)
      .map((word) => word.slice(0, 24))
      .join("-")
      .slice(0, 70)
      .replace(/-$/, "");
    setDoc((previous) => ({
      ...previous,
      title,
      slug: suggestSlug ? (slug.length > 1 ? slug : "") : previous.slug,
    }));
  }
  const update = <K extends keyof DraftDocument>(
    key: K,
    value: DraftDocument[K],
  ) => setDoc((previous) => ({ ...previous, [key]: value }));
  function part(
    index: number,
    changes: Partial<DraftDocument["parts"][number]>,
  ) {
    setDoc((previous) => ({
      ...previous,
      parts: previous.parts.map((p, i) =>
        i === index ? { ...p, ...changes } : p,
      ),
    }));
  }
  function move(index: number, offset: number) {
    const parts = [...doc.parts];
    [parts[index], parts[index + offset]] = [
      parts[index + offset]!,
      parts[index]!,
    ];
    update("parts", parts);
  }
  const total = doc.parts.reduce((sum, p) => sum + Number(p.cents), 0);
  return (
    <form
      className="stack"
      action={async (form) => {
        form.set("document", JSON.stringify(doc));
        await manageCourse(form);
      }}
    >
      <input type="hidden" name="op" value="save" />
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="revision" value={revision} />
      <section className="panel stack">
        <h2>Course information</h2>
        <label>
          Title
          <input
            value={doc.title}
            onChange={(e) => changeTitle(e.target.value)}
            maxLength={120}
          />
        </label>
        <label>
          Course URL slug
          <input
            value={doc.slug}
            onChange={(e) => {
              setSuggestSlug(false);
              update("slug", e.target.value);
            }}
            maxLength={70}
            placeholder="example-course"
            pattern="[a-z0-9]{2,24}(-[a-z0-9]{1,24}){0,4}"
            title="Use lowercase letters, numbers and hyphens"
          />
        </label>
        <label>
          Description
          <textarea
            rows={4}
            placeholder="Describe what learners will gain."
            value={doc.summary}
            onChange={(e) => update("summary", e.target.value)}
            maxLength={4000}
          />
        </label>
        <label>
          Category
          <input
            value={doc.category}
            onChange={(e) => update("category", e.target.value)}
            maxLength={80}
          />
        </label>
        <label>
          Difficulty
          <select
            value={doc.difficulty}
            onChange={(e) =>
              update(
                "difficulty",
                e.target.value as DraftDocument["difficulty"],
              )
            }
          >
            <option>Beginner</option>
            <option>Intermediate</option>
            <option>Advanced</option>
          </select>
        </label>
        <label>
          Learning objectives
          <textarea
            rows={4}
            placeholder="Describe what learners will gain."
            value={doc.objectives}
            onChange={(e) => update("objectives", e.target.value)}
            maxLength={4000}
          />
        </label>
      </section>
      <section className="panel stack">
        <h2>Curriculum and pricing</h2>
        <p>
          Include one free preview and at least one paid checkpoint. The
          full-course price is the sum of its paid checkpoints.
        </p>
        {doc.parts.map((p, index) => (
          <fieldset key={p.key} className="panel stack">
            <legend>Checkpoint {index + 1}</legend>
            <label>
              Checkpoint title
              <input
                value={p.title}
                onChange={(e) => part(index, { title: e.target.value })}
                maxLength={120}
              />
            </label>
            <label>
              Checkpoint summary
              <textarea
                value={p.summary}
                onChange={(e) => part(index, { summary: e.target.value })}
                maxLength={1200}
              />
            </label>
            <label className="row">
              <input
                type="checkbox"
                checked={p.preview}
                onChange={(e) =>
                  part(index, {
                    preview: e.target.checked,
                    cents: "0",
                    shannons: "0",
                  })
                }
              />
              Free preview
            </label>
            {!p.preview && (
              <div className="row">
                <label>
                  Reference price in US cents
                  <input
                    inputMode="numeric"
                    value={p.cents}
                    onChange={(e) =>
                      part(index, {
                        cents: e.target.value.replace(/\D/g, "") || "0",
                      })
                    }
                    maxLength={6}
                  />
                </label>
                <label>
                  Sponsored Testnet price in shannons
                  <input
                    inputMode="numeric"
                    value={p.shannons}
                    onChange={(e) =>
                      part(index, {
                        shannons: e.target.value.replace(/\D/g, "") || "0",
                      })
                    }
                    maxLength={15}
                  />
                </label>
              </div>
            )}
            {p.lessons.map((lesson, i) => (
              <fieldset key={i} className="stack">
                <legend>Lesson {i + 1}</legend>
                <label>
                  Lesson title
                  <input
                    value={lesson.title}
                    onChange={(e) =>
                      part(index, {
                        lessons: p.lessons.map((l, k) =>
                          k === i ? { ...l, title: e.target.value } : l,
                        ),
                      })
                    }
                    maxLength={120}
                  />
                </label>
                <label>
                  Lesson content
                  <textarea
                    rows={6}
                    value={lesson.body}
                    onChange={(e) =>
                      part(index, {
                        lessons: p.lessons.map((l, k) =>
                          k === i ? { ...l, body: e.target.value } : l,
                        ),
                      })
                    }
                    maxLength={16000}
                  />
                </label>
                <div>
                  <button
                    className="btn alt"
                    type="button"
                    onClick={() =>
                      part(index, {
                        lessons: p.lessons.filter((_, k) => k !== i),
                      })
                    }
                  >
                    Remove lesson {i + 1}
                  </button>
                </div>
              </fieldset>
            ))}
            <div className="row">
              <button
                className="btn alt"
                type="button"
                disabled={p.lessons.length >= 12}
                onClick={() =>
                  part(index, {
                    lessons: [...p.lessons, { title: "", body: "" }],
                  })
                }
              >
                Add lesson
              </button>
              <button
                className="btn alt"
                type="button"
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                Move up
              </button>
              <button
                className="btn alt"
                type="button"
                disabled={index === doc.parts.length - 1}
                onClick={() => move(index, 1)}
              >
                Move down
              </button>
              <button
                className="btn alt"
                type="button"
                onClick={() =>
                  update(
                    "parts",
                    doc.parts.filter((_, i) => i !== index),
                  )
                }
              >
                Remove checkpoint
              </button>
            </div>
          </fieldset>
        ))}
        <div>
          <button
            className="btn alt"
            type="button"
            disabled={doc.parts.length >= 12}
            onClick={() =>
              update("parts", [
                ...doc.parts,
                {
                  key: crypto.randomUUID(),
                  title: "",
                  summary: "",
                  preview: doc.parts.length === 0,
                  cents: "0",
                  shannons: "0",
                  lessons: [{ title: "", body: "" }],
                },
              ])
            }
          >
            Add checkpoint
          </button>
        </div>
        <p>
          Full-course reference price{" "}
          <strong>${(total / 100).toFixed(2)}</strong>
        </p>
      </section>
      <div>
        <PendingSubmit busy="Saving draft…">Save draft</PendingSubmit>
      </div>
    </form>
  );
}
