/**
 * Branch from the roll number: 26FE1A43xx is CAI and 26FE1A44xx is CSD.
 * The first match decides, because serial numbers can contain the other
 * branch's digits (26FE1A4430 is CSD, although it also contains "43").
 */
export function getBranchFromRoll(rollNumber?: string | null): 'CAI' | 'CSD' | null {
  const match = (rollNumber || '').match(/43|44/);
  return match ? (match[0] === '43' ? 'CAI' : 'CSD') : null;
}

/** The student's real year and section. "All" means that no section is recorded. */
export function getStudentAssignment(profile: any) {
  const roll = (profile.roll_number || '').toUpperCase();
  const isFirstYear = Number(profile.year) === 1 || roll.startsWith('26FE');
  const year = isFirstYear ? 1 : (Number(profile.year) || 3);
  const section = (isFirstYear && getBranchFromRoll(roll)) || profile.section || 'All';

  return { year, section };
}

export function getTaskAssignment(task: any) {
  return {
    year: Number(task.metadata?.year ?? task.year),
    section: task.metadata?.section || task.section || null
  };
}

export function isTaskAssignedToStudent(task: any, profile: any) {
  const student = getStudentAssignment(profile);
  const assignment = getTaskAssignment(task);

  if (assignment.year !== student.year) return false;
  if (student.year === 1 || student.year === 2) {
    return !assignment.section || assignment.section === 'All' || assignment.section === student.section;
  }
  return true;
}

/** For faculty lists: does a student belong in this section filter? Students with no section always show. */
export function isInSection(profile: any, filter: string) {
  const { section } = getStudentAssignment(profile);
  return filter.toLowerCase() === 'all' || section === 'All' || section === filter;
}

/** For faculty lists: is a task given to this year and section? "All" as the section means any. */
export function isTaskForSection(task: any, year: number, section: string) {
  const assigned = getTaskAssignment(task);
  if (assigned.year !== year) return false;
  return year === 3 || section === 'All' || !assigned.section || assigned.section === 'All' || assigned.section === section;
}
