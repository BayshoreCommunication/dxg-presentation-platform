import { ImportView } from "@/components/ImportView";
import { onlyForSupportStaff } from "@/lib/clientAccess";

export const dynamic = "force-dynamic";

export default async function ImportPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // Support staff's screen, not Client access's (D-196) or a technician's (D-200).
  await onlyForSupportStaff();
  return <ImportView eventId={id} />;
}
