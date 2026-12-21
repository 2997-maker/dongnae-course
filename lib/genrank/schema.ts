import 'server-only';
import type { Region } from '@/lib/types';
import { GenrankError } from './client';

// The proxy preserves upstream fields while the parsers check the fields consumers depend on.
type Meta = { measured_at?: string | null; generated_at?: string | null; week_start?: string | null; updated_at?: string | null };
export type GenrankRegionsResponse = { meta: Meta; regions: Region[] };
export type GenrankModel = { model_id: string; name: string; provider: string; weight: number };
export type GenrankModelsResponse = { meta: Meta; models: GenrankModel[]; retired: unknown[] };
export type GenrankEntity = { id: string; slug: string; name: string };
export type GenrankMention = GenrankEntity & { rank: number | null; role: string };
export type GenrankCitation = { url: string; domain: string; title: string | null; type: string | null };
export type GenrankResponse = {
  model_id: string; response_text: string | null; entities: GenrankMention[]; citations: GenrankCitation[];
  measured_at: string | null; week_start: string; status: string;
};
export type GenrankCell = {
  entity_id: string; model_id: string; trials: number; mentions: number; mean_rank: number | null;
  cited: number | boolean | null;
};
export type GenrankQuestionResult = {
  meta: Meta;
  question: { id: string; slug: string; text: string; status: string; region_id: string; categories: unknown[] };
  week_start: string; methodology_version: string | number; models: GenrankModel[]; responses: GenrankResponse[];
  cells_4w: { from_week: string; to_week: string; cells: GenrankCell[] } | null;
  entities: GenrankEntity[];
};
export type GenrankRun = {
  id: string; week_start: string; scope: string; status: string; questions_total: number;
  questions_completed: number; started_at: string | null; completed_at: string | null; routes: unknown;
};
export type GenrankRunsResponse = { meta: Meta; runs: GenrankRun[] };

type RecordValue = Record<string, unknown>;
const object = (v: unknown): v is RecordValue => !!v && typeof v === 'object' && !Array.isArray(v);
const text = (v: unknown): v is string => typeof v === 'string';
const numeric = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const count = (v: unknown) => numeric(v) && Number.isSafeInteger(v) && v >= 0;
const nullableText = (v: unknown) => v === null || text(v);
const nullableNumber = (v: unknown) => v === null || numeric(v);
const strings = (o: RecordValue, ...keys: string[]) => keys.every((key) => text(o[key]));
const list = (v: unknown, guard: (entry: unknown) => boolean) => Array.isArray(v) && v.every(guard);
const meta = (v: unknown) => object(v) &&
  ['measured_at', 'generated_at', 'week_start', 'updated_at'].every((key) => !(key in v) || nullableText(v[key]));
const envelope = (v: unknown): v is RecordValue => object(v) && meta(v.meta);
const entity = (v: unknown): v is RecordValue => object(v) && strings(v, 'id', 'slug', 'name');
const model = (v: unknown) => object(v) && strings(v, 'model_id', 'name', 'provider') && numeric(v.weight);
const leaf = (v: unknown) => object(v) && text(v.key) && typeof v.published === 'boolean' && count(v.weeks_measured);
const region = (v: unknown) => object(v) && strings(v, 'id', 'slug', 'level', 'name_ko') &&
  nullableText(v.parent_id) && nullableText(v.name_en) && list(v.aliases, text) && list(v.leaves, leaf);
const mention = (v: unknown) => entity(v) && nullableNumber(v.rank) && text(v.role);
const citation = (v: unknown) => object(v) && strings(v, 'url', 'domain') && nullableText(v.title) && nullableText(v.type);
const response = (v: unknown) => object(v) && strings(v, 'model_id', 'week_start', 'status') &&
  nullableText(v.response_text) && nullableText(v.measured_at) && list(v.entities, mention) && list(v.citations, citation);
const cell = (v: unknown) => object(v) && strings(v, 'entity_id', 'model_id') &&
  count(v.trials) && count(v.mentions) && nullableNumber(v.mean_rank) && (v.cited === null || count(v.cited) || typeof v.cited === 'boolean');
const weeks = (v: unknown) => v === null || (object(v) && strings(v, 'from_week', 'to_week') && list(v.cells, cell));
const run = (v: unknown) => object(v) && strings(v, 'id', 'week_start', 'scope', 'status') &&
  count(v.questions_total) && count(v.questions_completed) && nullableText(v.started_at) && nullableText(v.completed_at) && 'routes' in v;

function checked<T>(value: unknown, valid: boolean): T {
  if (!valid) throw new GenrankError('BAD_RESPONSE');
  return value as T;
}

export function parseRegionsResponse(value: unknown): GenrankRegionsResponse {
  return checked(value, envelope(value) && list(value.regions, region));
}

export function parseModelsResponse(value: unknown): GenrankModelsResponse {
  return checked(value, envelope(value) && list(value.models, model) && Array.isArray(value.retired));
}

export function parseQuestionResult(value: unknown): GenrankQuestionResult {
  return checked(value, envelope(value) && object(value.question) &&
    strings(value.question, 'id', 'slug', 'text', 'status', 'region_id') && Array.isArray(value.question.categories) &&
    text(value.week_start) && (text(value.methodology_version) || numeric(value.methodology_version)) && list(value.models, model) && list(value.responses, response) &&
    weeks(value.cells_4w) && list(value.entities, entity));
}

export function parseRunsResponse(value: unknown): GenrankRunsResponse {
  return checked(value, envelope(value) && list(value.runs, run));
}
