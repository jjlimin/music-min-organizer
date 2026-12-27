import { vi } from 'vitest'

// A tiny fake backend for component tests. The components call fetch through api.ts; this
// replaces fetch so each test decides what the "server" answers and can check what was sent.
// Routes are keyed by "METHOD /path" (query strings ignored), e.g. "PUT /api/admin/songs/5".
// A route is either the JSON to answer with, or a function of the request that returns the JSON,
// a Response (for errors, see apiError), or nothing for a 204 No Content.

export type FakeRequest = { method: string; path: string; query: URLSearchParams; body: unknown }
type Handler = (req: FakeRequest) => unknown
export type Routes = Record<string, Handler | object>

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

/** An error answer in FastAPI's shape, so the page shows `detail` like it would in real life. */
export const apiError = (status: number, detail: string) => json(status, { detail })

export function fakeApi(routes: Routes) {
  const calls: FakeRequest[] = []
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input), 'http://localhost')
    const method = (init.method ?? 'GET').toUpperCase()
    const body = typeof init.body === 'string' ? JSON.parse(init.body) : init.body
    const req = { method, path: url.pathname, query: url.searchParams, body }
    calls.push(req)
    const route = routes[`${method} ${url.pathname}`]
    // An unexpected request fails loudly: its message ends up on screen and in the test output.
    if (route === undefined) return apiError(404, `No fake route for ${method} ${url.pathname}`)
    const result = typeof route === 'function' ? await route(req) : route
    if (result instanceof Response) return result
    return result === undefined ? new Response(null, { status: 204 }) : json(200, result)
  }))
  return {
    calls,
    /** Requests sent to one route, e.g. `callsTo('PUT /api/admin/events/3/lineup')`. */
    callsTo: (key: string) => calls.filter((c) => `${c.method} ${c.path}` === key),
  }
}
