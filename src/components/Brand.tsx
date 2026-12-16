export default function Brand({ light = false, markOnly = false }: { light?: boolean; markOnly?: boolean }) {
  return (
    <span className={`brand ${light ? "brand--light" : ""}`}>
      <svg className="brand__mark" viewBox="0 0 30 30" fill="none" aria-hidden="true">
        <path d="m5 20 7-15v20l-7-5Z" fill="currentColor" />
        <path d="m15 5 10 5v15L15 5Z" fill="currentColor" opacity=".65" />
        <path d="m15 15 10 10H15V15Z" fill="currentColor" />
      </svg>
      {!markOnly && <span>Atherva<span className="brand__domain"> Automations</span></span>}
    </span>
  );
}