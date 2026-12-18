import type { ComponentPropsWithRef } from "react";
import { CircleCheck, CircleAlert, TriangleAlert, Info } from "lucide-react";

const variants = {
  success: { icon: CircleCheck, style: "bg-success-soft text-success", label: "Éxito" },
  error: { icon: CircleAlert, style: "bg-danger-soft text-danger", label: "Error" },
  warning: { icon: TriangleAlert, style: "bg-warning-soft text-warning", label: "Advertencia" },
  info: { icon: Info, style: "bg-info-soft text-info", label: "Información" },
};

export type AlertProps = Omit<ComponentPropsWithRef<"div">, "role"> & {
  variant?: keyof typeof variants;
  role?: "alert" | "status";
};

export function Alert({
  variant = "info", title, children, className = "", ...props
}: AlertProps) {
  const { icon: Icon, style, label } = variants[variant];

  return (
    <div {...props} className={`flex items-start gap-3 rounded-lg p-4 text-sm ${style} ${className}`}>
      <Icon aria-hidden="true" className="size-5 shrink-0" />
      <div className="min-w-0 wrap-anywhere">
        <span className="sr-only">{label}: </span>
        {title && <p className="font-semibold">{title}</p>}
        {children}
      </div>
    </div>
  );
}
