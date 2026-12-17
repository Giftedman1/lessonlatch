import { FragmentLink as Link } from "../../../fragment-link";
import { notFound } from "next/navigation";
import { z } from "zod";
import {
  blankDocument,
  draftView,
  draftDocument,
  marketClient,
} from "../../../../lib/marketplace";
import { manageCourse, uploadResource } from "../actions";
import { PendingSubmit } from "../../../pending-submit";
import { CourseEditor } from "../editor";

export const dynamic = "force-dynamic";
export default async function Draft({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ preview?: string; status?: string }>;
}) {
  const id = z.uuid().safeParse((await params).id).data;
  const client = await marketClient();
  if (!id || !client) notFound();
  const result = await client.rpc("market_workspace", {
    kind: "draft",
    target: id,
  });
  const draft = draftView.safeParse(result.data).data;
  if (!draft) notFound();
  const query = await searchParams;
  const doc = draftDocument.safeParse(draft.document).data ?? blankDocument;
  const role = await client.rpc("market_workspace", { kind: "role" });
  const canEdit =
    (draft.stage === "draft" || draft.stage === "rejected") && !role.error;
  return (
    <section className="stack">
      <header className="stack">
        <Link href="/educator/courses">Manage courses</Link>
        <h1>{doc.title || "Untitled draft"}</h1>
        <p>
          Revision {draft.revision} · {draft.stage}
        </p>
        {draft.feedback && <p>Review feedback · {draft.feedback}</p>}
        {query.status && (
          <p role="status">
            {query.status === "uploaded"
              ? "Resource uploaded and attached."
              : query.status === "saved"
                ? "Changes saved."
                : query.status === "slug"
                  ? "That course URL is already in use. Choose a different slug and try again."
                  : query.status === "stale"
                    ? "This draft changed. Review the latest revision."
                    : query.status === "upload"
                      ? "The resource was not attached. Check its type, size and draft revision."
                      : "Save a complete draft with a cover, a unique URL, priced checkpoints and one free preview before submitting."}
          </p>
        )}
        <Link href={query.preview ? "?" : "?preview=1"}>
          {query.preview ? "Back to draft details" : "Preview saved draft"}
        </Link>
      </header>
      {query.preview || !canEdit ? (
        <section className="panel stack">
          <p>{doc.summary}</p>
          <p>
            {doc.category} · {doc.difficulty}
          </p>
          <h2>Learning objectives</h2>
          <p className="market-prose">{doc.objectives}</p>
          {doc.parts.map((p) => (
            <section className="stack" key={p.key}>
              <h3>
                {p.title} {p.preview ? "· Free preview" : ""}
              </h3>
              <p>{p.summary}</p>
              {p.lessons.map((l, i) => (
                <article key={i}>
                  <h4>{l.title}</h4>
                  <p className="market-prose">{l.body}</p>
                </article>
              ))}
            </section>
          ))}
        </section>
      ) : (
        <CourseEditor
          key={draft.revision}
          id={id}
          revision={draft.revision}
          initial={doc}
        />
      )}
      <section className="panel stack">
        <h2>Cover and downloads</h2>
        {draft.files.map((f) => (
          <div key={f.id} className="row">
            <a href={"/api/v1/marketplace/files/" + f.id + "?draft=1"}>
              {f.name}
            </a>
            {canEdit && !query.preview && (
              <form action={manageCourse}>
                <input type="hidden" name="id" value={id} />
                <input type="hidden" name="revision" value={draft.revision} />
                <input type="hidden" name="op" value="remove_file" />
                <input type="hidden" name="file" value={f.id} />
                <button className="btn alt">Remove</button>
              </form>
            )}
          </div>
        ))}
        {canEdit && !query.preview && (
          <form action={uploadResource} className="stack">
            <input type="hidden" name="id" value={id} />
            <input type="hidden" name="revision" value={draft.revision} />
            <label>
              Attach to
              <select name="slot">
                <option value="cover">Course cover · PNG</option>
                {doc.parts.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.title || "Untitled checkpoint"} · text download
                  </option>
                ))}
              </select>
            </label>
            <label>
              File
              <input type="file" name="file" required accept=".png,.txt" />
            </label>
            <p>
              PNG covers up to 2400 × 2400 and UTF-8 text downloads. Maximum 500
              KiB per file.
            </p>
            <div>
              <PendingSubmit className="btn alt" busy="Uploading resource…">
                Upload resource
              </PendingSubmit>
            </div>
          </form>
        )}
      </section>
      {canEdit && !query.preview && (
        <form action={manageCourse}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="revision" value={draft.revision} />
          <input type="hidden" name="op" value="submit" />
          <PendingSubmit busy="Submitting for review…">
            Submit saved revision for review
          </PendingSubmit>
        </form>
      )}
    </section>
  );
}
