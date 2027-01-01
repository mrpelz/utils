import { z } from 'zod';
import {
  createDocument,
  ZodOpenApiObject,
  ZodOpenApiOperationObject,
  ZodOpenApiPathsObject,
  ZodOpenApiResponsesObject,
} from 'zod-openapi';

import { getPathParameters, getQueryParameters } from './parameters.js';
import { getRoutes, getTags, HttpDocumentation, Route } from './routes.js';

const JSON_TYPE = 'application/json';

type ContentLike = {
  contentType?: string | undefined;
  schema?: z.ZodType | undefined;
};

const makeContent = ({ contentType, schema }: ContentLike) =>
  contentType || schema
    ? { content: { [contentType ?? JSON_TYPE]: schema ? { schema } : {} } }
    : undefined;

const makeResponses = (responses: HttpDocumentation['responses']) =>
  Object.fromEntries(
    Object.entries(responses).map(([status, response]) => [
      status,
      {
        ...makeContent(response),
        description: response.description,
        ...(response.headers && { headers: response.headers }),
      },
    ]),
  ) as ZodOpenApiResponsesObject;

const makeOperation = (
  route: Route,
  documentation: HttpDocumentation,
): ZodOpenApiOperationObject => {
  const { body, bodyContentType, description, group, id, responses, summary } =
    documentation;

  const requestBody = makeContent({
    contentType: bodyContentType,
    schema: body,
  });

  return {
    ...(description && { description }),
    ...(id && { operationId: id }),
    parameters: [
      ...getPathParameters(route).map((parameter) => ({
        ...parameter,
        in: 'path' as const,
      })),
      ...getQueryParameters(route).map((parameter) => ({
        ...parameter,
        in: 'query' as const,
      })),
    ],
    ...(requestBody && { requestBody }),
    responses: makeResponses(responses),
    summary,
    ...(group && { tags: [group] }),
  };
};

/**
 * OpenAPI document of everything which is registered right now. WebSockets are
 * not part of OpenAPI, see `makeAsyncApi`.
 *
 * Within a handler, `request.app.router` is the router of the application.
 */
export const makeOpenApi = (
  router: object,
  info: ZodOpenApiObject['info'],
): ReturnType<typeof createDocument> => {
  const paths: ZodOpenApiPathsObject = {};

  const routes = getRoutes(router).flatMap((route) =>
    route.method === 'ws' ? [] : route,
  );

  for (const route of routes) {
    paths[route.path] = {
      ...paths[route.path],
      [route.method]: makeOperation(route, route.documentation),
    };
  }

  return createDocument({
    info,
    openapi: '3.1.1',
    paths,
    tags: getTags(routes),
  });
};
