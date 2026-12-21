import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import AsciiBackground from './AsciiBackground';

export default function ProtectedRoute({ children }) {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return (
      <div className="relative min-h-[100dvh] w-full flex items-center justify-center bg-black text-white">
        <AsciiBackground opacity={0.45} maxCount={40} />
        <p className="relative z-10 text-[12px] uppercase tracking-[0.2em] text-white drop-shadow-[0_0_10px_rgba(255,255,255,0.65)]">
          Verifying session...
        </p>
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return children;
}
