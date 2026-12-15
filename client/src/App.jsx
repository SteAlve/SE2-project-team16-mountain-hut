/**
 * APP: the root of the client, the only file that knows every page.
 * It holds the router, with one route for each page, inside the AuthProvider (who is logged in).
 * Login, sign-up and the password pages have their own layout; every other page sits under the
 * navbar (AppLayout).
 * A protected page is wrapped in RequireRole, with the words the login shows ("Log in to <page>.").
 * Any other address shows Page not found; the server keeps the same list of pages
 * (server/src/clientPages.js) to answer those addresses with 404.
 * Not here: data, logic, the markup of a screen (that is pages/).
 */
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AuthProvider } from './hooks/AuthProvider.js';
import { ROLES, STAFF_ROLES } from './lib/roles.js';
import { bookingRouteKey } from './lib/availabilitySearch.js';
import { ActiveHikesPage } from './pages/ActiveHikesPage/ActiveHikesPage.jsx';
import { AppLayout } from './pages/AppLayout/AppLayout.jsx';
import { BookTablePage } from './pages/BookTablePage/BookTablePage.jsx';
import { ChangePasswordPage } from './pages/ChangePasswordPage/ChangePasswordPage.jsx';
import { ForgotPasswordPage } from './pages/ForgotPasswordPage/ForgotPasswordPage.jsx';
import { HomePage } from './pages/HomePage/HomePage.jsx';
import { LoginPage } from './pages/LoginPage/LoginPage.jsx';
import { NewReservationPage } from './pages/NewReservationPage/NewReservationPage.jsx';
import { NotFoundPage } from './pages/NotFoundPage/NotFoundPage.jsx';
import { MyBookingsPage } from './pages/MyBookingsPage/MyBookingsPage.jsx';
import { MyHikesPage } from './pages/MyHikesPage/MyHikesPage.jsx';
import { RequireRole } from './pages/RequireRole.jsx';
import { ResetPasswordPage } from './pages/ResetPasswordPage/ResetPasswordPage.jsx';
import { SignUpPage } from './pages/SignUpPage/SignUpPage.jsx';
import { SlotsPage } from './pages/SlotsPage/SlotsPage.jsx';
import { StaffOnlyPage } from './pages/StaffOnlyPage/StaffOnlyPage.jsx';

function BookTableRoute() {
  const location = useLocation();
  return <BookTablePage key={bookingRouteKey(location.search)} />;
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/signup" element={<SignUpPage />} />
          {/* The password (MH-07): the reset by email is open; the change needs a login. */}
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/change-password" element={<ChangePasswordPage />} />
          <Route element={<AppLayout />}>
            <Route path="/" element={<HomePage />} />
            {/* Public: anyone sees the availability; the page itself asks to log in to book. */}
            <Route path="/book" element={<BookTableRoute />} />
            {/* Only hikers have bookings: the staff goes back to its start page. */}
            <Route
              path="/bookings"
              element={
                <RequireRole roles={[ROLES.HIKER]} page="see your bookings">
                  <MyBookingsPage />
                </RequireRole>
              }
            />
            {/* Only hikers have hikes (MH-20): the staff goes back to its start page. */}
            <Route
              path="/hikes"
              element={
                <RequireRole roles={[ROLES.HIKER]} page="see your hikes">
                  <MyHikesPage />
                </RequireRole>
              }
            />
            <Route
              path="/slots"
              element={
                <RequireRole roles={STAFF_ROLES} page="see the slots and tables" denied={<StaffOnlyPage />}>
                  <SlotsPage />
                </RequireRole>
              }
            />
            <Route
              path="/reservations/new"
              element={
                <RequireRole roles={STAFF_ROLES} page="enter a reservation" denied={<StaffOnlyPage />}>
                  <NewReservationPage />
                </RequireRole>
              }
            />
            {/* The active hikes of all hikers (MH-21): the employee and the warden. */}
            <Route
              path="/hikes/active"
              element={
                <RequireRole roles={STAFF_ROLES} page="see the active hikes" denied={<StaffOnlyPage />}>
                  <ActiveHikesPage />
                </RequireRole>
              }
            />
            {/* Any other address (issue #284): Page not found, at the address that was typed. */}
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}
