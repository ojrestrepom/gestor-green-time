import type { ComponentPropsWithRef } from "react";

export type InputProps = ComponentPropsWithRef<"input">;

export function Input({ className = "", ...props }: InputProps) {
  const invalid = props["aria-invalid"];
  const border = invalid && invalid !== "false"
    ? "border-2 border-danger"
    : "border border-muted-foreground";

  return (
    <input
      {...props}
      className={`min-h-10 w-full min-w-0 rounded-lg bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground read-only:bg-background disabled:cursor-not-allowed disabled:bg-background disabled:text-muted-foreground ${border} ${className}`}
    />
  );
}
