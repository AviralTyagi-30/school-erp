import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon";

type AlertKind = "info" | "success" | "warning" | "error";

export function Alert({
  kind = "info",
  title,
  children,
  action,
}: {
  kind?: AlertKind;
  title?: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  const icon: IconName = kind === "success" ? "check" : kind === "info" ? "shield" : "alert";
  return (
    <div className={`alert alert-${kind}`} role={kind === "error" ? "alert" : "status"}>
      <span className="alert-icon">
        <Icon name={icon} size={18} />
      </span>
      <div className="alert-content">
        {title ? <strong>{title}</strong> : null}
        <div>{children}</div>
      </div>
      {action ? <div className="alert-action">{action}</div> : null}
    </div>
  );
}
