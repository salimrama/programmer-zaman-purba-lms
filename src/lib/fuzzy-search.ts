export const FUZZY_COURSE_CATEGORIES = [
  "AI Agent",
  "Arsitektur",
  "Database",
  "DevOps",
  "Framework",
  "Fundamental",
  "Mobile",
  "Pemrograman",
  "Quality Assurance",
  "Tools",
] as const;

export const TECH_ALIASES: Readonly<Record<string, string>> = {
  db: "database",
  dtbs: "database",
  rdbms: "database",
  "basis data": "database",
  sql: "database",
  mysql: "database",
  postgres: "database",
  postgresql: "database",
  pg: "database",
  mongo: "database",
  mongodb: "database",
  redis: "database",
  js: "javascript",
  ts: "typescript",
  py: "python",
  go: "golang",
  fe: "frontend",
  "front end": "frontend",
  be: "backend",
  "back end": "backend",
  qa: "quality assurance",
  test: "quality assurance",
  testing: "quality assurance",
  ai: "ai agent",
  llm: "ai agent",
  agent: "ai agent",
  docker: "devops",
  k8s: "devops",
  kubernetes: "devops",
  cicd: "devops",
  cloud: "devops",
  flutter: "mobile",
  rn: "mobile",
  android: "mobile",
  ios: "mobile",
  git: "tools",
  cli: "tools",
  terminal: "tools",
  vscode: "tools",
  web: "fundamental",
  html: "fundamental",
  css: "fundamental",
};

export type MatchType = "exact" | "prefix" | "substring" | "fuzzy" | "alias";

export interface FuzzyMatchMetadata {
  score: number;
  matchType: MatchType;
  matchReason: string;
}

export interface SearchChapterInput {
  title: string;
  materials?: ReadonlyArray<{ title: string }>;
}

export interface SearchCourseInput {
  id: string;
  code: string;
  slug: string;
  title: string;
  category: string;
  description?: string | null;
  chapters?: ReadonlyArray<SearchChapterInput>;
}

export interface SearchPackageCourseInput {
  id?: string;
  slug?: string;
  title: string;
}

export interface SearchPackageInput {
  id: string;
  slug: string;
  title: string;
  tagline: string;
  description?: string | null;
  courses?: ReadonlyArray<SearchPackageCourseInput>;
  packageCourses?: ReadonlyArray<{
    course: SearchPackageCourseInput;
  }>;
}

export type FuzzyCourseResult<T extends SearchCourseInput> = T &
  FuzzyMatchMetadata;

export type FuzzyPackageResult<T extends SearchPackageInput> = T &
  FuzzyMatchMetadata;

type FieldKind =
  | "title"
  | "category"
  | "code"
  | "description"
  | "chapter"
  | "material"
  | "tagline"
  | "includedCourse";

interface PreparedField {
  kind: FieldKind;
  weight: number;
  raw: string;
  normalized: string;
  tokens: string[];
  aliasConcepts: string[];
  meta?: string;
}

interface QueryUnit {
  original: string;
  alias: string | null;
}

interface TokenMatch {
  score: number;
  matchType: MatchType;
  matchedText: string;
}

interface FieldMatchOutcome {
  field: PreparedField;
  match: TokenMatch;
  weightedScore: number;
}

const COURSE_FIELD_WEIGHTS = {
  title: 100,
  category: 82,
  code: 54,
  description: 46,
  chapter: 28,
  material: 24,
} as const;

const PACKAGE_FIELD_WEIGHTS = {
  title: 100,
  includedCourse: 58,
  tagline: 44,
  description: 34,
} as const;

const MIN_COURSE_SCORE = 12;
const MIN_PACKAGE_SCORE = 12;
const MIN_CATEGORY_SCORE = 35;
const ALIAS_FACTOR = 0.94;
const TRIGRAM_THRESHOLD = 0.55;

const PHRASE_ALIASES = Object.entries(TECH_ALIASES).filter(([alias]) =>
  alias.includes(" "),
);

const FIELD_PRIORITY: Record<FieldKind, number> = {
  title: 7,
  category: 6,
  code: 5,
  description: 4,
  tagline: 4,
  includedCourse: 3,
  chapter: 2,
  material: 1,
};

const MATCH_TYPE_ORDER: Record<MatchType, number> = {
  exact: 0,
  prefix: 1,
  substring: 2,
  alias: 3,
  fuzzy: 4,
};

export function normalizeText(value: string): string {
  return value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[-_/&,.]/g, " ")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(value: string): string[] {
  const normalized = normalizeText(value);
  return normalized ? normalized.split(" ") : [];
}

function capitalizeWords(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

function buildQueryUnits(query: string): QueryUnit[] {
  const tokens = tokenize(query);
  const units: QueryUnit[] = [];

  for (let index = 0; index < tokens.length; ) {
    let phraseMatch: { original: string; alias: string; span: number } | null =
      null;

    for (let span = Math.min(3, tokens.length - index); span >= 2; span--) {
      const phrase = tokens.slice(index, index + span).join(" ");
      const alias = TECH_ALIASES[phrase];
      if (alias) {
        phraseMatch = { original: phrase, alias, span };
        break;
      }
    }

    if (phraseMatch) {
      units.push({
        original: phraseMatch.original,
        alias: phraseMatch.alias,
      });
      index += phraseMatch.span;
      continue;
    }

    const token = tokens[index];
    units.push({
      original: token,
      alias: TECH_ALIASES[token] ?? null,
    });
    index += 1;
  }

  return units;
}

export function damerauLevenshtein(left: string, right: string): number {
  if (left === right) {
    return 0;
  }
  if (!left.length) {
    return right.length;
  }
  if (!right.length) {
    return left.length;
  }

  const matrix = Array.from({ length: left.length + 1 }, () =>
    new Array<number>(right.length + 1).fill(0),
  );

  for (let i = 0; i <= left.length; i++) {
    matrix[i][0] = i;
  }
  for (let j = 0; j <= right.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= left.length; i++) {
    for (let j = 1; j <= right.length; j++) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      let value = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost,
      );

      if (
        i > 1 &&
        j > 1 &&
        left[i - 1] === right[j - 2] &&
        left[i - 2] === right[j - 1]
      ) {
        value = Math.min(value, matrix[i - 2][j - 2] + 1);
      }

      matrix[i][j] = value;
    }
  }

  return matrix[left.length][right.length];
}

function buildTrigrams(value: string): Set<string> {
  const compact = value.replace(/\s+/g, "");
  if (!compact) {
    return new Set();
  }
  if (compact.length < 3) {
    return new Set([compact]);
  }
  const trigrams = new Set<string>();
  for (let index = 0; index <= compact.length - 3; index++) {
    trigrams.add(compact.slice(index, index + 3));
  }
  return trigrams;
}

export function trigramSimilarity(left: string, right: string): number {
  const leftSet = buildTrigrams(normalizeText(left));
  const rightSet = buildTrigrams(normalizeText(right));

  if (leftSet.size === 0 || rightSet.size === 0) {
    return 0;
  }

  let intersection = 0;
  for (const trigram of leftSet) {
    if (rightSet.has(trigram)) {
      intersection += 1;
    }
  }

  const union = leftSet.size + rightSet.size - intersection;
  return union > 0 ? intersection / union : 0;
}

function maxEditDistanceForLength(length: number): number {
  if (length <= 2) {
    return 0;
  }
  if (length <= 4) {
    return 1;
  }
  if (length <= 7) {
    return 2;
  }
  return 3;
}

function matchTokenDirect(
  queryToken: string,
  candidateToken: string,
): TokenMatch | null {
  if (!queryToken || !candidateToken) {
    return null;
  }

  if (queryToken === candidateToken) {
    return {
      score: 1,
      matchType: "exact",
      matchedText: candidateToken,
    };
  }

  if (candidateToken.startsWith(queryToken)) {
    const ratio = queryToken.length / candidateToken.length;
    return {
      score: Math.min(0.95, 0.86 + 0.08 * ratio),
      matchType: "prefix",
      matchedText: candidateToken,
    };
  }

  if (queryToken.length >= 2 && candidateToken.includes(queryToken)) {
    const ratio = queryToken.length / candidateToken.length;
    return {
      score: Math.min(0.8, 0.66 + 0.14 * ratio),
      matchType: "substring",
      matchedText: candidateToken,
    };
  }

  const maxDistance = maxEditDistanceForLength(queryToken.length);
  if (maxDistance > 0 && candidateToken.length >= 3) {
    const distance = damerauLevenshtein(queryToken, candidateToken);
    if (distance <= maxDistance) {
      const ratio =
        1 - distance / Math.max(queryToken.length, candidateToken.length);
      if (queryToken.length < 8 || ratio >= 0.62) {
        const score = Math.min(
          0.7,
          0.46 + 0.22 * ratio + (distance === 1 ? 0.03 : 0),
        );
        return {
          score,
          matchType: "fuzzy",
          matchedText: candidateToken,
        };
      }
    }
  }

  if (queryToken.length >= 5 && candidateToken.length >= 5) {
    const similarity = trigramSimilarity(queryToken, candidateToken);
    if (similarity >= TRIGRAM_THRESHOLD) {
      return {
        score: Math.min(0.56, 0.38 + 0.28 * similarity),
        matchType: "fuzzy",
        matchedText: candidateToken,
      };
    }
  }

  return null;
}

function hasTokenSequence(haystack: string[], needle: string[]): boolean {
  if (needle.length === 0 || needle.length > haystack.length) {
    return false;
  }
  for (let start = 0; start <= haystack.length - needle.length; start++) {
    let matches = true;
    for (let offset = 0; offset < needle.length; offset++) {
      if (haystack[start + offset] !== needle[offset]) {
        matches = false;
        break;
      }
    }
    if (matches) {
      return true;
    }
  }
  return false;
}

function matchTermAgainstTokens(
  term: string,
  candidateTokens: string[],
  candidateNormalized: string,
): TokenMatch | null {
  const termNormalized = normalizeText(term);
  if (!termNormalized || candidateTokens.length === 0) {
    return null;
  }

  const termTokens = termNormalized.split(" ");

  if (termTokens.length === 1) {
    let best: TokenMatch | null = null;
    for (const candidateToken of candidateTokens) {
      const match = matchTokenDirect(termTokens[0], candidateToken);
      if (match && (!best || match.score > best.score)) {
        best = match;
      }
    }
    return best;
  }

  const joined = candidateTokens.join(" ");
  if (joined === termNormalized) {
    return {
      score: 1,
      matchType: "exact",
      matchedText: termNormalized,
    };
  }

  if (
    joined.startsWith(`${termNormalized} `) ||
    candidateNormalized.startsWith(`${termNormalized} `)
  ) {
    return {
      score: 0.9,
      matchType: "prefix",
      matchedText: termNormalized,
    };
  }

  if (joined.includes(termNormalized)) {
    return {
      score: 0.74,
      matchType: "substring",
      matchedText: termNormalized,
    };
  }

  const perTokenMatches = termTokens.map((token) => {
    let best: TokenMatch | null = null;
    for (const candidateToken of candidateTokens) {
      const match = matchTokenDirect(token, candidateToken);
      if (match && (!best || match.score > best.score)) {
        best = match;
      }
    }
    return best;
  });

  if (perTokenMatches.every((match): match is TokenMatch => Boolean(match))) {
    const average =
      perTokenMatches.reduce((total, match) => total + match.score, 0) /
      perTokenMatches.length;
    const worstType = perTokenMatches.reduce<MatchType>((current, match) => {
      return MATCH_TYPE_ORDER[match.matchType] > MATCH_TYPE_ORDER[current]
        ? match.matchType
        : current;
    }, "exact");
    return {
      score: Math.min(0.86, average * 0.92),
      matchType: worstType,
      matchedText: hasTokenSequence(candidateTokens, termTokens)
        ? termTokens.join(" ")
        : perTokenMatches[0].matchedText,
    };
  }

  return null;
}

function buildCandidateAliasConcepts(tokens: string[]): string[] {
  const concepts = new Set<string>();

  for (const token of tokens) {
    const canonical = TECH_ALIASES[token];
    if (canonical) {
      concepts.add(canonical);
    }
  }

  const padded = ` ${tokens.join(" ")} `;
  for (const [alias, canonical] of PHRASE_ALIASES) {
    if (padded.includes(` ${alias} `)) {
      concepts.add(canonical);
    }
  }

  return Array.from(concepts);
}

function createField(
  kind: FieldKind,
  raw: string,
  weight: number,
  meta?: string,
): PreparedField {
  const normalized = normalizeText(raw);
  const tokens = normalized ? normalized.split(" ") : [];

  return {
    kind,
    weight,
    raw,
    normalized,
    tokens,
    aliasConcepts: buildCandidateAliasConcepts(tokens),
    meta,
  };
}

function matchTermAgainstField(
  term: string,
  field: PreparedField,
): TokenMatch | null {
  if (!field.tokens.length || !normalizeText(term)) {
    return null;
  }

  const direct = matchTermAgainstTokens(term, field.tokens, field.normalized);
  let best = direct;

  for (const aliasConcept of field.aliasConcepts) {
    const aliasTokens = aliasConcept.split(" ");
    const aliasMatch = matchTermAgainstTokens(
      term,
      aliasTokens,
      aliasConcept,
    );
    if (!aliasMatch) {
      continue;
    }
    const adjusted: TokenMatch = {
      score: aliasMatch.score * ALIAS_FACTOR,
      matchType: "alias",
      matchedText: aliasMatch.matchedText,
    };
    if (!best || adjusted.score > best.score) {
      best = adjusted;
    }
  }

  return best;
}

function matchUnitAgainstField(
  unit: QueryUnit,
  field: PreparedField,
): TokenMatch | null {
  const direct = matchTermAgainstField(unit.original, field);
  let best = direct;

  if (unit.alias) {
    const aliasMatch = matchTermAgainstField(unit.alias, field);
    if (aliasMatch) {
      const adjusted: TokenMatch = {
        score: aliasMatch.score * ALIAS_FACTOR,
        matchType: "alias",
        matchedText: aliasMatch.matchedText,
      };
      if (!best || adjusted.score > best.score) {
        best = adjusted;
      }
    }
  }

  return best;
}

function combineMatchTypes(types: MatchType[]): MatchType {
  return types.reduce<MatchType>((current, type) => {
    return MATCH_TYPE_ORDER[type] > MATCH_TYPE_ORDER[current]
      ? type
      : current;
  }, "exact");
}

function phraseBonusFor(queryNorm: string, fields: PreparedField[]): number {
  if (!queryNorm) {
    return 0;
  }
  let bonus = 0;
  for (const field of fields) {
    if (!field.normalized) {
      continue;
    }
    if (field.normalized === queryNorm) {
      bonus = Math.max(bonus, field.weight * 0.25);
    } else if (field.normalized.startsWith(`${queryNorm} `)) {
      bonus = Math.max(bonus, field.weight * 0.12);
    }
  }
  return bonus;
}

function buildReason(
  outcome: FieldMatchOutcome,
  queryUnits: QueryUnit[],
): string {
  const { field, match } = outcome;
  switch (field.kind) {
    case "title":
      return "Judul cocok";
    case "category":
      return `Kategori ${field.raw}`;
    case "description":
      return "Deskripsi cocok";
    case "code":
      return "Kode kelas cocok";
    case "chapter":
      return `Bab membahas ${capitalizeWords(match.matchedText)}`;
    case "material":
      return `Materi membahas ${capitalizeWords(match.matchedText)}`;
    case "tagline":
      return "Tagline paket cocok";
    case "includedCourse":
      return field.meta
        ? `Memuat kelas ${field.meta}`
        : "Kelas dalam paket cocok";
  }
  const fallbackUnit = queryUnits[0];
  return fallbackUnit ? `Kata kunci ${fallbackUnit.original}` : "Hasil terkait";
}

function evaluateCandidate(
  units: QueryUnit[],
  fields: PreparedField[],
  minimumScore: number,
): FuzzyMatchMetadata | null {
  if (units.length === 0) {
    return null;
  }

  let totalScore = 0;
  const matchTypes: MatchType[] = [];
  let leadingOutcome: FieldMatchOutcome | null = null;

  for (const unit of units) {
    let bestForUnit: FieldMatchOutcome | null = null;

    for (const field of fields) {
      if (!field.tokens.length) {
        continue;
      }
      const match = matchUnitAgainstField(unit, field);
      if (!match) {
        continue;
      }

      const weightedScore = match.score * field.weight;
      const isBetter =
        !bestForUnit ||
        weightedScore > bestForUnit.weightedScore ||
        (weightedScore === bestForUnit.weightedScore &&
          FIELD_PRIORITY[field.kind] >
            FIELD_PRIORITY[bestForUnit.field.kind]);

      if (isBetter) {
        bestForUnit = { field, match, weightedScore };
      }
    }

    if (!bestForUnit) {
      return null;
    }

    totalScore += bestForUnit.weightedScore;
    matchTypes.push(bestForUnit.match.matchType);

    if (
      !leadingOutcome ||
      bestForUnit.weightedScore > leadingOutcome.weightedScore ||
      (bestForUnit.weightedScore === leadingOutcome.weightedScore &&
        FIELD_PRIORITY[bestForUnit.field.kind] >
          FIELD_PRIORITY[leadingOutcome.field.kind])
    ) {
      leadingOutcome = bestForUnit;
    }
  }

  if (!leadingOutcome) {
    return null;
  }

  const queryNorm = units.map((unit) => unit.original).join(" ");
  totalScore += phraseBonusFor(queryNorm, fields);

  if (totalScore < minimumScore) {
    return null;
  }

  return {
    score: Math.round(totalScore * 100) / 100,
    matchType: combineMatchTypes(matchTypes),
    matchReason: buildReason(leadingOutcome, units),
  };
}

export function scoreCourse(
  query: string,
  course: SearchCourseInput,
): FuzzyMatchMetadata | null {
  const units = buildQueryUnits(query);
  if (units.length === 0) {
    return null;
  }

  const fields: PreparedField[] = [
    createField("title", course.title, COURSE_FIELD_WEIGHTS.title),
    createField("category", course.category, COURSE_FIELD_WEIGHTS.category),
    createField("code", course.code, COURSE_FIELD_WEIGHTS.code),
    createField(
      "description",
      course.description ?? "",
      COURSE_FIELD_WEIGHTS.description,
    ),
  ];

  for (const chapter of course.chapters ?? []) {
    fields.push(
      createField("chapter", chapter.title, COURSE_FIELD_WEIGHTS.chapter),
    );
    for (const material of chapter.materials ?? []) {
      fields.push(
        createField("material", material.title, COURSE_FIELD_WEIGHTS.material),
      );
    }
  }

  return evaluateCandidate(units, fields, MIN_COURSE_SCORE);
}

export function searchCourses<T extends SearchCourseInput>(
  query: string,
  courses: readonly T[],
): Array<FuzzyCourseResult<T>> {
  const results: Array<FuzzyCourseResult<T>> = [];

  for (const course of courses) {
    const metadata = scoreCourse(query, course);
    if (metadata) {
      results.push({ ...course, ...metadata });
    }
  }

  return results.sort((left, right) => right.score - left.score);
}

function getPackageCourseTitles(pkg: SearchPackageInput): string[] {
  if (pkg.courses?.length) {
    return pkg.courses.map((course) => course.title).filter(Boolean);
  }
  if (pkg.packageCourses?.length) {
    return pkg.packageCourses
      .map((entry) => entry.course?.title)
      .filter((title): title is string => Boolean(title));
  }
  return [];
}

export function scorePackage(
  query: string,
  pkg: SearchPackageInput,
): FuzzyMatchMetadata | null {
  const units = buildQueryUnits(query);
  if (units.length === 0) {
    return null;
  }

  const fields: PreparedField[] = [
    createField("title", pkg.title, PACKAGE_FIELD_WEIGHTS.title),
    createField("tagline", pkg.tagline, PACKAGE_FIELD_WEIGHTS.tagline),
    createField(
      "description",
      pkg.description ?? "",
      PACKAGE_FIELD_WEIGHTS.description,
    ),
  ];

  for (const courseTitle of getPackageCourseTitles(pkg)) {
    fields.push(
      createField(
        "includedCourse",
        courseTitle,
        PACKAGE_FIELD_WEIGHTS.includedCourse,
        courseTitle,
      ),
    );
  }

  return evaluateCandidate(units, fields, MIN_PACKAGE_SCORE);
}

export function searchPackages<T extends SearchPackageInput>(
  query: string,
  packages: readonly T[],
): Array<FuzzyPackageResult<T>> {
  const results: Array<FuzzyPackageResult<T>> = [];

  for (const pkg of packages) {
    const metadata = scorePackage(query, pkg);
    if (metadata) {
      results.push({ ...pkg, ...metadata });
    }
  }

  return results.sort((left, right) => right.score - left.score);
}

export function suggestCategories(
  query: string,
  categories: readonly string[] = FUZZY_COURSE_CATEGORIES,
): string[] {
  const units = buildQueryUnits(query);
  if (units.length === 0) {
    return [];
  }

  return categories
    .map((category) => {
      const fields = [createField("category", category, 100)];
      const metadata = evaluateCandidate(units, fields, MIN_CATEGORY_SCORE);
      return metadata ? { category, score: metadata.score } : null;
    })
    .filter((item): item is { category: string; score: number } =>
      Boolean(item),
    )
    .sort((left, right) => right.score - left.score)
    .slice(0, 3)
    .map((item) => item.category);
}

export function isFuzzyOrAliasMatch(matchType: MatchType): boolean {
  return matchType === "fuzzy" || matchType === "alias";
}
