import { z } from 'zod';

import { Route } from './routes.js';

export type JsonSchema = Record<string, unknown>;

export type Parameter = {
  description?: string;
  name: string;
  required: boolean;
  schema: JsonSchema;
};

const WILDCARD =
  'One or several levels, separated by `/`. Do not encode the separators: `a/b` are two levels, `a%2Fb` is a single one.';

/**
 * JSON Schema of what comes in or goes out. Transformations in between have
 * none, they are allowed to be anything.
 */
export const makeJsonSchema = (
  schema: z.ZodType,
  io: 'input' | 'output',
): JsonSchema => {
  const { $schema: _, ...jsonSchema } = z.toJSONSchema(schema, {
    io,
    // understood by OpenAPI 3.1 and AsyncAPI 3 alike
    target: 'draft-7',
    unrepresentable: 'any',
  });

  return jsonSchema;
};

/** nothing is accepted, e.g. an option which is turned off by configuration */
const isNever = ({ not }: JsonSchema) =>
  typeof not === 'object' && not !== null && Object.keys(not).length === 0;

/** parameters are text, `z.stringbool()` only tells by what it accepts */
const isBoolean = (schema: z.ZodType) =>
  schema.safeParse('true').data === true &&
  schema.safeParse('false').data === false;

const makeParameter = (name: string, schema: z.ZodType): Parameter | null => {
  const jsonSchema = makeJsonSchema(schema, 'input');
  if (isNever(jsonSchema)) return null;

  const { description, ...rest } = jsonSchema;
  const { data, success } = schema.safeParse(undefined);

  return {
    ...(typeof description === 'string' && { description }),
    name,
    required: !success,
    schema: {
      ...rest,
      ...(isBoolean(schema) && { type: 'boolean' }),
      // also finds defaults which JSON Schema cannot express
      ...(data !== undefined && { default: data }),
    },
  };
};

export const getQueryParameters = ({
  documentation: { query },
}: Route): Parameter[] =>
  Object.entries(query?.shape ?? {})
    .map(([name, schema]) => makeParameter(name, schema as z.ZodType))
    .filter((parameter) => parameter !== null);

/** taken from the path itself, as it has to match in any case */
export const getPathParameters = ({
  documentation: { params },
  path,
  wildcards,
}: Route): Parameter[] =>
  Array.from(path.matchAll(/\{(?<name>\w+)\}/g)).map(({ groups }) => {
    const name = groups?.name ?? '';
    const schema = params?.shape[name] as z.ZodType | undefined;
    const isWildcard = wildcards.includes(name);

    const parameter = schema && makeParameter(name, schema);

    const descriptions = [
      parameter?.description,
      isWildcard && WILDCARD,
    ].filter(Boolean);

    return {
      ...(descriptions.length > 0 && {
        description: descriptions.join('\n\n'),
      }),
      name,
      required: true,
      // neither format can express several levels
      schema: (!isWildcard && parameter?.schema) || { type: 'string' },
    };
  });
