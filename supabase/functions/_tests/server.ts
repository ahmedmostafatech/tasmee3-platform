// Test adapter for the pinned Deno HTTP module; production keeps its own runtime.
export function serve(handler: (request: Request) => Promise<Response>) {
  Deno.serve(handler);
}
