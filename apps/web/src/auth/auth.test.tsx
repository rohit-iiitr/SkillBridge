import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { json, mockApi, renderApp } from '../test/utils';

const user = {
  id: 'u1',
  email: 'asha@example.com',
  name: 'Asha Rao',
  role: 'candidate',
  createdAt: '2026-12-13T00:00:00.000Z',
};

const profile = {
  targetRoles: ['Frontend Engineer'],
  location: 'Pune',
  remotePref: 'hybrid',
  hoursPerWeek: 6,
  experienceYears: 2,
};

const noSession = () => json({ error: { message: 'No active session' } }, 401);
const me = () => json({ user, profile });

function fill(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } });
}

describe('authentication flow', () => {
  it('sends anonymous visitors from a protected page to login', async () => {
    mockApi({ 'POST /api/v1/auth/refresh': noSession });
    renderApp('/profile');
    expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
  });

  it('logs in and lands on the profile page', async () => {
    let submitted: unknown;
    mockApi({
      'POST /api/v1/auth/refresh': noSession,
      'POST /api/v1/auth/login': ({ body }) => {
        submitted = body;
        return json({ user, accessToken: 'token' });
      },
      'GET /api/v1/me': me,
    });
    renderApp('/profile');

    await screen.findByLabelText('Email');
    fill('Email', user.email);
    fill('Password', 'password123');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('heading', { name: 'Your profile' })).toBeInTheDocument();
    expect(await screen.findByText(user.email)).toBeInTheDocument();
    expect(submitted).toEqual({ email: user.email, password: 'password123' });
  });

  it('shows an alert when the credentials are wrong', async () => {
    mockApi({
      'POST /api/v1/auth/refresh': noSession,
      'POST /api/v1/auth/login': () =>
        json({ error: { message: 'Invalid email or password' } }, 401),
    });
    renderApp('/login');

    await screen.findByLabelText('Email');
    fill('Email', user.email);
    fill('Password', 'wrong-password');
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
  });

  it('shows validation issues next to the register fields', async () => {
    mockApi({
      'POST /api/v1/auth/refresh': noSession,
      'POST /api/v1/auth/register': () =>
        json(
          {
            error: {
              message: 'Validation failed',
              issues: [{ path: 'password', message: 'Password must be at least 8 characters' }],
            },
          },
          400,
        ),
    });
    renderApp('/register');

    await screen.findByLabelText('Full name');
    fill('Full name', user.name);
    fill('Email', user.email);
    fill('Password', 'short');
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    expect(await screen.findByText('Password must be at least 8 characters')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('logs out back to the login page', async () => {
    let loggedOut = false;
    mockApi({
      'POST /api/v1/auth/refresh': () => json({ user, accessToken: 'token' }),
      'GET /api/v1/me': me,
      'POST /api/v1/auth/logout': () => {
        loggedOut = true;
        return new Response(null, { status: 204 });
      },
    });
    renderApp('/profile');

    fireEvent.click(await screen.findByRole('button', { name: 'Log out' }));

    expect(await screen.findByRole('heading', { name: /welcome back/i })).toBeInTheDocument();
    expect(loggedOut).toBe(true);
  });
});
