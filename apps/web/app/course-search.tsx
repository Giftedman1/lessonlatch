"use client";

import { useId, useState, type KeyboardEvent } from "react";

import { searchCourses, type SearchableCourse } from "../lib/course-search";

export function CourseSearch({
  courses,
  available,
}: {
  courses: SearchableCourse[];
  available: boolean;
}) {
  const id = useId();

  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const results = searchCourses(courses, query).slice(0, 6);
  const close = () => {
    setOpen(false);
    setActive(-1);
  };
  const select = (course: SearchableCourse) => {
    close();
    // Use document navigation to show the browser loading indicator.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.href = "/courses/" + course.slug;
  };

  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape" && open) {
      event.preventDefault();
      close();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      setOpen(true);
      if (results.length) {
        const step = event.key === "ArrowDown" ? 1 : -1;
        setActive((index) =>
          index < 0
            ? step > 0
              ? 0
              : results.length - 1
            : (index + step + results.length) % results.length,
        );
      }
    } else if (event.key === "Enter" && open && results[active]) {
      event.preventDefault();
      select(results[active]);
    }
  }

  return (
    <form
      action="/catalogue"
      role="search"
      aria-label="Course search"
      className="discovery-search"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) close();
      }}
    >
      <label className="sr-only" htmlFor={id}>
        Search courses
      </label>
      <input
        id={id}
        name="q"
        type="search"
        role="combobox"
        placeholder="Search courses"
        maxLength={100}
        autoComplete="off"
        value={query}
        aria-autocomplete="list"
        aria-controls={id + "-results"}
        aria-expanded={open}
        aria-activedescendant={
          open && results[active] ? id + "-option-" + active : undefined
        }
        onKeyDown={keys}
        onFocus={() => setOpen(true)}
        onClick={() => setOpen(true)}
        onChange={(event) => {
          setQuery(event.target.value);
          setActive(-1);
          setOpen(true);
        }}
      />
      <button type="submit" aria-label="Search courses" onClick={close}>
        <svg
          aria-hidden="true"
          width="19"
          height="19"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
        >
          <circle cx="10.5" cy="10.5" r="6.5" />
          <path d="m16 16 4 4" />
        </svg>
      </button>
      <div hidden={!open} className="discovery-search-panel">
        <p role="status">
          {!available
            ? "Course search is temporarily unavailable."
            : !results.length
              ? "No courses match your search."
              : query.trim()
                ? null
                : "Published courses"}
        </p>
        <ul
          id={id + "-results"}
          role="listbox"
          aria-label="Matching published courses"
        >
          {results.map((course, index) => (
            <li
              key={course.slug}
              id={id + "-option-" + index}
              role="option"
              aria-selected={active === index}
              onPointerDown={(event) => event.preventDefault()}
              onClick={() => select(course)}
            >
              <span>{course.displayTitle}</span>
              <small>{course.educator}</small>
            </li>
          ))}
        </ul>
        {query.trim() && results.length > 0 && (
          <p className="sr-only" role="status">
            {results.length} matching courses shown.
          </p>
        )}
      </div>
    </form>
  );
}
