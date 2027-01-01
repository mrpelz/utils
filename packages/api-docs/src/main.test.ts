/* eslint-disable @typescript-eslint/naming-convention, new-cap */
import { once } from 'node:events';
import { AddressInfo } from 'node:net';

import { describe, expect, test } from '@jest/globals';
import express from 'express';
import { Router, WebSocketExpress } from 'websocket-express';
import { z } from 'zod';

import {
  describeRoute,
  findProblems,
  getRoutes,
  makeAsyncApi,
  makeOpenApi,
} from './main.js';

const INFO = { title: 'test', version: '1.2.3' };
const PATH = '/{*path}';

const handler = () => undefined;

const Topic = z.object({ id: z.uuid() }).meta({ id: 'Topic' });
const Path = z.object({
  path: z
    .array(z.string())
    .default([])
    .meta({ description: 'path of a topic' }),
});

/** two levels of routers, just like an application would have */
const setup = (isAllowed = true) => {
  const { router: app } = express();
  const v1 = new Router({ mergeParams: true });
  const info = new Router({ mergeParams: true });

  info.get(PATH, handler);
  describeRoute(info, 'get', PATH, {
    group: 'topics',
    id: 'getInformation',
    params: Path,
    responses: {
      200: { description: 'topic', schema: Topic },
      404: { description: 'no topic' },
    },
    summary: 'information',
  });

  v1.use('/info', info);

  v1.get(PATH, handler);
  describeRoute(v1, 'get', PATH, {
    group: 'payloads',
    id: 'getPayload',
    params: Path,
    query: z.object({
      limit: z.coerce.number().int().min(1).optional(),
      type: z.enum(['all', 'future']).default('all'),
      wait: isAllowed
        ? z.stringbool().default(false).meta({ description: 'wait for it' })
        : z.never('not allowed').optional(),
    }),
    responses: { 200: { contentType: '*/*', description: 'payload' } },
    summary: 'read',
  });

  v1.post(PATH, handler);
  describeRoute(v1, 'post', PATH, {
    body: z.string().transform((text): unknown => JSON.parse(text)),
    bodyContentType: 'text/plain',
    group: 'topics',
    id: 'createTopic',
    params: Path,
    responses: {
      201: {
        description: 'topic',
        headers: z.object({ 'x-id': z.uuid() }),
        schema: Topic,
      },
    },
    summary: 'create',
  });

  v1.put(PATH, handler);
  describeRoute(v1, 'put', PATH, {
    bodyContentType: '*/*',
    params: Path,
    responses: { 204: { description: 'done' } },
    summary: 'replace',
  });

  v1.ws(PATH, handler);
  describeRoute(v1, 'ws', PATH, {
    description: 'Both directions.',
    params: Path,
    query: z.object({
      echo: z.stringbool().default(false).meta({ description: 'a | b' }),
      mode: z.enum(['emit', 'ingest']),
    }),
    receives: { value: { description: 'new value', schema: z.unknown() } },
    sends: {
      payload: { contentType: '*/*', description: 'payload' },
      update: {
        description: 'update',
        schema: z.tuple([z.string(), z.number()]),
      },
    },
    summary: 'subscribe',
  });

  app.use('/v1', v1);

  app.get('/health', handler);
  describeRoute(app, 'get', '/health', {
    responses: { 200: { contentType: 'text/plain', description: 'ok' } },
    summary: 'health',
  });

  return { app, v1 };
};

describe('getRoutes', () => {
  test('follows mounted routers', () => {
    const { app } = setup();

    expect(
      getRoutes(app).map(({ method, path }) => `${method} ${path}`),
    ).toEqual([
      'get /v1/info/{path}',
      'get /v1/{path}',
      'post /v1/{path}',
      'put /v1/{path}',
      'ws /v1/{path}',
      'get /health',
    ]);
  });

  test('has a route once, even if it is registered repeatedly', () => {
    const { router } = express();

    // HEAD is part of GET, and `all` is the same as a WebSocket
    router.head('/a', handler);
    router.get('/a', handler);
    router.all('/a', handler);
    router.all('/a', handler);
    describeRoute(router, 'head', '/a', {
      id: 'a',
      responses: {},
      summary: 'a',
    });
    describeRoute(router, 'get', '/a', {
      id: 'b',
      responses: {},
      summary: 'b',
    });
    describeRoute(router, 'ws', '/a', { id: 'c', summary: 'c' });

    expect(getRoutes(router).map(({ method }) => method)).toEqual([
      'head',
      'get',
      'ws',
    ]);
    expect(findProblems(router)).toEqual([]);
  });

  test('understands mounting without a path', () => {
    const { router: app } = express();
    const responses = {};

    const unmounted = express.Router();
    unmounted.get('/', handler).get('/a', handler);
    describeRoute(unmounted, 'get', '/', { responses, summary: '/' });
    describeRoute(unmounted, 'get', '/a', { responses, summary: '/a' });
    app.use(unmounted);

    const mounted = express.Router();
    mounted.get('/', handler);
    describeRoute(mounted, 'get', '/', { responses, summary: '/b' });
    app.use('/b', mounted);

    const routes = getRoutes(app);
    expect(routes).toHaveLength(3);
    for (const { documentation, path } of routes) {
      expect(path).toBe(documentation.summary);
    }
  });

  test('works with the application a request is handled by', async () => {
    const app = new WebSocketExpress();
    const router = new Router();

    router.get('/openapi.json', ({ app: { router: root } }, response) => {
      response.json(makeOpenApi(root, INFO));
    });
    describeRoute(router, 'get', '/openapi.json', {
      responses: { 200: { description: 'this document' } },
      summary: 'OpenAPI',
    });
    app.use('/docs', router);

    const server = app.createServer().listen(0);
    await once(server, 'listening');
    const { port } = server.address() as AddressInfo;

    const response = await fetch(`http://localhost:${port}/docs/openapi.json`);
    server.close();

    expect(await response.json()).toHaveProperty([
      'paths',
      '/docs/openapi.json',
      'get',
    ]);
  });

  test('tells if router is too old', () => {
    expect(() => getRoutes({})).toThrow('2.3.0');
  });
});

describe('findProblems', () => {
  test('is empty if everything is described', () => {
    expect(findProblems(setup().app)).toEqual([]);
  });

  test('finds routes which are not described', () => {
    const { app, v1 } = setup();
    v1.delete(PATH, handler);
    app.get(/^\/a/, handler);

    expect(findProblems(app)).toEqual([
      'DELETE /v1/{*path}: not described',
      '/^\\/a/: regular expressions are not supported',
    ]);
  });

  test('finds descriptions without a route', () => {
    const { app, v1 } = setup();
    describeRoute(v1, 'patch', PATH, { responses: {}, summary: 'change' });

    expect(findProblems(app)).toEqual([
      'PATCH /v1/{*path}: described, but not registered',
    ]);
  });

  test('finds IDs which are not unique', () => {
    const { router } = express();

    for (const path of ['/a', '/b', '/c']) {
      router.get(path, handler);
      describeRoute(router, 'get', path, {
        id: path === '/c' ? 'c' : 'a',
        responses: {},
        summary: path,
      });
    }

    expect(findProblems(router)).toEqual(['a: used as ID by several routes']);
  });

  test('accepts what is left out on purpose', () => {
    const { app } = setup();
    app.get('/favicon.ico', handler);
    describeRoute(app, 'get', '/favicon.ico', null);

    // for all methods without an own handler
    app.all('/health', handler);

    expect(findProblems(app)).toEqual([]);
    expect(makeOpenApi(app, INFO).paths).not.toHaveProperty(['/favicon.ico']);
  });
});

const getOperation = (isAllowed?: boolean) =>
  makeOpenApi(setup(isAllowed).app, INFO).paths?.['/v1/{path}'];

describe('makeOpenApi', () => {
  test('has the given information', () => {
    expect(makeOpenApi(setup().app, INFO)).toMatchObject({
      info: INFO,
      openapi: '3.1.1',
    });
  });

  test('describes parameters the way they are sent', () => {
    expect(getOperation()?.get?.parameters).toEqual([
      {
        description: expect.stringMatching(
          /^path of a topic\n\nOne or several/,
        ),
        in: 'path',
        name: 'path',
        required: true,
        schema: { type: 'string' },
      },
      {
        in: 'query',
        name: 'limit',
        required: false,
        schema: expect.objectContaining({ minimum: 1, type: 'integer' }),
      },
      {
        in: 'query',
        name: 'type',
        required: false,
        schema: { default: 'all', enum: ['all', 'future'], type: 'string' },
      },
      {
        description: 'wait for it',
        in: 'query',
        name: 'wait',
        required: false,
        schema: { default: false, type: 'boolean' },
      },
    ]);
  });

  test('leaves out parameters which are not allowed', () => {
    expect(
      getOperation(false)?.get?.parameters?.map((parameter) =>
        'name' in parameter ? parameter.name : null,
      ),
    ).toEqual(['path', 'limit', 'type']);
  });

  test('describes bodies and answers', () => {
    const { get, post, put } = getOperation() ?? {};

    expect(get?.responses).toEqual({
      200: { content: { '*/*': {} }, description: 'payload' },
    });
    expect(post?.requestBody).toEqual({
      content: { 'text/plain': { schema: { type: 'string' } } },
    });
    expect(post?.responses).toMatchObject({
      201: { headers: { 'x-id': { schema: { format: 'uuid' } } } },
    });
    expect(put).toMatchObject({
      requestBody: { content: { '*/*': {} } },
      responses: { 204: { description: 'done' } },
    });
  });

  test('has groups in the order of registration, and IDs', () => {
    const { paths, tags } = makeOpenApi(setup().app, INFO);

    expect(tags).toEqual([{ name: 'topics' }, { name: 'payloads' }]);
    expect(paths?.['/v1/{path}']?.post).toMatchObject({
      operationId: 'createTopic',
      tags: ['topics'],
    });

    // both are optional
    expect(paths?.['/health']?.get).not.toHaveProperty('operationId');
    expect(paths?.['/health']?.get).not.toHaveProperty('tags');
  });

  test('shares schemas with an id', () => {
    const { components, paths } = makeOpenApi(setup().app, INFO);
    const content = {
      'application/json': { schema: { $ref: '#/components/schemas/Topic' } },
    };

    expect(Object.keys(components?.schemas ?? {})).toEqual(['Topic']);
    expect(paths?.['/v1/info/{path}']?.get?.responses).toEqual({
      200: { content, description: 'topic' },
      404: { description: 'no topic' },
    });
  });
});

describe('makeAsyncApi', () => {
  const { channels, info, operations } = makeAsyncApi(setup().app, INFO);
  const { v1_path: channel } = channels;

  test('only has WebSockets', () => {
    expect(info).toEqual(INFO);
    expect(Object.keys(channels)).toEqual(['v1_path']);
    expect(channel).toMatchObject({
      address: '/v1/{path}',
      parameters: { path: { description: expect.any(String) } },
      title: 'subscribe',
    });
  });

  test('has the query as binding', () => {
    expect(channel?.bindings.ws).toEqual({
      bindingVersion: '0.1.0',
      method: 'GET',
      query: {
        properties: {
          echo: { default: false, description: 'a | b', type: 'boolean' },
          mode: { enum: ['emit', 'ingest'], type: 'string' },
        },
        required: ['mode'],
        type: 'object',
      },
    });
  });

  test('has the query as table', () => {
    expect(channel?.description?.split('\n')).toEqual([
      'Both directions.',
      '',
      '| Query parameter | Values | Default | Description |',
      '| --- | --- | --- | --- |',
      '| `echo` | boolean | `false` | a \\| b |',
      '| `mode` | `emit`, `ingest` |  |  |',
    ]);
  });

  test('has messages for both directions', () => {
    expect(channel?.messages).toMatchObject({
      payload: { contentType: '*/*', description: 'payload' },
      update: { contentType: 'application/json', payload: { type: 'array' } },
      value: { contentType: 'application/json', payload: {} },
    });
    expect(operations).toEqual({
      v1_path_receive: {
        action: 'receive',
        channel: { $ref: '#/channels/v1_path' },
        messages: [{ $ref: '#/channels/v1_path/messages/value' }],
        title: 'messages the application receives',
      },
      v1_path_send: {
        action: 'send',
        channel: { $ref: '#/channels/v1_path' },
        messages: [
          { $ref: '#/channels/v1_path/messages/payload' },
          { $ref: '#/channels/v1_path/messages/update' },
        ],
        title: 'messages the application sends',
      },
    });
  });

  test('has groups and IDs', () => {
    const { router } = express();
    describeRoute(router, 'ws', '/a', {
      group: 'payloads',
      id: 'stream',
      sends: { payload: { description: 'payload' } },
      summary: 'a',
    });
    router.all('/a', handler);

    const document = makeAsyncApi(router, INFO);
    expect(document.channels).toMatchObject({
      stream: { address: '/a', tags: [{ name: 'payloads' }] },
    });
    expect(Object.keys(document.operations)).toEqual(['stream_send']);
  });
});
