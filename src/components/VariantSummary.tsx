export default function VariantSummary({ name, description }: { name: string; description?: string }) {
  return (
    <div className="selected-variant" aria-live="polite">
      <h2>{name}</h2>
      {description && <p>{description}</p>}
    </div>
  );
}
