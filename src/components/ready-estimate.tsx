import { READY_ESTIMATES, type ReadyEstimateId } from "@/lib/domain";

/** اختيار الوقت المتوقع لاستلام الجهاز — شرائح جاهزة،
 * «هحدد بعد الفحص» هي الافتراضي (يعني من غير وقت متحدد). */
export function ReadyEstimatePicker({
  value,
  onChange,
  disabled,
}: {
  value: ReadyEstimateId;
  onChange: (id: ReadyEstimateId) => void;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">الوقت المتوقع للاستلام</p>
      <div className="flex flex-wrap gap-2">
        {READY_ESTIMATES.map((item) => (
          <button
            key={item.id}
            type="button"
            disabled={disabled}
            aria-pressed={value === item.id}
            onClick={() => onChange(item.id)}
            className={`h-10 rounded-md px-3 text-sm font-medium ${value === item.id ? "bg-pine text-pine-ink" : "border border-line bg-bg"}`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <p className="text-xs text-muted">وقت تقريبي، والمحل ممكن يعدّله بعد الفحص.</p>
    </div>
  );
}
