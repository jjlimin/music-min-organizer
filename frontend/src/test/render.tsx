import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'

/** Prints the router's current address, so a test can check where the page navigated to. */
// Fast refresh (what this rule protects) only matters for app code in the dev server, not tests.
// oxlint-disable-next-line react/only-export-components
function CurrentLocation() {
  const { pathname, search } = useLocation()
  return <output aria-label="Current location">{pathname + search}</output>
}

/**
 * Renders `<Route>` elements the way main.tsx does (React Query + router), but in memory,
 * opened at `url`. Use it for layouts with nested routes; most tests use renderWithProviders.
 */
export function renderRoutes(routes: ReactNode, url = '/') {
  // No retries: a failing request should show its error at once instead of retrying.
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const result = render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          {routes}
          <Route path="*" element={null} />
        </Routes>
        <CurrentLocation />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return { ...result, queryClient }
}

/**
 * Renders one component mounted on the path pattern `route` (e.g. "/admin/songs/:id"),
 * opened at `url` (e.g. "/admin/songs/5").
 */
export function renderWithProviders(
  element: ReactNode,
  { route = '/', url = '/' }: { route?: string; url?: string } = {},
) {
  return renderRoutes(<Route path={route} element={element} />, url)
}
