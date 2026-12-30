export function Badge({
  children,
  tone = "neutral",
}: {
  children: React.ReactNode;
  tone?: "neutral" | "success" | "warning" | "danger" | "navy" | "maroon";
}) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
