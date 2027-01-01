import {
  getPathParameters,
  getQueryParameters,
  JsonSchema,
  makeJsonSchema,
  Parameter,
} from './parameters.js';
import { Content, getRoutes, Route } from './routes.js';

type Reference = { $ref: string };

type Message = {
  contentType?: string;
  description: string;
  name: string;
  payload?: JsonSchema;
};

type Channel = {
  address: string;
  bindings: {
    ws: { bindingVersion: '0.1.0'; method: 'GET'; query?: JsonSchema };
  };
  description?: string;
  messages: Record<string, Message>;
  parameters: Record<string, { description?: string }>;
  tags?: { name: string }[];
  title: string;
};

type Operation = {
  action: 'receive' | 'send';
  channel: Reference;
  messages: Reference[];
  title: string;
};

export type AsyncApi = {
  asyncapi: '3.0.0';
  channels: Record<string, Channel>;
  info: { description?: string; title: string; version: string };
  operations: Record<string, Operation>;
};

const makeMessages = (
  contents: Record<string, Content> = {},
  io: 'input' | 'output',
): Record<string, Message> =>
  Object.fromEntries(
    Object.entries(contents).map(([name, content]) => {
      const { description, schema } = content;
      const contentType = content.contentType ?? (schema && 'application/json');

      return [
        name,
        {
          ...(contentType && { contentType }),
          description,
          name,
          ...(schema && { payload: makeJsonSchema(schema, io) }),
        },
      ];
    }),
  );

const makeCell = (value: unknown) =>
  String(value ?? '')
    .replaceAll('|', String.raw`\|`)
    .replaceAll(/\s*\n\s*/g, ' ');

const getValues = ({ const: value, enum: values, type }: JsonSchema) => {
  const allowed = Array.isArray(values) ? values : [value];

  return value === undefined && !values
    ? type
    : allowed.map((item) => `\`${item}\``).join(', ');
};

/** Redoc shows the query of a WebSocket as JSON only, this is readable */
const makeTable = (parameters: Parameter[]) =>
  [
    '| Query parameter | Values | Default | Description |',
    '| --- | --- | --- | --- |',
    ...parameters.map(({ description, name, schema }) => {
      const defaultValue =
        schema.default === undefined ? '' : `\`${schema.default}\``;

      return `| \`${name}\` | ${[getValues(schema), defaultValue, description]
        .map((value) => makeCell(value))
        .join(' | ')} |`;
    }),
  ].join('\n');

const makeQuery = (parameters: Parameter[]): JsonSchema => ({
  properties: Object.fromEntries(
    parameters.map(({ description, name, schema }) => [
      name,
      { ...(description && { description }), ...schema },
    ]),
  ),
  required: parameters
    .filter(({ required }) => required)
    .map(({ name }) => name),
  type: 'object',
});

const makeChannel = (route: Route & { method: 'ws' }): Channel => {
  const {
    documentation: { description, group, receives, sends, summary },
    path,
  } = route;

  const query = getQueryParameters(route);
  const hasQuery = query.length > 0;

  const descriptions = [description, hasQuery && makeTable(query)].filter(
    Boolean,
  );

  return {
    address: path,
    bindings: {
      ws: {
        bindingVersion: '0.1.0',
        method: 'GET',
        ...(hasQuery && { query: makeQuery(query) }),
      },
    },
    ...(descriptions.length > 0 && { description: descriptions.join('\n\n') }),
    messages: {
      ...makeMessages(receives, 'input'),
      ...makeMessages(sends, 'output'),
    },
    parameters: Object.fromEntries(
      getPathParameters(route).map(({ description: text, name }) => [
        name,
        { ...(text && { description: text }) },
      ]),
    ),
    ...(group && { tags: [{ name: group }] }),
    title: summary,
  };
};

/**
 * AsyncAPI document of all WebSockets which are registered right now, see
 * `makeOpenApi` for everything else.
 */
export const makeAsyncApi = (
  router: object,
  info: AsyncApi['info'],
): AsyncApi => {
  const channels: AsyncApi['channels'] = {};
  const operations: AsyncApi['operations'] = {};

  for (const route of getRoutes(router)) {
    if (route.method !== 'ws') continue;

    const {
      // e.g. `v1_path`
      id = route.path.match(/\w+/g)?.join('_') ?? 'root',
      receives,
      sends,
    } = route.documentation;

    channels[id] = makeChannel(route);

    for (const [action, messages] of [
      ['receive', receives],
      ['send', sends],
    ] as const) {
      if (!messages) continue;

      operations[`${id}_${action}`] = {
        action,
        channel: { $ref: `#/channels/${id}` },
        messages: Object.keys(messages).map((name) => ({
          $ref: `#/channels/${id}/messages/${name}`,
        })),
        title: `messages the application ${action}s`,
      };
    }
  }

  return { asyncapi: '3.0.0', channels, info, operations };
};
