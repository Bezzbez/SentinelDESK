import {
  ApiError,
  fileHeaders,
  type BodyInput,
  type Endpoint,
  type ParamsInput,
  type QueryInput,
  type ResponseOf,
} from '@sentineldesk/contracts';

/** Every way a call can fail, in one shape the pages can show. */
export class ApiFailure extends Error {
  constructor(
    /** 0 when no answer arrived. */
    readonly status: number,
    readonly code: string,
    message: string,
    readonly fields: Readonly<Record<string, string>> = {},
    readonly requestId?: string,
  ) {
    super(message);
    this.name = 'ApiFailure';
  }
}

const timeLimit = 20_000;
/** The API needs up to 25 seconds to make a file, and then it has to arrive. */
const fileTimeLimit = 120_000;

const unreachable = () =>
  new ApiFailure(
    0,
    'NETWORK',
    "We can't reach SentinelDesk. Check your connection, then try again.",
  );
const unexpected = (status: number) =>
  new ApiFailure(status, 'UNEXPECTED', 'Something went wrong on our side. Try again in a moment.');
const notFound = () => new ApiFailure(404, 'NOT_FOUND', "We couldn't find that.");

type Reach = (path: string, init: RequestInit) => Promise<Response>;
let reach: Reach = (path, init) => fetch(path, init);
/** The web server reaches the API in its own way: `features/shell/first-view.ts`. */
export const reachApiThrough = (way: Reach) => {
  reach = way;
};

type Part<E, K extends string, V> =
  E extends Record<K, unknown> ? Record<K, V> : Partial<Record<K, undefined>>;
type Input<E> = Part<E, 'params', ParamsInput<E>> &
  Part<E, 'body', BodyInput<E>> &
  Partial<Part<E, 'query', QueryInput<E>>>;
type Args<E> = E extends { params: unknown } | { body: unknown }
  ? [input: Input<E>]
  : E extends { query: unknown }
    ? [input?: Input<E>]
    : [];

/** Calls the API. Always throws an ApiFailure when it does not work. */
export function call<E extends Endpoint>(endpoint: E, ...args: Args<E>): Promise<ResponseOf<E>> {
  const [input = {}]: [input?: Parameters<typeof send>[1]] = args;
  return send(endpoint, input) as Promise<ResponseOf<E>>;
}

export interface Download {
  file: Blob;
  name: string;
  rows: number;
  /** There were more rows than fit in one file. */
  cut: boolean;
}

/** For endpoints that answer with a file. Fails like `call`, also when only a part arrives. */
export async function download<E extends Endpoint & { file: string }>(
  endpoint: E,
  input: Input<E>,
  /** Told how much has arrived, from 0 to 1, when the size is known. */
  onProgress?: (part: number) => void,
): Promise<Download> {
  const answer = await ask(endpoint, input, fileTimeLimit);
  const name = /filename="([\w.-]+)"/.exec(answer.headers.get('Content-Disposition') ?? '')?.[1];
  const rows = Number(answer.headers.get(fileHeaders.rows) ?? NaN);
  if (!name || !Number.isInteger(rows)) throw unexpected(answer.status);
  const file = await arrive(answer, onProgress).catch(() => {
    throw unreachable();
  });
  return { file, name, rows, cut: answer.headers.has(fileHeaders.cut) };
}

async function arrive(answer: Response, onProgress?: (part: number) => void): Promise<Blob> {
  const size = Number(answer.headers.get('Content-Length'));
  // The size of a packed file says nothing about what comes out of it.
  if (!onProgress || !answer.body || !size || answer.headers.has('Content-Encoding'))
    return answer.blob();
  let arrived = 0;
  const counted = answer.body.pipeThrough(
    new TransformStream<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>({
      transform(piece, on) {
        arrived += piece.length;
        onProgress(Math.min(1, arrived / size));
        on.enqueue(piece);
      },
    }),
  );
  return new Response(counted, { headers: answer.headers }).blob();
}

type Values = { params?: unknown; query?: unknown; body?: unknown };

async function send(endpoint: Endpoint, input: Values) {
  const answer = await ask(endpoint, input, timeLimit);
  if (!endpoint.response) return undefined;
  const result = endpoint.response.safeParse(await readJson(answer));
  if (!result.success) throw unexpected(answer.status);
  return result.data;
}

/** The answer to a request that worked, still unread. */
async function ask(endpoint: Endpoint, input: Values, limit: number) {
  const writes = endpoint.method !== 'GET';
  const url = `/api/v1${fillPath(endpoint, input.params)}${search(input.query)}`;

  let answer: Response;
  try {
    answer = await reach(url, {
      method: endpoint.method,
      headers: {
        Accept: 'application/json',
        'X-SentinelDesk': '1',
        ...(writes && { 'Content-Type': 'application/json' }),
      },
      ...(writes && { body: JSON.stringify(input.body ?? {}) }),
      cache: 'no-store',
      signal: AbortSignal.timeout(limit),
    });
  } catch {
    throw unreachable();
  }

  if (!answer.ok) throw await readFailure(answer);
  return answer;
}

/** Checked first, so that an address typed by hand can never reach a different route. */
function fillPath({ path, params }: Endpoint, values: unknown) {
  if (!params) return path;
  const checked = params.safeParse(values);
  if (!checked.success) throw notFound();
  const known = new Map(Object.entries(checked.data as Record<string, string>));
  return path.replace(/:(\w+)/g, (_match, name: string) =>
    encodeURIComponent(known.get(name) ?? ''),
  );
}

/** Values that are left out, or undefined, are not sent. */
function search(query: unknown) {
  const given = Object.entries(query ?? {}).filter(([, value]) => value !== undefined);
  return given.length ? `?${new URLSearchParams(given.map(([k, v]) => [k, String(v)]))}` : '';
}

async function readFailure(answer: Response) {
  const result = ApiError.safeParse(await readJson(answer));
  if (result.success) {
    const { code, message, fields, requestId } = result.data.error;
    return new ApiFailure(answer.status, code, message, fields, requestId);
  }
  // Not from the API: usually the proxy saying that the API is not running.
  return unexpected(answer.status);
}

const readJson = (answer: Response): Promise<unknown> => answer.json().catch(() => undefined);
