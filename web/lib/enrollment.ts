export type PublicEnrollment = {
  classId: string;
  className: string;
  joinCode: string;
  netacadCourseId: string;
};

export function publicEnrollment(klass: {
  id: string;
  name: string;
  joinCode: string;
  netacadCourseId: string;
}): PublicEnrollment {
  return {
    classId: klass.id,
    className: klass.name,
    joinCode: klass.joinCode,
    netacadCourseId: klass.netacadCourseId,
  };
}

/** Classes the student still sees in the extension. Hidden rows stay in the database. */
export function visibleStudentEnrollments<T extends { hiddenAt: Date | null }>(rows: T[]) {
  return rows.filter((row) => row.hiddenAt == null);
}

export function pickActiveEnrollment<T extends { classId: string }>(
  list: T[],
  previousClassId: string | null | undefined,
): T | null {
  if (list.length === 0) return null;
  return list.find((item) => item.classId === previousClassId) ?? list[0];
}
