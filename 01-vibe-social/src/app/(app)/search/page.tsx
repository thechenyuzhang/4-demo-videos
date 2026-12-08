import { requireUser } from "@/lib/session";
import { SearchView } from "@/components/search/search-view";

export const metadata = { title: "语义搜索" };

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  await requireUser();
  const { q } = await searchParams;
  return (
    <div className="mx-auto max-w-[1180px]">
      <SearchView key={q ?? ""} initialQuery={q ?? ""} />
    </div>
  );
}
