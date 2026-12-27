import { cloneElement, useId, type ReactElement } from "react";
import type { Hint } from "@/content/help";
import { Help } from "@/components/help/Help";
import type { InputProps } from "./Input";

export type FormFieldProps = {
  label: string;
  hint?: Hint;
  htmlFor?: string;
  required?: boolean;
  description?: string;
  error?: string;
  children: ReactElement<InputProps>;
};

export function FormField({
  label, hint, htmlFor, required, description, error, children,
}: FormFieldProps) {
  const uid = useId();
  const control = children.props;
  const id = htmlFor ?? control.id ?? uid;
  const mandatory = required ?? control.required;
  const describedBy = [
    control["aria-describedby"],
    description && `${uid}-help`,
    error && `${uid}-error`,
  ].filter(Boolean).join(" ");

  return (
    <div className="grid min-w-0 gap-1.5 wrap-anywhere">
      <div className="flex items-center">
        <label htmlFor={id} className="font-medium">
          {label}
          {mandatory && <span aria-hidden="true" className="text-danger"> *</span>}
        </label>
        {hint && <Help hint={hint} />}
      </div>
      {cloneElement(children, {
        id,
        required: mandatory,
        "aria-describedby": describedBy || undefined,
        "aria-invalid": error ? true : control["aria-invalid"],
      })}
      {description && <p id={`${uid}-help`} className="text-sm text-secondary">{description}</p>}
      {error && <p id={`${uid}-error`} className="text-sm text-danger">Error: {error}</p>}
    </div>
  );
}
