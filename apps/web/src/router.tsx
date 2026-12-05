import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
} from '@tanstack/react-router';
import { AppLayout } from './components/AppLayout';
import { ExplorePage } from './pages/ExplorePage';
import { MyMeetingsPage } from './pages/MyMeetingsPage';
import { CreateMeetingPage } from './pages/CreateMeetingPage';
import { EditMeetingPage } from './pages/EditMeetingPage';
import { MeetingDetailsPage } from './pages/MeetingDetailsPage';
import { SettingsPage } from './pages/SettingsPage';
import { UserSettingsPage } from './pages/UserSettingsPage';
import { PublicProfilePage } from './pages/PublicProfilePage';
import { LoginPage } from './pages/LoginPage';
import { RegisterPage } from './pages/RegisterPage';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { VerifyEmailPage } from './pages/VerifyEmailPage';
import { PrivacyPolicyPage } from './pages/PrivacyPolicyPage';
import { TermsOfServicePage } from './pages/TermsOfServicePage';
import { AdminReportsPage } from './pages/AdminReportsPage';

const rootRoute = createRootRoute({
  component: () => (
    <AppLayout>
      <Outlet />
    </AppLayout>
  ),
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  component: ExplorePage,
});

const myMeetingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/my-meetings',
  component: MyMeetingsPage,
});

const newMeetingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/meetings/new',
  validateSearch: (search: Record<string, unknown>): { from?: string } =>
    typeof search.from === 'string' && search.from.trim() ? { from: search.from } : {},
  component: CreateMeetingPage,
});

const meetingDetailsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/meetings/$meetingId',
  component: MeetingDetailsPage,
});

const editMeetingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/meetings/$meetingId/edit',
  component: EditMeetingPage,
});

const settingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/settings',
  component: SettingsPage,
});

const userSettingsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/profile',
  component: UserSettingsPage,
});

const publicProfileRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/users/$userId',
  component: PublicProfilePage,
});

const loginRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/login',
  validateSearch: (search: Record<string, unknown>): { oauthError?: string } =>
    typeof search.oauthError === 'string' ? { oauthError: search.oauthError } : {},
  component: LoginPage,
});

const registerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/register',
  component: RegisterPage,
});

const forgotPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/forgot-password',
  component: ForgotPasswordPage,
});

const resetPasswordRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/reset-password',
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === 'string' ? search.token : undefined,
  }),
  component: ResetPasswordPage,
});

const verifyEmailRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/verify-email',
  validateSearch: (search: Record<string, unknown>) => ({
    token: typeof search.token === 'string' ? search.token : undefined,
  }),
  component: VerifyEmailPage,
});

const privacyRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/privacy',
  component: PrivacyPolicyPage,
});

const termsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/terms',
  component: TermsOfServicePage,
});

const adminReportsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/admin/reports',
  component: AdminReportsPage,
});

const routeTree = rootRoute.addChildren([
  indexRoute,
  myMeetingsRoute,
  newMeetingRoute,
  meetingDetailsRoute,
  editMeetingRoute,
  settingsRoute,
  userSettingsRoute,
  publicProfileRoute,
  loginRoute,
  registerRoute,
  forgotPasswordRoute,
  resetPasswordRoute,
  verifyEmailRoute,
  privacyRoute,
  termsRoute,
  adminReportsRoute,
]);

export const router = createRouter({ routeTree });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
