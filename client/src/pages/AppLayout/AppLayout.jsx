/**
 * APP LAYOUT: the frame of every page but login and sign-up: the navbar on top, the page below.
 * Log out asks first in a dialog, then ends the session and goes back to the public hut page.
 * If it fails the user stays logged in where they are, and the dialog says so.
 * A hiker who still has to change the password the staff generated (MH-07) sees no page until it is
 * changed: they are sent to Choose your password, and come back here after it.
 */
import { useState } from 'react';
import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { LogoutDialog } from '../../components/LogoutDialog/LogoutDialog.jsx';
import { Navbar } from '../../components/Navbar/Navbar.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useLogout } from '../../hooks/useLogout.js';
import { STAFF_ROLES } from '../../lib/roles.js';
import { StaffHikeAlerts } from './StaffHikeAlerts.jsx';
import styles from './AppLayout.module.css';

export function AppLayout() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { user, isLoading } = useAuth();
  const { logout, isPending } = useLogout();
  // null (closed), 'confirm' or 'failed'
  const [dialog, setDialog] = useState(null);
  // The page left by logging out. The router moves to the hut page a render after the user is
  // gone: drawn in between, a protected page would send the visitor to the login.
  const [leaving, setLeaving] = useState(null);
  if (leaving !== null && pathname !== leaving) setLeaving(null);

  if (user?.mustChangePassword) {
    return <Navigate to="/change-password" replace state={{ from: `${pathname}${search}` }} />;
  }

  const handleConfirm = async () => {
    if (!(await logout())) {
      setDialog('failed');
      return;
    }
    setDialog(null);
    if (pathname !== '/') setLeaving(pathname);
    navigate('/', { replace: true });
  };

  return (
    <div className={styles.app}>
      {/* Until the server says who is logged in, a logged-out navbar would flash. */}
      {!isLoading && <Navbar user={user} onLogout={() => setDialog('confirm')} />}
      <div className={styles.page}>{leaving === null && <Outlet />}</div>
      {STAFF_ROLES.includes(user?.role) && <StaffHikeAlerts key={user.id} />}
      {dialog && (
        <LogoutDialog
          pending={isPending}
          failed={dialog === 'failed'}
          onCancel={() => setDialog(null)}
          onConfirm={handleConfirm}
        />
      )}
    </div>
  );
}
