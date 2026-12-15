import Image from "next/image";
import "./course-artwork.css";

// Derived from the five synthetic rows in the published v1.0.0 public preview.
const publicSample = [
  ["T0001", "Starter", "3"],
  ["T0002", "Plus", "1"],
  ["T0003", "Standard", "6"],
  ["T0004", "Starter", "3"],
  ["T0005", "Standard", "4"],
];

export function CourseArtwork({
  source,
  variant,
  compact = false,
}: {
  source: string;
  variant?: "telecom-case";
  compact?: boolean;
}) {
  if (variant !== "telecom-case")
    return (
      <Image
        src={source}
        width={480}
        height={270}
        alt=""
        unoptimized={source.startsWith("/api/v1/marketplace/files/")}
      />
    );

  // The cover is supplementary to the complete course title in the adjacent HTML.
  return (
    <div
      aria-hidden="true"
      className={"course-artwork" + (compact ? " course-artwork-compact" : "")}
    >
      <div className="course-artwork-title">
        <span>Telecom case</span>
        <strong>
          Customer
          <br />
          Churn Analysis
        </strong>
      </div>
      <div className="course-artwork-extract">
        <p>Public sample</p>
        <table>
          <thead>
            <tr>
              <th>Account</th>
              <th>Plan</th>
              <th>Contacts</th>
            </tr>
          </thead>
          <tbody>
            {publicSample.map(([id, plan, contacts]) => (
              <tr key={id}>
                <td>{id}</td>
                <td>{plan}</td>
                <td>{contacts}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
