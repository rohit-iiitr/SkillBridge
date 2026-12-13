import { screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { json, mockApi, renderApp } from '../test/utils';

const noSession = () => json({ error: { message: 'No active session' } }, 401);

describe('HomePage', () => {
  it('shows every service online when healthy', async () => {
    mockApi({
      'POST /api/v1/auth/refresh': noSession,
      'GET /api/v1/health': () =>
        json({
          status: 'ok',
          service: 'api',
          checks: { database: { status: 'up' }, nlp: { status: 'up' } },
        }),
    });
    renderApp('/');
    expect(screen.getByRole('heading', { name: /intelligent job matching/i })).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('status-nlp')).toHaveTextContent('Online'));
    expect(screen.getByTestId('status-api')).toHaveTextContent('Online');
    expect(screen.getByTestId('status-database')).toHaveTextContent('Online');
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/login');
  });

  it('shows the NLP service offline when degraded', async () => {
    mockApi({
      'POST /api/v1/auth/refresh': noSession,
      'GET /api/v1/health': () =>
        json(
          {
            status: 'degraded',
            service: 'api',
            checks: { database: { status: 'up' }, nlp: { status: 'down', error: 'unreachable' } },
          },
          503,
        ),
    });
    renderApp('/');
    expect(await screen.findByText('unreachable')).toBeInTheDocument();
    expect(screen.getByTestId('status-nlp')).toHaveTextContent('Offline');
  });
});
