import { z } from 'zod';

/** what a client gets as an answer, or what is sent over a WebSocket */
export type Content = {
  /** `application/json` if there is a schema */
  contentType?: string;
  /** Markdown */
  description: string;
  schema?: z.ZodType;
};

export type Response = Content & { headers?: z.ZodObject };

type BaseDocumentation = {
  /** Markdown */
  description?: string;
  params?: z.ZodObject;
  query?: z.ZodObject;
  /** used as title, so this is plain text */
  summary: string;
};

export type HttpDocumentation = BaseDocumentation & {
  /** as sent by the client, i.e. before it is transformed by the schema */
  body?: z.ZodType;
  /** `application/json` by default, can be used without `body` */
  bodyContentType?: string;
  /** by status code */
  responses: Record<number, Response>;
};

export type WebSocketDocumentation = BaseDocumentation & {
  /** messages from client to application, by their name */
  receives?: Record<string, Content>;
  /** messages from application to client, by their name */
  sends?: Record<string, Content>;
};

export type Method =
  'delete' | 'get' | 'head' | 'options' | 'patch' | 'post' | 'put';

type Documentation =
  | { documentation: HttpDocumentation; method: Method }
  | { documentation: WebSocketDocumentation; method: 'ws' };

/** `null`: left out on purpose */
type Entry = Documentation | null;

/**
 * What is used of a router of Express. The types of Express do not have it yet,
 * so routers are just an `object` for those who call this package.
 */
type Listable = {
  /** since version 2.3.0 of `router` */
  listRoutes?: () => {
    methods?: string[] | undefined;
    path: RegExp | string;
    router?: object | undefined;
  }[];
};

export type Route = Documentation & {
  /** the way OpenAPI and AsyncAPI write it, e.g. `/v1/{path}` */
  path: string;
  /** names of parameters which span several levels of the path */
  wildcards: string[];
};

const PARAMETER = /\{?(?<type>[*:])(?<name>\w+)\}?/g;

const entries = new WeakMap<object, Map<string, Entry>>();

const getKey = (method: string, path: string) => `${method} ${path}`;

/** `/` stands for the router itself, also if it is mounted without a path */
const join = (prefix: string, path: string) =>
  path === '/' ? prefix : `${prefix}${path}`;

/**
 * Describes a route, next to where it is registered.
 *
 * Use the same schemas to validate requests: this is what makes sure the
 * documentation is right. `null` leaves a route out on purpose.
 */
export function describeRoute(
  router: object,
  method: 'ws',
  path: string,
  documentation: WebSocketDocumentation | null,
): void;
export function describeRoute(
  router: object,
  method: Method,
  path: string,
  documentation: HttpDocumentation | null,
): void;
export function describeRoute(
  router: object,
  method: Method | 'ws',
  path: string,
  documentation: HttpDocumentation | WebSocketDocumentation | null,
): void {
  const routerEntries = entries.get(router) ?? new Map<string, Entry>();
  entries.set(router, routerEntries);

  routerEntries.set(
    getKey(method, path),
    documentation && ({ documentation, method } as Documentation),
  );
}

const makeRoute = (documentation: Documentation, path: string): Route => ({
  ...documentation,
  path: path.replaceAll(PARAMETER, '{$<name>}') || '/',
  wildcards: Array.from(path.matchAll(PARAMETER))
    .filter(({ groups }) => groups?.type === '*')
    .map(({ groups }) => groups?.name ?? ''),
});

type Result = { problems: string[]; routes: Route[] };

/** goes through everything which is registered, and compares it */
const readRoutes = (router: object, prefix = ''): Result => {
  const router_ = router as Listable;
  if (!router_.listRoutes) {
    throw new Error('needs "router" in version 2.3.0 or later');
  }

  const result: Result = { problems: [], routes: [] };

  const routerEntries = entries.get(router);
  const unused = new Set(routerEntries?.keys());

  const readMethod = (method: string, path: string, isImplied: boolean) => {
    // WebSockets are registered for all methods, just like a handler which
    // refuses the ones without an own handler
    const isAll = method === '*';
    const key = getKey(isAll ? 'ws' : method.toLowerCase(), path);
    unused.delete(key);

    const entry = routerEntries?.get(key);
    if (entry) {
      result.routes.push(makeRoute(entry, join(prefix, path)));
    } else if (entry === undefined && !isAll && !isImplied) {
      result.problems.push(
        `${method} ${join(prefix, path) || '/'}: not described`,
      );
    }
  };

  for (const { methods, path, router: child } of router_.listRoutes()) {
    if (typeof path !== 'string') {
      result.problems.push(
        `${prefix}${path}: regular expressions are not supported`,
      );
    } else if (child) {
      const { problems, routes } = readRoutes(child, join(prefix, path));
      result.problems.push(...problems);
      result.routes.push(...routes);
    } else {
      for (const method of methods ?? []) {
        // Express adds HEAD to GET
        const isImplied =
          method === 'HEAD' && Boolean(methods?.includes('GET'));
        readMethod(method, path, isImplied);
      }
    }
  }

  for (const key of unused) {
    const [method = '', path = ''] = key.split(' ');
    result.problems.push(
      `${method.toUpperCase()} ${join(prefix, path) || '/'}: described, but not registered`,
    );
  }

  return result;
};

/** everything which is registered and described, mounted routers included */
export const getRoutes = (router: object): Route[] => readRoutes(router).routes;

/**
 * Routes without a description and descriptions without a route, one line each.
 * Meant for a test which expects this to be empty.
 */
export const findProblems = (router: object): string[] =>
  readRoutes(router).problems;
