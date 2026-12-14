export const fullCoursePurchase = {
  program: "50000000-0000-4000-8000-000000000003",
  email: "lessonlatch-pudge-full-course@example.invalid",
  course: "20000000-0000-4000-8000-000000000001",
  price: "40000000-0000-4000-8000-000000000001",
  coverage: [
    "30000000-0000-4000-8000-000000000002",
    "30000000-0000-4000-8000-000000000003",
    "30000000-0000-4000-8000-000000000004",
  ],
};

export function matchesFullCourseOrder(order, learner) {
  return (
    order.slot === 3 &&
    order.learner_id === learner &&
    order.course_id === fullCoursePurchase.course &&
    order.price_version_id === fullCoursePurchase.price &&
    order.target_checkpoint === null &&
    order.principal === "12000000" &&
    order.fee_cap === "1000" &&
    Number(order.reference_cents) === 1200 &&
    Array.isArray(order.coverage) &&
    order.coverage.length === fullCoursePurchase.coverage.length &&
    order.coverage.every(
      (id, index) => id === fullCoursePurchase.coverage[index],
    )
  );
}

export async function verifyFullCourseConfiguration(db, learner) {
  if (
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      learner ?? "",
    )
  )
    throw new Error(
      "The separately approved Phase 4F learner UUID is required.",
    );
  const { program, email, course, price, coverage } = fullCoursePurchase;
  const {
    rows: [result],
  } = await db.query(
    `
    select (lessonlatch.pudge_program($1)).global_cap=24001000
      and not exists(select 1 from lessonlatch.programs p where p.mode='pudge' and
        (p.checkout_enabled or lessonlatch.pudge_armed(p.id)))
      and (select amount=15001000 from lessonlatch.pudge_exposure where single)
      and exists(select 1 from auth.users where id=$2 and lower(email)=$3 and email_confirmed_at is not null)
      and (lessonlatch.pudge_next($1)).slot=3
      and (lessonlatch.pudge_next($1)).learner_id=$2
      and not exists(select 1 from lessonlatch.budgets b where b.learner_id=$2)
      and exists(select 1 from lessonlatch.learner_price_versions v where v.learner_id=$2 and v.course_id=$4 and v.price_version_id=$5)
      and lessonlatch.pudge_scope(jsonb_populate_record(null::lessonlatch.quotes,
        jsonb_build_object('learner_id',$2::uuid,'program_id',$1::uuid,'course_id',$4::uuid,
          'price_version_id',$5::uuid,'coverage',$6::uuid[],'principal',12000000,'fee_cap',1000,'reference_cents',1200)))=3
      as ready
  `,
    [program, learner, email, course, price, coverage],
  );
  if (result?.ready !== true)
    throw new Error("Disarmed Phase 4F configuration is not ready.");
}
