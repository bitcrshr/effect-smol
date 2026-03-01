import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import type * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"
import * as CliError from "effect/unstable/cli/CliError"
import * as Command from "effect/unstable/cli/Command"
import * as Flag from "effect/unstable/cli/Flag"
import type { OpenAPISpec } from "effect/unstable/httpapi/OpenApi"
import * as ChildProcess from "effect/unstable/process/ChildProcess"
import * as ChildProcessSpawner from "effect/unstable/process/ChildProcessSpawner"
import * as OpenApiGenerator from "./OpenApiGenerator.ts"
import * as OpenApiPatch from "./OpenApiPatch.ts"

const spec = Flag.fileParse("spec").pipe(
  Flag.withAlias("s"),
  Flag.withDescription("The OpenAPI spec file to generate the client from")
)

const name = Flag.string("name").pipe(
  Flag.withAlias("n"),
  Flag.withDescription("The name of the generated client"),
  Flag.withDefault("Client")
)

const typeOnly = Flag.boolean("type-only").pipe(
  Flag.withAlias("t"),
  Flag.withDescription("Generate a type-only client without schemas")
)

const format = Flag.boolean("format").pipe(
  Flag.withAlias("f"),
  Flag.withDescription("Format the generated output using dprint")
)

const patch = Flag.string("patch").pipe(
  Flag.withAlias("p"),
  Flag.withDescription(
    "JSON patch to apply to OpenAPI spec before generation. " +
      "Can be a file path (.json, .yaml, .yml) or inline JSON array. " +
      "Multiple patches are applied in order."
  ),
  Flag.between(0, Infinity)
)

const root = Command.make("openapigen", { spec, typeOnly, name, patch, format }).pipe(
  Command.withHandler(Effect.fnUntraced(function*({ name, spec, typeOnly, patch, format }) {
    let patchedSpec: Schema.Json = spec as Schema.Json

    if (patch.length > 0) {
      const parsedPatches = yield* Effect.forEach(
        patch,
        (input) =>
          OpenApiPatch.parsePatchInput(input).pipe(
            Effect.map((p) => ({ source: input, patch: p })),
            Effect.mapError((error) => new CliError.UserError({ cause: error }))
          )
      )
      patchedSpec = yield* OpenApiPatch.applyPatches(parsedPatches, patchedSpec).pipe(
        Effect.mapError((error) => new CliError.UserError({ cause: error }))
      )
    }

    const generator = yield* OpenApiGenerator.OpenApiGenerator
    let source = yield* generator.generate(patchedSpec as unknown as OpenAPISpec, { name, typeOnly })

    if (format) {
      source = yield* formatWithDprint(source).pipe(
        Effect.mapError((error) => new CliError.UserError({ cause: error }))
      )
    }

    return yield* Console.log(source)
  })),
  Command.provide(({ typeOnly }) =>
    typeOnly
      ? OpenApiGenerator.layerTransformerTs
      : OpenApiGenerator.layerTransformerSchema
  )
)

const formatWithDprint = Effect.fnUntraced(function*(source: string) {
  const fs = yield* FileSystem.FileSystem
  const spawner = yield* ChildProcessSpawner.ChildProcessSpawner

  const tmpPath = `/tmp/openapigen-${Date.now()}.ts`
  yield* fs.writeFileString(tmpPath, source)

  yield* Effect.scoped(Effect.gen(function*() {
    const cmd = ChildProcess.make("pnpm", ["exec", "dprint", "--log-level", "silent", "fmt", tmpPath], {
      stdout: "pipe",
      stderr: "pipe"
    })
    const handle = yield* spawner.spawn(cmd)
    const exitCode = yield* handle.exitCode
    if (exitCode !== 0) {
      const stderr = yield* handle.stderr.pipe(
        Stream.decodeText(),
        Stream.mkString,
        Effect.orElseSucceed(() => "")
      )
      return yield* new CliError.UserError({ cause: new Error(`dprint failed (exit ${exitCode}): ${stderr}`) })
    }
  }))

  const formatted = yield* fs.readFileString(tmpPath)
  yield* fs.remove(tmpPath)
  return formatted
})

export const run: Effect.Effect<void, CliError.CliError, Command.Environment> = Command.run(root, {
  version: "0.0.0"
})
