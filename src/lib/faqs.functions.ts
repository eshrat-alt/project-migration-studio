import { createServerFn } from "@tanstack/react-start";

export interface PublicFaq {
  id: string;
  question: string;
  answer: string;
  category: string;
}

// Public: active FAQs shown to shoppers on the site.
export const publicFaqs = createServerFn({ method: "GET" }).handler(async (): Promise<PublicFaq[]> => {
  const { cached } = await import("./cache.server");
  return cached("public:faqs", 5 * 60_000, ["faqs"], async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("faqs")
      .select("id, question, answer, category")
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });
    if (error) {
      const { logError } = await import("./logger.server");
      logError("publicFaqs failed", { error });
      return [];
    }
    return data ?? [];
  });
});
