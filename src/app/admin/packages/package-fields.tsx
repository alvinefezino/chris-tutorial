import { Field } from "@/components/ui/field";

type Pkg = {
  id?: string; name?: string; description?: string | null; kind?: string; pricing?: string; price_kobo?: number;
  discount_percent?: number; duration_days?: number; levels?: number[] | null; carryover_only?: boolean; is_available?: boolean;
  subjectIds?: string[];
};

export function PackageFields({ p = {}, subjects }: { p?: Pkg; subjects: { id: string; name: string }[] }) {
  const k = p.id ?? "new";
  const select = "min-h-11 w-full rounded-control border border-border bg-surface px-3 text-base";
  return (
    <>
      {p.id ? <input type="hidden" name="id" value={p.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" id={`name-${k}`} name="name" defaultValue={p.name} required />
        <Field label="Description" id={`desc-${k}`} name="description" defaultValue={p.description ?? ""} />
        <div className="space-y-1.5">
          <label htmlFor={`kind-${k}`} className="block text-sm font-semibold">Type</label>
          <select id={`kind-${k}`} name="kind" defaultValue={p.kind ?? "single"} className={select}>
            <option value="single">Individual subject</option>
            <option value="multiple">Multiple selected subjects</option>
            <option value="bundle">All-subject bundle</option>
            <option value="custom">Custom carryover combination</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor={`pricing-${k}`} className="block text-sm font-semibold">Pricing</label>
          <select id={`pricing-${k}`} name="pricing" defaultValue={p.pricing ?? "fixed"} className={select}>
            <option value="fixed">One price for the whole package</option>
            <option value="per_subject">Price per subject (student chooses)</option>
          </select>
        </div>
        <Field label="Price (NGN)" id={`price-${k}`} name="price_naira" type="number" min={1} step="0.01" defaultValue={p.price_kobo ? p.price_kobo / 100 : undefined} required />
        <Field label="Discount (%)" id={`disc-${k}`} name="discount_percent" type="number" min={0} max={100} step={1} defaultValue={p.discount_percent ?? 0} required />
        <Field label="Duration (days)" id={`dur-${k}`} name="duration_days" type="number" min={1} step={1} defaultValue={p.duration_days ?? 30} required />
        <Field label="Levels" id={`lvl-${k}`} name="levels" defaultValue={(p.levels ?? []).join(",")} hint="Blank means every level. Carryover students ignore level limits." />
      </div>
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Included subjects</legend>
        <div className="flex flex-wrap gap-x-6">
          {subjects.map((s) => (
            <label key={s.id} className="flex min-h-11 items-center gap-2 text-sm font-semibold">
              <input type="checkbox" name="subjects" value={s.id} defaultChecked={p.subjectIds?.includes(s.id)} className="size-5" />
              {s.name}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-wrap gap-6">
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="is_available" defaultChecked={p.is_available ?? true} className="size-5" /> Available to students
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="carryover_only" defaultChecked={p.carryover_only ?? false} className="size-5" /> Carryover students only
        </label>
      </div>
    </>
  );
}
