import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { Song } from '../types.ts'
import SongPicker from './SongPicker.tsx'

const song = (id: number, title: string, author: string | null = null): Song => ({
  id, title, author, lyrics: '', youtube_url: null, chord_file: null, usage_count: 0, created_at: '', updated_at: '',
})

const library = [song(1, 'Amazing Grace', 'John Newton'), song(2, 'Grace Alone'), song(3, 'How Great Thou Art')]

function renderPicker(props: Partial<{ songs: Song[]; loading: boolean }> = {}) {
  const onPick = vi.fn()
  render(<SongPicker songs={props.songs ?? library} loading={props.loading ?? false} onPick={onPick} />)
  return { onPick, search: screen.getByRole('combobox', { name: 'Search songs' }) }
}

const optionNames = () => screen.queryAllByRole('option').map((o) => o.textContent)

describe('SongPicker', () => {
  it('starts focused so the user can type right away', () => {
    const { search } = renderPicker()
    expect(search).toHaveFocus()
  })

  it('narrows the list as the user types (title starts first) and offers the typed title as new', async () => {
    const user = userEvent.setup()
    renderPicker()

    await user.keyboard('grace')

    expect(optionNames()).toEqual(['Grace Alone', 'Amazing Grace · John Newton', 'Add “grace” as new song'])
  })

  it('does not offer a new song when the title already exists', async () => {
    const user = userEvent.setup()
    renderPicker()

    await user.keyboard('grace alone')

    expect(optionNames()).toEqual(['Grace Alone'])
  })

  it('picks the highlighted song with the arrow keys and Enter', async () => {
    const user = userEvent.setup()
    const { onPick } = renderPicker()

    await user.keyboard('grace{ArrowDown}')
    expect(screen.getByRole('option', { name: /Amazing Grace/ })).toHaveAttribute('aria-selected', 'true')

    await user.keyboard('{Enter}')
    expect(onPick).toHaveBeenCalledWith({ kind: 'existing', song: library[0] })
  })

  it('adds a new song from a click on the last row', async () => {
    const user = userEvent.setup()
    const { onPick } = renderPicker()

    await user.keyboard('  Oceans  ')
    await user.click(screen.getByRole('option', { name: /Add “Oceans” as new song/ }))

    expect(onPick).toHaveBeenCalledWith({ kind: 'new', title: 'Oceans' })
  })

  it('waits for the library to load before offering a new song', async () => {
    const user = userEvent.setup()
    renderPicker({ songs: [], loading: true })

    await user.keyboard('Oceans')

    expect(screen.getByText('Loading songs…')).toBeInTheDocument()
    expect(screen.queryAllByRole('option')).toHaveLength(0)
  })

  it('explains what to do when the library is empty', () => {
    renderPicker({ songs: [] })
    expect(screen.getByText(/Your song library is empty/)).toBeInTheDocument()
  })
})
