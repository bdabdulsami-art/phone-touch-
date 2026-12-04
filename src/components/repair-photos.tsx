import { useState } from "react";
import { Camera, X } from "lucide-react";
import { uploadRepairImage } from "@/lib/api";
import { compressShopPhoto } from "@/lib/image";
import { errMsg } from "@/lib/domain";
import { dataUrlToFile, isNativeApp, takeNativePhoto } from "@/lib/native";

/**
 * صور الجهاز بعد الإصلاح: المحل يرفع صورة واحدة على الأقل (حد أقصى ٥)
 * قبل إنهاء الصيانة. الرفع بنفس مسار صورة المحل: ضغط على الجهاز، ثم
 * تخزين في Vercel Blob عن طريق uploadRepairImage، والرابط بس اللي بيتخزن
 * على الطلب (الصور نفسها مش بتتبعت مع طلب تغيير الحالة).
 */
export function RepairPhotosPicker({
  orderId,
  urls,
  onChange,
  disabled,
}: {
  orderId: number;
  urls: string[];
  onChange: (urls: string[]) => void;
  disabled?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const native = isNativeApp();

  async function takePhoto() {
    if (urls.length >= 5 || disabled) return;
    try {
      const dataUrl = await takeNativePhoto();
      if (!dataUrl) return;
      const file = await dataUrlToFile(dataUrl);
      await pick(file); // نفس المسار الحالي: compressShopPhoto → uploadRepairImage → Blob
    } catch (e) {
      setError(errMsg(e));
    }
  }

  async function pick(file: File) {
    if (urls.length >= 5 || disabled) return;
    setBusy(true);
    setError("");
    try {
      const data = await compressShopPhoto(file);
      const res = await uploadRepairImage({ data: { orderId, data } });
      onChange([...urls, res.imageUrl]);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">صور الجهاز بعد الإصلاح ({urls.length}/٥)</p>
      <p className="text-xs text-muted">صورة واحدة على الأقل قبل إنهاء الصيانة، عشان العميل يشوف الجهاز اتصلح.</p>
      {urls.length ? (
        <div className="grid grid-cols-3 gap-2">
          {urls.map((src, i) => (
            <div key={`${src}-${i}`} className="relative">
              <img src={src} alt="الجهاز بعد الإصلاح" className="h-24 w-full rounded-lg object-cover" />
              <button
                type="button"
                aria-label="حذف الصورة"
                disabled={disabled}
                onClick={() => onChange(urls.filter((_, j) => j !== i))}
                className="absolute left-1 top-1 grid size-6 place-items-center rounded-full bg-bg-elev text-danger disabled:opacity-40"
              >
                <X className="size-4" />
              </button>
            </div>
          ))}
        </div>
      ) : null}
      {urls.length < 5 ? (
        <>
          {native ? (
            <button
              type="button"
              onClick={() => void takePhoto()}
              disabled={disabled || busy}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-md border border-line bg-bg-elev text-sm font-medium disabled:opacity-40"
            >
              <Camera className="size-4" strokeWidth={1.75} />
              التقط صورة بالكاميرا
            </button>
          ) : null}
          <label className="flex h-11 cursor-pointer items-center justify-center gap-2 rounded-md border border-line bg-bg-elev text-sm font-medium">
            <Camera className="size-4" strokeWidth={1.75} />
            {busy ? "بنرفع الصورة..." : native ? "أو اختر من المعرض" : "أضف صورة للجهاز بعد الإصلاح"}
            <input
              type="file"
              accept="image/*"
              className="sr-only"
              disabled={disabled || busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                e.target.value = "";
                void pick(file);
              }}
            />
          </label>
        </>
      ) : null}
      {error ? <p className="text-sm text-danger">{error}</p> : null}
    </div>
  );
}
