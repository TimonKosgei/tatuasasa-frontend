import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { signUp } from '../../config/auth';

export default function SignUp() {
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  
  // State for Feedback Mechanisms
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState(''); // A. Success States (Inline Notifications)
  const [loading, setLoading] = useState(false);           // C. Loading Indicators
  const [validationTriggered, setValidationTriggered] = useState(false); // B. Form Validation styles

  // Client-side quick checks for visual styling (B. Form Validation)
  const isPasswordMismatch = validationTriggered && password !== confirmPassword;
  const isPasswordTooShort = validationTriggered && password.length > 0 && password.length < 6;

  const handleSignUp = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMessage('');
    setValidationTriggered(true);
    
    // B. Form Validation Guard
    if (password !== confirmPassword) {
      setError("Passwords do not match!");
      return;
    }
    if (password.length < 6) {
      setError("Password is too short! Must be at least 6 characters.");
      return;
    }
    
    setLoading(true); // C. Loading Indicators (Active state tracking)
    
   try {
  const response = await signUp(email, password, name);
    console.log("Sign up successful:", response);
    
    // Explicitly prompt the user to check their email
    setSuccessMessage("Account created successfully! Please check your email inbox to confirm your account."); 
    
    // Give them a bit more time (e.g., 3-4 seconds) to read it before routing away
    setTimeout(() => {
      navigate('/auth/login'); 
    }, 4000);
    
  } catch (err) {
      // B. Validation and Error Handling mapping based on API Response Status/Message
      if (err.status === 409 || err.message?.includes('already in use')) {
        setError("An account with this email address already exists. Please log in.");
      } else if (err.status === 500 || err.message?.includes('network')) {
        setError("Something went wrong. Please try again later.");
      } else {
        setError(err.message || "An unexpected error occurred.");
      }
    } finally {
      setLoading(false); // C. Restores input fields
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-12 bg-[var(--color-bg)]">
      <form className="w-full max-w-xl rounded-[32px] border border-[var(--color-line)] bg-white/95 p-10 shadow-[0_30px_60px_-30px_rgba(15,23,42,0.2)]" onSubmit={handleSignUp}>
        <h1 className="text-3xl font-bold tracking-tight">Tatua Sasa</h1>
        <h2 className="mt-3 text-sm font-semibold text-[var(--color-muted)]">Create an Account</h2>

        {/* B. Visual error container feedback */}
        {error && <p className="mt-6 text-center text-sm font-medium text-red-500 bg-red-50 border border-red-200 p-3 rounded-xl">{error}</p>}
        
        {/* A. Success State Alert Container */}
        {successMessage && <p className="mt-6 text-center text-sm font-medium text-green-600 bg-green-50 border border-green-200 p-3 rounded-xl">{successMessage}</p>}

        <div className="mt-8 flex flex-col gap-5">
          <label className="flex flex-col gap-3 text-sm font-semibold" htmlFor="name">
            Full Name:
            <input
              className="h-14 w-full rounded-[14px] border border-[var(--color-line)] bg-[var(--surface)] px-4 text-sm text-[var(--color-ink)] outline-none transition focus:border-[var(--color-ink)] focus:ring-4 focus:ring-[rgba(15,23,42,0.08)] disabled:opacity-50"
              type="text"
              id="name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              disabled={loading}
            />
          </label>

          <label className="flex flex-col gap-3 text-sm font-semibold" htmlFor="email">
            Email:
            <input
              className="h-14 w-full rounded-[14px] border border-[var(--color-line)] bg-[var(--surface)] px-4 text-sm text-[var(--color-ink)] outline-none transition focus:border-[var(--color-ink)] focus:ring-4 focus:ring-[rgba(15,23,42,0.08)] disabled:opacity-50"
              type="email"
              id="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              disabled={loading}
            />
          </label>

          <label className="flex flex-col gap-3 text-sm font-semibold" htmlFor="password">
            Password:
            <div className="relative">
              <input
                // B. Real-time red highlight style if password validation rules collapse
                className={`h-14 w-full rounded-[14px] border bg-[var(--surface)] px-4 pr-14 text-sm text-[var(--color-ink)] outline-none transition focus:ring-4 focus:ring-[rgba(15,23,42,0.08)] disabled:opacity-50 ${
                  isPasswordTooShort ? 'border-red-500 focus:border-red-500' : 'border-[var(--color-line)] focus:border-[var(--color-ink)]'
                }`}
                type={showPassword ? 'text' : 'password'}
                id="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                disabled={loading}
              />
              <button
                type="button"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--color-muted)] transition hover:text-[var(--color-ink)] disabled:opacity-50"
                onClick={() => setShowPassword(!showPassword)}
                disabled={loading}
              >
                {showPassword ? (
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9.88 9.88a3 3 0 1 0 4.24 4.24" /><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c7 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68" /><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3 7 10 7a9.74 9.74 0 0 0 5.39-1.61" /><line x1="2" x2="22" y1="2" y2="22" /></svg>
                ) : (
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" /><circle cx="12" cy="12" r="3" /></svg>
                )}
              </button>
            </div>
            {isPasswordTooShort && <span className="text-xs text-red-500 font-medium">Password must be at least 6 characters long.</span>}
          </label>

          <label className="flex flex-col gap-3 text-sm font-semibold" htmlFor="confirmPassword">
            Confirm Password:
            <input
              // B. Real-time red highlight style if validation fails
              className={`h-14 w-full rounded-[14px] border bg-[var(--surface)] px-4 text-sm text-[var(--color-ink)] outline-none transition focus:ring-4 focus:ring-[rgba(15,23,42,0.08)] disabled:opacity-50 ${
                isPasswordMismatch ? 'border-red-500 focus:border-red-500' : 'border-[var(--color-line)] focus:border-[var(--color-ink)]'
              }`}
              type={showPassword ? 'text' : 'password'}
              id="confirmPassword"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              required
              disabled={loading}
            />
            {isPasswordMismatch && <span className="text-xs text-red-500 font-medium">The verification password does not match.</span>}
          </label>
        </div>

        <div className="mt-8 flex items-center gap-3 text-sm text-[var(--color-muted)]">
          <span className="h-px flex-1 bg-[var(--color-line)]" />
          <span>or</span>
          <span className="h-px flex-1 bg-[var(--color-line)]" />
        </div>

        <button
          type="button"
          className="mt-6 flex w-full items-center justify-center gap-3 rounded-[14px] border border-[var(--color-line)] bg-[var(--surface)] px-4 py-4 text-sm font-semibold text-[var(--color-ink)] transition hover:bg-[var(--color-ink)] hover:text-[var(--color-bg)] disabled:opacity-50"
          onClick={()=>console.log("Google Sign Up Clicked")} // Placeholder for Google OAuth integration
          disabled={loading}
        >
          {/* Google SVG */}
          <svg viewBox="0 0 48 48" width="20" height="20">
            <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.7 17.74 9.5 24 9.5z" />
            <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
            <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
            <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
          </svg>
          Sign up with Google
        </button>

        {/* C. Loading Indicators: Disabled state toggle & Dynamic String Swap */}
        <button 
          type="submit" 
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-[14px] bg-[var(--color-ink)] px-4 py-4 text-sm font-semibold text-[var(--color-bg)] transition hover:opacity-95 disabled:opacity-50"
          disabled={loading}
        >
          {loading && (
            // Spinner SVG asset
            <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
          )}
          {loading ? 'Creating Account...' : 'Sign Up'}
        </button>

        <div className="mt-6 grid gap-2 text-sm text-[var(--color-muted)] text-center">
          <p>
            Already have an account? <Link to="/auth/login" className="font-semibold text-[var(--color-ink)] hover:underline">Log In</Link>
          </p>
        </div>
      </form>
    </div>
  );
}