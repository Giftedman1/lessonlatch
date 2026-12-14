import Link from "next/link";
import { CourseArtwork } from "./course-artwork";
import type { DiscoveryCourse } from "../lib/discovery";
import { courseDuration } from "../lib/course-profile";
import { dollars } from "../lib/money";

export function DiscoveryCourseCard({
  course,
  heading = "h3",
}: {
  course: DiscoveryCourse;
  heading?: "h2" | "h3";
}) {
  const paid = course.checkpoints.filter((cp) => !cp.preview);
  const first = paid.reduce<string | undefined>(
    (lowest, cp) =>
      lowest === undefined || BigInt(cp.cents) < BigInt(lowest)
        ? cp.cents
        : lowest,
    undefined,
  );
  const Heading = heading;
  return (
    <article
      className={
        "discovery-card" + (course.cover ? "" : " discovery-card-text")
      }
    >
      {course.cover && (
        <div className="discovery-cover">
          <CourseArtwork
            source={course.cover}
            variant={course.artworkVariant}
          />
        </div>
      )}
      <div className="discovery-card-body">
        {course.previewHref && (
          <span className="tag discovery-preview-tag">Free preview</span>
        )}
        <Heading>
          <Link href={"/courses/" + course.slug}>{course.displayTitle}</Link>
        </Heading>
        <p className="muted discovery-course-author">By {course.educator}</p>
        <p className="muted">{course.summary}</p>
        <ul className="discovery-meta" aria-label="Course details">
          {course.category && <li>{course.category}</li>}
          {course.minutes && <li>{courseDuration(course.minutes)}</li>}
          {course.lessons && <li>{course.lessons} lessons</li>}
          {paid.length > 0 && <li>{paid.length} paid checkpoints</li>}
          {course.tools && <li>{course.tools.join(" · ")}</li>}
        </ul>
        <p className="discovery-pricing">
          <strong className="figure">{dollars(course.fullCents)}</strong>{" "}
          full-course reference price
          {first !== undefined && (
            <span>
              {" "}
              · Checkpoints from {dollars(first).replace(/\.00$/, "")}
            </span>
          )}
        </p>
        <div className="row">
          <Link className="btn dark" href={"/courses/" + course.slug}>
            View course
          </Link>
          {course.previewHref && (
            <Link className="inline-link" href={course.previewHref}>
              Open free preview
            </Link>
          )}
        </div>
      </div>
    </article>
  );
}
