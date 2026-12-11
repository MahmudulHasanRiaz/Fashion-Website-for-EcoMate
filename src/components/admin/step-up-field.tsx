import { Field, inputCls } from "./ui";
/** Step-up password confirmation for sensitive owner actions (audit M9). */
export function StepUpField() {
  return (
    <Field label="Confirm your password" required
      hint="Sensitive change — re-enter your account password to confirm.">
      <input autoComplete="current-password" name="stepUpPassword" type="password"
        required className={inputCls} />
    </Field>
  );
}
