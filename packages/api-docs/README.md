# @mrpelz/api-docs

OpenAPI and AsyncAPI documents of a running Express application, made from its routes and the Zod schemas its requests are validated with.

OpenAPI does not know WebSockets, so there are two documents:

* `makeOpenApi`: everything which is registered by `get`, `post` etc.
* `makeAsyncApi`: everything which is registered by `ws` of [websocket-express](https://github.com/davidje13/websocket-express)

Needs version 2.3.0 or later of `router`, which is what Express uses internally.

## Usage

Describe a route next to where it is registered, using the same object for validation:

```ts
const documentation = {
  group: 'values',
  id: 'getValue',
  query: z.object({
    wait: z.stringbool().default(false).meta({ description: 'wait for it' }),
  }),
  responses: {
    200: { description: 'current value', schema: Value },
    404: { description: 'not found', schema: ErrorBody },
  },
  summary: 'get a value',
};

router.get('/values/:id', validate(documentation), handler);
describeRoute(router, 'get', '/values/:id', documentation);
```

Within a handler, `request.app.router` is the router of the whole application:

```ts
router.get('/openapi.json', ({ app }, response) => {
  response.json(makeOpenApi(app.router, { title: 'example', version }));
});
```

What is registered decides about what ends up in the documents, a description alone does not. Parameters which accept nothing (`z.never()`) are left out, so options which are turned off by configuration do not show up.

## Test

`findProblems` finds routes without a description, descriptions without a route and IDs which are not unique:

```ts
expect(findProblems(app.router)).toEqual([]);
```

Use `describeRoute(router, method, path, null)` to leave out a route on purpose.

## Good to know

* `description` and the descriptions of schemas (`.meta({ description })`) can contain Markdown, `summary` is used as a title
* `group` and `id` are optional: groups structure the listing (`tags`), an ID (`operationId`, or the name of the channel) is used in links and by generated clients
* responses can have `headers` (a `z.object`) and a `contentType` other than JSON; with a `contentType` alone, the content is described as opaque
* schemas with an ID (`.meta({ id })`) are shared within the OpenAPI document; do not use them in messages of WebSockets
* parameters which span several levels (`/{*path}`) can be expressed by neither of the formats; they are described as text, with a note not to encode `/`
