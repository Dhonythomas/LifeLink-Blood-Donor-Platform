import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button.jsx';
import { LogoMark } from '../../components/Logo.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { homeFor } from '../../lib/format.js';

export default function NotFound() {
  const { user } = useAuth();
  return (
    <main id="main" className="grid min-h-screen place-items-center px-6 text-center">
      <div>
        <LogoMark className="mx-auto size-14" />
        <p className="mt-6 font-display text-6xl font-semibold text-stone-900">404</p>
        <h1 className="mt-2 font-display text-xl font-semibold text-stone-900">This page does not exist</h1>
        <p className="mx-auto mt-2 max-w-sm text-[15px] text-stone-600">The link may be broken or the page may have moved.</p>
        <div className="mt-6 flex justify-center gap-2">
          <Button as={Link} to={user ? homeFor(user.role) : '/'}>{user ? 'Go to my dashboard' : 'Back to home'}</Button>
        </div>
      </div>
    </main>
  );
}
