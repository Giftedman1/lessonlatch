import { recordLesson } from "./account/lesson-actions";

export function LessonProgress({
  checkpoint,
  lesson,
  completed,
}: {
  checkpoint: string;
  lesson: string;
  completed: boolean;
}) {
  return (
    <form action={recordLesson} className="row">
      <input type="hidden" name="checkpoint" value={checkpoint} />
      <input type="hidden" name="lesson" value={lesson} />
      <span className={completed ? "tag owned" : "tag"}>
        {completed ? "Lesson completed" : "Lesson available"}
      </span>
      <button name="change" value="resume" className="btn alt">
        Save resume point
      </button>
      <button
        name="change"
        value={completed ? "undo" : "complete"}
        className="btn alt"
      >
        {completed ? "Mark as incomplete" : "Mark lesson complete"}
      </button>
    </form>
  );
}
