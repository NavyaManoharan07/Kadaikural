export function Button({ children, variant = "primary", className = "", type = "button", ...props }) {
  const variants = {
    primary: "bg-primary text-white hover:bg-primary-dark",
    secondary: "border border-green-200 bg-green-50 text-primary hover:bg-green-100",
    ghost: "border border-slate-200 bg-transparent text-slate-800 hover:bg-slate-50",
  };

  return (
    <button
      type={type}
      className={`inline-flex min-h-12 items-center justify-center rounded-lg px-4 py-2 text-sm font-semibold transition-colors ${variants[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}

export function Badge({ children, tone = "neutral", className = "" }) {
  const tones = {
    neutral: "bg-slate-100 text-slate-700",
    success: "bg-green-100 text-green-800",
    credit: "bg-amber-100 text-amber-900",
  };

  return (
    <span className={`inline-flex min-h-7 items-center rounded-full px-2.5 py-1 text-xs font-semibold ${tones[tone]} ${className}`}>
      {children}
    </span>
  );
}

export function Card({ children, className = "", as: Component = "section" }) {
  return (
    <Component className={`rounded-2xl border border-line bg-white shadow-card ${className}`}>
      {children}
    </Component>
  );
}
