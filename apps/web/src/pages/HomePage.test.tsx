import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HomePage } from './HomePage';

function renderPage() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <HomePage />
    </QueryClientProvider>,
  );
}

function mockFetch(body: unknown, status = 200) {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(
      new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      }),
    ),
  );
}

describe('HomePage', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('shows every service online when healthy', async () => {
    mockFetch({
      status: 'ok',
      service: 'api',
      checks: { database: { status: 'up' }, nlp: { status: 'up' } },
    });
    renderPage();
    expect(screen.getByRole('heading', { name: /intelligent job matching/i })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('status-nlp')).toHaveTextContent('Online'));
    expect(screen.getByTestId('status-api')).toHaveTextContent('Online');
    expect(screen.getByTestId('status-database')).toHaveTextContent('Online');
  });

  it('shows the NLP service offline when degraded', async () => {
    mockFetch(
      {
        status: 'degraded',
        service: 'api',
        checks: { database: { status: 'up' }, nlp: { status: 'down', error: 'unreachable' } },
      },
      503,
    );
    renderPage();
    expect(await screen.findByText('unreachable')).toBeInTheDocument();
    expect(screen.getByTestId('status-nlp')).toHaveTextContent('Offline');
  });
});
