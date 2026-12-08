import { requireUser } from "@/lib/session";
import { CreateStudio } from "@/components/create/create-studio";

export const metadata = { title: "AI 创作工坊" };

export default async function CreatePage() {
  await requireUser();
  return (
    <div className="mx-auto max-w-[1240px]">
      <CreateStudio />
    </div>
  );
}
