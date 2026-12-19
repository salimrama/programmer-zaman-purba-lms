export const QUIZ_PASSING_GRADE_PERCENT = 85;

export const CERTIFICATE_MIN_QUIZ_SCORE_PERCENT = QUIZ_PASSING_GRADE_PERCENT;

export function isQuizScorePassing(scorePercent: number): boolean {
  return scorePercent >= QUIZ_PASSING_GRADE_PERCENT;
}
