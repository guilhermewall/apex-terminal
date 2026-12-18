import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeEventSource } from '../../../test/fake-event-source';

/*
 * <LiveUpdates> com a conexão de verdade (`useLiveConnection`) e EventSource falso: os dois
 * indicadores da listagem (desktop e celular estão os dois no HTML) não abrem streams próprios.
 */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { LiveIndicator, LiveUpdates } from './live-updates';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.useFakeTimers();
  FakeEventSource.reset();
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () =>
    Response.json({ ok: true, streamUrl: 'http://api.test/events/stream?ticket=t' }),
  );
  vi.stubGlobal('fetch', fetchMock);
  vi.stubGlobal('EventSource', FakeEventSource);
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('LiveUpdates: uma conexão por página', () => {
  it('dois indicadores, um ticket e um EventSource; o unmount fecha o stream', async () => {
    const { unmount } = render(
      <LiveUpdates match="all">
        <LiveIndicator at="2026-12-17T17:52:00Z" />
        <LiveIndicator at="2026-12-17T17:52:00Z" compact />
      </LiveUpdates>,
    );
    await act(() => vi.advanceTimersByTimeAsync(0));
    act(() => FakeEventSource.last.emitOpen());

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(FakeEventSource.instances).toHaveLength(1);

    unmount();
    expect(FakeEventSource.openCount).toBe(0);
  });

  it('LiveIndicator sozinho não abre conexão', async () => {
    render(<LiveIndicator at="2026-12-17T17:52:00Z" />);
    await act(() => vi.advanceTimersByTimeAsync(0));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(FakeEventSource.instances).toHaveLength(0);
  });
});
