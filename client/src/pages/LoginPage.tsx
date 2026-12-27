import { Lock, Mail } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../services/api';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!email.trim() || !password) {
      setError('Please enter your email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const loggedUser = await login(email.trim(), password);
      setSuccess(`Welcome back, ${loggedUser.name}! Redirecting...`);
      setTimeout(() => {
        navigate(loggedUser.role === 'admin' ? '/admin' : '/match/demo');
      }, 300);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Login failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-md items-center px-4 py-12">
      <div className="w-full rounded-2xl border border-[#1E2530] bg-[#11151B] p-6 sm:p-8 shadow-[0_20px_50px_rgba(0,0,0,0.45)] space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-extrabold text-white">Welcome back</h1>
          <p className="text-sm text-[#94A3B8]">
            Log in to predict overs, join fan chat, and track your leaderboard rank.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-[#EF4444]/35 bg-[#EF4444]/10 px-4 py-2.5 text-xs sm:text-sm text-[#FCA5A5]">
            {error}
          </div>
        )}
        {success && (
          <div className="rounded-xl border border-[#00E676]/35 bg-[#00E676]/10 px-4 py-2.5 text-xs sm:text-sm text-[#A7F3D0]">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="login-email" className="block text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-[#64748B]" />
              <input
                id="login-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="fan@example.com"
                className="w-full rounded-xl border border-[#242C38] bg-[#090B0E] pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-[#64748B] focus:border-[#00E676] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="login-password" className="block text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-[#64748B]" />
              <input
                id="login-password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#242C38] bg-[#090B0E] pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-[#64748B] focus:border-[#00E676] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#00E676] py-2.5 text-sm font-bold text-[#06140C] hover:bg-[#1AF087] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting ? 'Signing in...' : 'Log in'}
          </button>
        </form>

        <p className="text-center text-xs text-[#94A3B8]">
          New to Krikbuzz Live?{' '}
          <Link to="/signup" className="font-semibold text-[#00E676] hover:underline">
            Create a fan account
          </Link>
        </p>
      </div>
    </div>
  );
}
