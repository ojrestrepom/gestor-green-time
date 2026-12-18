import type { ComponentPropsWithRef } from "react";
import { LoaderCircle, type LucideIcon } from "lucide-react";

const variants = {
  primary: "bg-primary text-surface enabled:hover:bg-primary-hover",
  secondary: "border border-muted-foreground bg-surface text-foreground enabled:hover:bg-background",
  danger: "bg-danger text-surface enabled:hover:brightness-90",
  ghost: "bg-transparent text-secondary enabled:hover:bg-primary-soft",
};

const sizes = {
  sm: "min-h-8 px-3 py-1",
  md: "min-h-10 px-4 py-2",
  lg: "min-h-11 px-5 py-2",
};

export type ButtonProps = ComponentPropsWithRef<"button"> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
  loading?: boolean;
  loadingText?: string;
  icon?: LucideIcon;
};

export function Button({
  variant = "primary", size = "md", type = "button", loading = false,
  loadingText, icon: Icon, disabled, className = "", children, ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || props["aria-busy"]}
      className={`inline-flex max-w-full items-center justify-center gap-2 rounded-lg text-sm font-medium wrap-anywhere enabled:cursor-pointer enabled:active:scale-95 disabled:cursor-not-allowed disabled:not-aria-busy:opacity-60 ${variants[variant]} ${sizes[size]} ${className}`}
    >
      {loading ? (
        <LoaderCircle aria-hidden="true" className="size-4 shrink-0 motion-safe:animate-spin" />
      ) : Icon && (
        <Icon aria-hidden="true" className="size-4 shrink-0" />
      )}
      {loading ? loadingText || children || "Procesando" : children}
    </button>
  );
}
