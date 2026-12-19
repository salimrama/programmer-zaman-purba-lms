export const QUIZ_SECONDS_PER_QUESTION = 300;

export const QUIZ_SUBMIT_GRACE_SECONDS = 10;

export function getQuizDurationSeconds(questionCount: number): number {
  if (!Number.isFinite(questionCount) || questionCount <= 0) {
    return 0;
  }
  return Math.floor(questionCount) * QUIZ_SECONDS_PER_QUESTION;
}

export function getQuizDurationMinutes(questionCount: number): number {
  return Math.floor(getQuizDurationSeconds(questionCount) / 60);
}
