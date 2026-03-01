import type * as Types from "effect/Types"
import type { OpenAPISpecMethodName } from "effect/unstable/httpapi/OpenApi"

export interface ParsedOperation {
  readonly id: string
  readonly method: OpenAPISpecMethodName
  readonly description: string | undefined
  readonly queryParams?: string
  readonly queryParamsOptional: boolean
  readonly headersSchema?: string
  readonly headersSchemaOptional: boolean
  readonly urlParams: ReadonlyArray<string>
  readonly headers: ReadonlyArray<string>
  readonly cookies: ReadonlyArray<string>
  readonly payload?: string
  readonly payloadFormData: boolean
  readonly pathIds: ReadonlyArray<string>
  readonly pathTemplate: string
  readonly successSchemas: ReadonlyMap<string, string>
  readonly errorSchemas: ReadonlyMap<string, string>
  readonly voidSchemas: ReadonlySet<string>
  // SSE streaming response schema (text/event-stream)
  readonly sseSchema?: string
  // Binary stream response (application/octet-stream)
  readonly binaryResponse: boolean
}

export const hasRequiredOptions = (op: ParsedOperation): boolean =>
  (!!op.queryParams && !op.queryParamsOptional) ||
  (!!op.headersSchema && !op.headersSchemaOptional) ||
  !!op.payload

export const makeDeepMutable = (options: {
  readonly id: string
  readonly method: OpenAPISpecMethodName
  readonly pathIds: Array<string>
  readonly pathTemplate: string
  readonly description: string | undefined
}): Types.DeepMutable<ParsedOperation> => ({
  ...options,
  urlParams: [],
  headers: [],
  cookies: [],
  payloadFormData: false,
  successSchemas: new Map(),
  errorSchemas: new Map(),
  voidSchemas: new Set(),
  queryParamsOptional: true,
  headersSchemaOptional: true,
  binaryResponse: false
})
