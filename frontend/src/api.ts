export class ApiError extends Error {
  status: number
  data: unknown

  constructor(status: number, message: string, data: unknown) {
    super(message)
    this.status = status
    this.data = data
  }
}

function errorMessage(data: unknown, fallback: string): string {
  if (data && typeof data === 'object' && 'detail' in data) {
    const detail = (data as { detail: unknown }).detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail) && detail[0]?.msg) {
      const first = detail[0]
      const field = Array.isArray(first.loc) ? first.loc[first.loc.length - 1] : ''
      return field ? `${field}: ${first.msg}` : first.msg
    }
    if (detail && typeof detail === 'object' && 'message' in detail) {
      return String((detail as { message: unknown }).message)
    }
  }
  return fallback
}

type ApiInit = RequestInit & { json?: unknown }

export async function api<T>(path: string, init: ApiInit = {}): Promise<T> {
  const { json, ...rest } = init
  const headers = new Headers(rest.headers)
  let body = rest.body
  if (json !== undefined) {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(json)
  }
  let res: Response
  try {
    res = await fetch(path, { ...rest, headers, body, credentials: 'same-origin' })
  } catch {
    // fetch only throws when the server can't be reached at all (offline, server stopped).
    throw new ApiError(0, "Can't reach the server. Check the connection and try again.", null)
  }
  if (!res.ok) {
    let data: unknown = null
    try {
      data = await res.json()
    } catch {
      /* not JSON */
    }
    throw new ApiError(res.status, errorMessage(data, res.statusText || 'Request failed'), data)
  }
  if (res.status === 204) return undefined as T
  return (await res.json()) as T
}
