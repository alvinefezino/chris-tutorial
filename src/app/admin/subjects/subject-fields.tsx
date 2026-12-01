import { Field } from "@/components/ui/field";

type Subject = {
  id?: string;
  code?: string;
  name?: string;
  description?: string | null;
  levels?: number[];
  is_available?: boolean;
  requires_approval?: boolean;
};

export function SubjectFields({ s = {} }: { s?: Subject }) {
  const key = s.id ?? "new";
  return (
    <>
      {s.id ? <input type="hidden" name="id" value={s.id} /> : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Code" id={`code-${key}`} name="code" defaultValue={s.code} required />
        <Field label="Name" id={`name-${key}`} name="name" defaultValue={s.name} required />
      </div>
      <Field label="Description" id={`description-${key}`} name="description" defaultValue={s.description ?? ""} />
      <Field
        label="Levels"
        id={`levels-${key}`}
        name="levels"
        defaultValue={(s.levels ?? [100]).join(",")}
        hint="Comma separated, for example 100 or 100,200."
        required
      />
      <div className="flex flex-wrap gap-6">
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="is_available" defaultChecked={s.is_available ?? true} className="size-5" />
          Open for registration
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold">
          <input type="checkbox" name="requires_approval" defaultChecked={s.requires_approval ?? false} className="size-5" />
          Registration needs approval
        </label>
      </div>
    </>
  );
}
