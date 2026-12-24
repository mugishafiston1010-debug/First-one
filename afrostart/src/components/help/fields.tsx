import { COUNTRIES } from "@/lib/countries";

type V = Record<string, string> | undefined;

export function Field({ label, name, error, hint, required, ...rest }: { label: string; name: string; error?: string; hint?: string; required?: boolean } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={name} className="label">{label}{!required && <span className="font-normal text-muted"> (optional)</span>}</label>
      <input id={name} name={name} className="input text-base sm:text-sm" required={required} aria-invalid={!!error} aria-describedby={error || hint ? `${name}-note` : undefined} {...rest} />
      {error ? <p id={`${name}-note`} className="error">{error}</p> : hint ? <p id={`${name}-note`} className="hint">{hint}</p> : null}
    </div>
  );
}

/** Name, phone and country: all we need to answer someone. */
export function PersonFields({ errors: e = {}, values: v }: { errors?: Record<string, string>; values?: V }) {
  return (
    <>
      <input type="text" name="company" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden="true" />
      <Field label="Your name" name="name" required maxLength={80} autoComplete="name" error={e.name} defaultValue={v?.name} />
      <Field label="Phone number (WhatsApp if you have it)" name="phone" type="tel" required maxLength={30} autoComplete="tel" placeholder="+250 788 123 456" error={e.phone} defaultValue={v?.phone} />
      <div>
        <label htmlFor="country" className="label">Country</label>
        <select id="country" name="country" defaultValue={v?.country ?? ""} className="input text-base sm:text-sm" required aria-invalid={!!e.country}>
          <option value="" disabled>Choose…</option>
          {COUNTRIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        {e.country && <p className="error">{e.country}</p>}
      </div>
    </>
  );
}

export function Check({ name, error, defaultChecked, children }: { name: string; error?: string; defaultChecked?: boolean; children: React.ReactNode }) {
  return (
    <div>
      <label className="flex items-start gap-3 text-sm leading-6 text-ink">
        <input type="checkbox" name={name} defaultChecked={defaultChecked} className="mt-1 h-4 w-4 shrink-0 accent-brand-600" aria-invalid={!!error} />
        <span>{children}</span>
      </label>
      {error && <p className="error">{error}</p>}
    </div>
  );
}

export function FormAlert({ children }: { children?: React.ReactNode }) {
  return children ? <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm font-medium text-red-700">{children}</p> : null;
}
