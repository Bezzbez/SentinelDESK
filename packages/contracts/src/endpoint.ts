import type { z } from 'zod';

export type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export interface Endpoint {
  method: Method;
  /** Express-style path under /api/v1, such as /orgs/:org/members/:id */
  path: string;
  params?: z.ZodType;
  query?: z.ZodType;
  body?: z.ZodType;
  /** Leave out when the answer is 204 with no body. */
  response?: z.ZodType;
  /** The answer is a file of this kind. Always a POST, because an export can be recorded. */
  file?: 'csv';
  /** Asked for by a timer, not by a person. Never counts as using the session. */
  background?: true;
}

export const endpoint = <const E extends Endpoint>(e: E): E => e;

type In<S> = S extends z.ZodType ? z.input<S> : undefined;
type Out<S> = S extends z.ZodType ? z.output<S> : undefined;
type Get<E, K extends string> = K extends keyof E ? E[K] : undefined;

/** Parsed values the API works with. */
export type ParamsOf<E> = Out<Get<E, 'params'>>;
export type QueryOf<E> = Out<Get<E, 'query'>>;
export type BodyOf<E> = Out<Get<E, 'body'>>;
/** What a caller sends. */
export type BodyInput<E> = In<Get<E, 'body'>>;
export type QueryInput<E> = In<Get<E, 'query'>>;
export type ParamsInput<E> = In<Get<E, 'params'>>;
export type ResponseOf<E> = Out<Get<E, 'response'>>;
