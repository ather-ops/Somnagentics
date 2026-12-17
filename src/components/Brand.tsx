export default function Brand({ light = false, markOnly = false }: { light?: boolean; markOnly?: boolean }) {
  return <span className={`brand ${light ? "brand--light" : ""}`}><img className="brand__mark" src="/images/branding/somnagentics-mark.png" alt="" />{!markOnly && <span>Somnagentics</span>}</span>;
}
