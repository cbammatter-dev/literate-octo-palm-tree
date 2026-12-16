export default function PageHeader({ title, subtitle, actions }) {
  return (
    <div className="page-toolbar">
      <div>
        <h1>{title}</h1>
        {subtitle ? <p className="page-sub">{subtitle}</p> : null}
      </div>
      {actions ? <div className="table-actions">{actions}</div> : null}
    </div>
  );
}
