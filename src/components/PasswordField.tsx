"use client";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { inputCls, labelCls } from "@/components/ui/classes";

/** Password input with show/hide toggle, 16px text (no iOS zoom), 44px tap. */
export function PasswordField({
  id, label = "Password", value, onChange, autoComplete = "current-password",
  hint, required = true, minLength,
}: {
  id: string;
  label?: string;
  value: string;
  onChange: (value: string) => void;
  autoComplete?: string;
  hint?: string;
  required?: boolean;
  minLength?: number;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className={labelCls}>{label}</label>
      <div className="relative mt-1">
        <input
          id={id}
          type={visible ? "text" : "password"}
          required={required}
          minLength={minLength}
          autoComplete={autoComplete}
          aria-describedby={hint ? `${id}-hint` : undefined}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className={`${inputCls} pr-12`}
        />
        <button
          type="button"
          aria-label={visible ? "Hide password" : "Show password"}
          aria-pressed={visible}
          onClick={() => setVisible(!visible)}
          className="absolute right-0 top-0 grid min-h-11 min-w-11 place-items-center rounded-md text-muted-foreground transition-colors duration-(--motion-fast) hover:bg-surface hover:text-foreground"
        >
          {visible ? <EyeOff size={19} /> : <Eye size={19} />}
        </button>
      </div>
      {hint ? <p id={`${id}-hint`} className="mt-1 text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export const PASSWORD_HINT = "At least 8 characters. Use a mix of letters and numbers.";
