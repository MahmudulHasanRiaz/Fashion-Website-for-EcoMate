import { cardCls } from "./classes";
export function Card({ title, children, className = "" }: {
  title?: string; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={`${cardCls} ${className}`}>
      {title ? <h2 className="mb-2.5 text-sm font-bold leading-tight tracking-tight">{title}</h2> : null}
      {children}
    </section>
  );
}
