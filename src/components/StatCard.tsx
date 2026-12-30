import { Link } from "react-router-dom";
import { Icon, type IconName } from "./Icon";

export function StatCard({
  icon,
  label,
  value,
  hint,
  to,
  tone = "navy",
}: {
  icon: IconName;
  label: string;
  value: string | number;
  hint?: string;
  to?: string;
  tone?: "navy" | "maroon" | "green";
}) {
  const content = (
    <>
      <span className={`stat-icon stat-icon-${tone}`}>
        <Icon name={icon} size={20} />
      </span>
      <span className="stat-copy">
        <span className="stat-label">{label}</span>
        <strong className="stat-value">{value}</strong>
        {hint ? <span className="stat-hint">{hint}</span> : null}
      </span>
      {to ? <Icon name="arrowRight" size={17} className="stat-arrow" /> : null}
    </>
  );

  if (to) {
    return (
      <Link to={to} className="stat-card stat-card-link">
        {content}
      </Link>
    );
  }
  return <div className="stat-card">{content}</div>;
}
