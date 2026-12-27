import { Lock, Mail, User as UserIcon } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../services/api';

export function SignupPage() {
  const { signup } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (name.trim().length < 1) {
      setError('Please enter your display name.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    setSubmitting(true);
    try {
      const created = await signup(name.trim(), email.trim(), password);
      setSuccess(`Account created for ${created.name}! Entering live match...`);
      setTimeout(() => navigate('/match/demo'), 350);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Signup failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-10rem)] max-w-md items-center px-4 py-12">
      <div className="w-full rounded-2xl border border-[#1E2530] bg-[#11151B] p-6 sm:p-8 shadow-[0_20px_50px_rgba(0,0,0,0.45)] space-y-6">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-extrabold text-white">Join Krikbuzz Live</h1>
          <p className="text-sm text-[#94A3B8]">
            Create your free fan profile to compete on live over predictions and fan chat.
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
            <label htmlFor="signup-name" className="block text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              Display Name
            </label>
            <div className="relative">
              <UserIcon className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-[#64748B]" />
              <input
                id="signup-name"
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Shiven"
                className="w-full rounded-xl border border-[#242C38] bg-[#090B0E] pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-[#64748B] focus:border-[#00E676] focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="signup-email" className="block text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              Email
            </label>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-[#64748B]" />
              <input
                id="signup-email"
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
            <label htmlFor="signup-password" className="block text-xs font-semibold uppercase tracking-wider text-[#94A3B8]">
              Password
            </label>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3.5 top-2.5 h-4 w-4 text-[#64748B]" />
              <input
                id="signup-password"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Minimum 6 characters"
                className="w-full rounded-xl border border-[#242C38] bg-[#090B0E] pl-10 pr-3.5 py-2.5 text-sm text-white placeholder-[#64748B] focus:border-[#00E676] focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-[#00E676] py-2.5 text-sm font-bold text-[#06140C] hover:bg-[#1AF087] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {submitting ? 'Creating account...' : 'Create Fan Account'}
          </button>
        </form>

        <p className="text-center text-xs text-[#94A3B8]">
          Already registered?{' '}
          <Link to="/login" className="font-semibold text-[#00E676] hover:underline">
            Log in
          </Link>
        </p>
      </div>
    </div>
  );
}
