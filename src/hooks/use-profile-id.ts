import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

/** Id da pessoa logada (para saber quais mensagens são suas). */
export function useProfileId(): string | null {
  const { data } = useQuery({
    queryKey: ["auth", "uid"],
    queryFn: async () => (await supabase.auth.getUser()).data.user?.id ?? null,
    staleTime: Infinity,
  });
  return data ?? null;
}
