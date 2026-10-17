import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Landmark,
  MailCheck,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  XCircle,
} from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router';
import { Logo } from '../../components/Layout';
import { Button, ErrorNote, Field, Input } from '../../components/ui';
import { api } from '../../lib/api';
import { useAuth } from '../../lib/auth';

function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_1.15fr] bg-surface-1 font-sans text-ink selection:bg-primary/20 selection:text-primary">
      {/* Left Form Column */}
      <div className="flex flex-col px-6 py-8 sm:px-12 justify-between">
        <div className="flex items-center justify-between">
          <Link to="/welcome" className="transition-transform hover:scale-105">
            <Logo />
          </Link>
          <Link
            to="/welcome"
            className="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface px-3 py-1 text-xs font-semibold text-ink-2 transition-all hover:border-primary/40 hover:text-ink hover:shadow-xs"
          >
            <ArrowLeft className="size-3.5" /> Back to Home
          </Link>
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-10">
          <div className="mb-2 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
            <Sparkles className="size-3.5" /> Ledja Intelligence
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink">{title}</h1>
          {subtitle && <p className="mt-2 text-sm text-ink-2 leading-relaxed">{subtitle}</p>}

          <div className="mt-8">{children}</div>

          {footer && <div className="mt-8 text-center text-sm text-ink-2">{footer}</div>}
        </div>

        {/* Footer Guarantee */}
        <div className="text-center text-[11px] text-muted font-medium py-2">
          © {new Date().getFullYear()} Ledja Inc. Bank-grade Argon2id encryption & privacy.
        </div>
      </div>

      {/* Right Brand & Product Showcase Panel */}
      <aside className="relative hidden overflow-hidden border-l border-line/60 bg-surface-2/60 lg:block">
        <BrandPanel />
      </aside>
    </div>
  );
}

function BankFavicon({ domain, name }: { domain: string; name: string }) {
  const [error, setError] = useState(false);
  if (error) return <Landmark className="size-3.5 text-primary" />;
  return (
    <img
      src={`https://www.google.com/s2/favicons?domain=${domain}&sz=64`}
      alt={name}
      className="size-4 rounded object-contain bg-white p-0.5"
      onError={() => setError(true)}
    />
  );
}

/** A world-class visual showcase of Ledja's multi-account intelligence */
function BrandPanel() {
  const banks = [
    { name: 'GTBank', domain: 'gtbank.com' },
    { name: 'Zenith Bank', domain: 'zenithbank.com' },
    { name: 'Access Bank', domain: 'accessbankplc.com' },
    { name: 'OPay', domain: 'opayweb.com' },
    { name: 'Kuda', domain: 'kuda.com' },
  ];

  return (
    <div className="relative flex h-full flex-col justify-between p-12 lg:p-14 overflow-hidden">
      {/* Background Decorative Lighting */}
      <div className="pointer-events-none absolute -top-32 -right-32 size-96 rounded-full bg-gradient-to-br from-primary/15 via-emerald-500/10 to-teal-500/5 blur-3xl opacity-80" />
      <div className="pointer-events-none absolute -bottom-32 -left-32 size-96 rounded-full bg-emerald-500/10 blur-3xl opacity-60" />
      <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(#e5e7eb_1px,transparent_1px)] [background-size:20px_20px] opacity-20" />

      {/* Top Headline & Vision */}
      <div className="relative z-10 max-w-lg">
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-semibold text-primary backdrop-blur-xs">
          <ShieldCheck className="size-3.5 text-primary" /> MULTI-ACCOUNT FINANCIAL CLARITY
        </div>
        <h2 className="mt-5 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl leading-tight">
          Every naira, accounted for. <br />
          <span className="bg-gradient-to-r from-primary via-emerald-600 to-teal-500 bg-clip-text text-transparent">
            With zero guesswork.
          </span>
        </h2>
        <p className="mt-3.5 text-sm leading-relaxed text-ink-2">
          Connect your GTBank, Zenith, Access, and wallet statements into one real-time ledger. Ledja decodes cryptic narrations, eliminates hidden fee leaks, and gives you complete control.
        </p>

        {/* Connected Bank Badges */}
        <div className="mt-6 flex flex-wrap items-center gap-2 text-xs font-semibold">
          <span className="text-muted text-[11px] font-medium mr-1">Direct Parsing Support:</span>
          {banks.map((b, idx) => (
            <div key={idx} className="flex items-center gap-1.5 rounded-lg border border-line bg-surface/80 px-2.5 py-1 text-ink shadow-2xs backdrop-blur-md">
              <BankFavicon domain={b.domain} name={b.name} />
              <span>{b.name}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Showcase Dashboard Card */}
      <div className="relative z-10 my-auto rounded-2xl border border-line bg-surface p-6 shadow-xl backdrop-blur-xl">
        <div className="flex items-center justify-between border-b border-line pb-4">
          <div className="flex items-center gap-2">
            <div className="flex size-7 items-center justify-center rounded-lg bg-good/10 text-good">
              <TrendingUp className="size-4" />
            </div>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-muted">Reconciled Net Worth</span>
              <div className="text-xl font-bold tracking-tight text-ink">₦4,850,420.00</div>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full bg-good/10 px-2.5 py-1 text-xs font-semibold text-good">
            <Check className="size-3" /> 100% Reconciled
          </span>
        </div>

        {/* Live Narration Cleaning Feed */}
        <div className="mt-4 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-muted uppercase tracking-wider">
            <span>Live Counterparty Cleaner</span>
            <span className="text-emerald-600">Auto-Categorised</span>
          </div>

          {[
            { raw: "POS WEB PURCHASE NETFLIX.COM LOS GATOS", clean: "Netflix Subscriptions", amount: "−₦5,500.00", category: "Entertainment" },
            { raw: "NIP/TRF/FROM/JOHN DOE/GTB/009182371", clean: "John Doe Transfer", amount: "+₦150,000.00", category: "Income", inflow: true },
            { raw: "VALUE ADDED TAX SMS ALERT CHARGE 29MAR26", clean: "GTBank SMS Fee", amount: "−₦522.00", category: "Bank Charge" },
          ].map((item, idx) => (
            <div key={idx} className="flex items-center justify-between gap-2 rounded-xl border border-line/60 bg-surface-2/40 p-2.5 text-xs">
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-ink">{item.clean}</div>
                <div className="truncate font-mono text-[10px] text-muted">{item.raw}</div>
              </div>
              <span className={`font-mono font-semibold ${item.inflow ? 'text-good-text' : 'text-ink'}`}>
                {item.amount}
              </span>
            </div>
          ))}
        </div>

        {/* Quote Callout */}
        <div className="mt-4 rounded-xl border border-primary/20 bg-primary/5 p-3.5 text-xs">
          <div className="flex items-center gap-1.5 font-bold text-primary">
            <Sparkles className="size-3.5" /> Ledja AI Insight:
          </div>
          <p className="mt-1 text-ink text-[11px] leading-relaxed">
            "Switching SMS alerts to email across your 3 accounts will save <strong>₦14,880 annually</strong>."
          </p>
        </div>
      </div>

      {/* Trust Micro Indicators Bar */}
      <div className="relative z-10 flex items-center justify-between border-t border-line/60 pt-6 text-xs text-muted">
        <div className="flex items-center gap-1.5">
          <CheckCircle2 className="size-4 text-good" /> Argon2id Password Derivation
        </div>
        <div className="flex items-center gap-1.5">
          <CheckCircle2 className="size-4 text-good" /> Read-Only AI Tools
        </div>
        <div className="flex items-center gap-1.5">
          <CheckCircle2 className="size-4 text-good" /> Zero Data Selling
        </div>
      </div>
    </div>
  );
}

function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        type={show ? 'text' : 'password'}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        required
        className="pr-10"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-1 text-muted hover:text-ink transition-colors"
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
}

/** Mirrors the server policy so people see problems before submitting. */
export function passwordProblems(pw: string, email = ''): string[] {
  const p: string[] = [];
  if (pw.length < 10) p.push('at least 10 characters');
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) p.push('a letter and a number');
  const local = email.split('@')[0]?.toLowerCase();
  if (local && local.length > 2 && pw.toLowerCase().includes(local)) p.push('not containing your email');
  return p;
}

function PasswordChecklist({ password, email }: { password: string; email?: string }) {
  const hasMinLength = password.length >= 10;
  const hasLetterAndNumber = /[A-Za-z]/.test(password) && /\d/.test(password);
  const local = email?.split('@')[0]?.toLowerCase();
  const noEmail = !(local && local.length > 2 && password.toLowerCase().includes(local));

  if (!password) {
    return <span className="text-xs text-muted">Must be at least 10 characters with letters & numbers.</span>;
  }

  return (
    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium transition-colors ${
          hasMinLength ? 'bg-good/10 text-good-text' : 'bg-surface-2 text-muted'
        }`}
      >
        {hasMinLength ? <Check className="size-3" /> : <span className="size-1.5 rounded-full bg-muted" />} 10+ Chars
      </span>
      <span
        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium transition-colors ${
          hasLetterAndNumber ? 'bg-good/10 text-good-text' : 'bg-surface-2 text-muted'
        }`}
      >
        {hasLetterAndNumber ? <Check className="size-3" /> : <span className="size-1.5 rounded-full bg-muted" />} Letters & Numbers
      </span>
      {local && local.length > 2 && (
        <span
          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-medium transition-colors ${
            noEmail ? 'bg-good/10 text-good-text' : 'bg-red-500/10 text-red-600'
          }`}
        >
          {noEmail ? <Check className="size-3" /> : <XCircle className="size-3" />} No Email Handle
        </span>
      )}
    </div>
  );
}

export function Login() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);
  const notice = (location.state as { notice?: string } | null)?.notice;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await login(email, password);
      navigate((location.state as { from?: string } | null)?.from ?? '/', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Welcome back"
      subtitle="Sign in to your Ledja account to manage your finances."
      footer={
        <>
          New to Ledja?{' '}
          <Link to="/register" className="font-semibold text-primary underline underline-offset-4 hover:text-primary-hover">
            Create a free account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {notice && (
          <div className="flex items-center gap-2 rounded-xl bg-good/10 px-3.5 py-2.5 text-xs font-semibold text-good-text">
            <CheckCircle2 className="size-4 shrink-0" />
            {notice}
          </div>
        )}
        <ErrorNote error={error} />
        <Field label="Email Address">
          {(id) => (
            <Input
              id={id}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              required
              autoFocus
            />
          )}
        </Field>
        <Field label="Password">
          {(id) => <PasswordInput id={id} value={password} onChange={setPassword} autoComplete="current-password" />}
        </Field>
        <div className="flex justify-end">
          <Link to="/forgot-password" className="text-xs font-medium text-ink-2 hover:text-ink hover:underline">
            Forgot password?
          </Link>
        </div>
        <Button type="submit" variant="primary" className="w-full h-11 text-sm font-semibold shadow-md shadow-primary/20" loading={loading}>
          Sign In
        </Button>
      </form>
    </AuthShell>
  );
}

export function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (passwordProblems(password, email).length)
      return setError(new Error(`Password needs ${passwordProblems(password, email).join(', ')}.`));
    setLoading(true);
    setError(null);
    try {
      await register(name, email, password);
      navigate('/accounts?welcome=1', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title="Create your account"
      subtitle="Free forever starter plan. Strict privacy & zero third-party selling."
      footer={
        <>
          Already have an account?{' '}
          <Link to="/login" className="font-semibold text-primary underline underline-offset-4 hover:text-primary-hover">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <ErrorNote error={error} />
        <Field label="Full Name">
          {(id) => (
            <Input
              id={id}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="name"
              placeholder="e.g. John Doe"
              required
              autoFocus
            />
          )}
        </Field>
        <Field label="Email Address">
          {(id) => (
            <Input
              id={id}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              required
            />
          )}
        </Field>
        <Field label="Password" hint={<PasswordChecklist password={password} email={email} />}>
          {(id) => <PasswordInput id={id} value={password} onChange={setPassword} autoComplete="new-password" />}
        </Field>
        <Button type="submit" variant="primary" className="w-full h-11 text-sm font-semibold shadow-md shadow-primary/20" loading={loading}>
          Create Free Account
        </Button>
      </form>
    </AuthShell>
  );
}

export function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      await api('/auth/forgot-password', { method: 'POST', body: { email } });
      setSent(true);
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  const back = (
    <Link to="/login" className="inline-flex items-center gap-1 font-semibold text-ink hover:text-primary">
      <ArrowLeft className="size-4" /> Back to sign in
    </Link>
  );

  if (sent) {
    return (
      <AuthShell title="Check your inbox" footer={back}>
        <div className="flex gap-3 rounded-2xl border border-line bg-surface p-5 shadow-xs">
          <MailCheck className="size-6 shrink-0 text-good" />
          <p className="text-xs leading-relaxed text-ink-2">
            If an account exists for <strong className="text-ink">{email}</strong>, we've sent a secure link to reset your password. It expires in 30 minutes. Check your spam folder if you don't see it.
          </p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your email address and we'll send you a secure link to choose a new password."
      footer={back}
    >
      <form onSubmit={submit} className="space-y-4">
        <ErrorNote error={error} />
        <Field label="Email Address">
          {(id) => (
            <Input
              id={id}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              autoComplete="email"
              placeholder="you@example.com"
              required
              autoFocus
            />
          )}
        </Field>
        <Button type="submit" variant="primary" className="w-full h-11 text-sm font-semibold shadow-md shadow-primary/20" loading={loading}>
          Send Reset Link
        </Button>
      </form>
    </AuthShell>
  );
}

export function ResetPassword() {
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password !== confirm) return setError(new Error('Passwords do not match.'));
    if (passwordProblems(password).length)
      return setError(new Error(`Password needs ${passwordProblems(password).join(', ')}.`));
    setLoading(true);
    setError(null);
    try {
      await api('/auth/reset-password', { method: 'POST', body: { token, password } });
      navigate('/login', { replace: true, state: { notice: 'Password updated successfully. Please sign in with your new password.' } });
    } catch (err) {
      setError(err);
    } finally {
      setLoading(false);
    }
  };

  if (!token) {
    return (
      <AuthShell
        title="Link incomplete"
        footer={
          <Link to="/forgot-password" className="font-semibold text-primary underline underline-offset-4">
            Request a new reset link
          </Link>
        }
      >
        <p className="text-sm text-ink-2">This reset link is missing its security token. Open the link from your email again, or request a new one.</p>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password" subtitle="For your security, updating your password signs you out on every device.">
      <form onSubmit={submit} className="space-y-4">
        <ErrorNote error={error} />
        <Field label="New Password" hint={<PasswordChecklist password={password} />}>
          {(id) => <PasswordInput id={id} value={password} onChange={setPassword} autoComplete="new-password" />}
        </Field>
        <Field label="Confirm New Password">
          {(id) => <PasswordInput id={id} value={confirm} onChange={setConfirm} autoComplete="new-password" />}
        </Field>
        <Button type="submit" variant="primary" className="w-full h-11 text-sm font-semibold shadow-md shadow-primary/20" loading={loading}>
          Update Password
        </Button>
        {!!error && (
          <p className="text-center text-xs text-ink-2 pt-2">
            Link expired?{' '}
            <Link to="/forgot-password" className="font-semibold text-primary underline underline-offset-4">
              Request a new link
            </Link>
          </p>
        )}
      </form>
    </AuthShell>
  );
}

