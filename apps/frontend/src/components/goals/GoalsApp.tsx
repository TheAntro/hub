import { useEffect, useMemo, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Toaster } from "@/components/ui/sonner";
import type { GoalView } from "@/lib/goals/service";
import { GoalCard } from "./GoalCard";
import { GoalDialog } from "./GoalDialog";
import { useGoals } from "./api";

interface GoalsAppProps {
  initialGoals: GoalView[];
}

function GoalsContent({ onCreate }: { onCreate: () => void }) {
  const goalsQuery = useGoals();
  const goals = goalsQuery.data ?? [];
  const active = goals.filter((goal) => goal.status === "active");
  const accomplished = goals.filter((goal) => goal.status === "accomplished");

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <h2 className="text-2xl font-semibold text-mist-300">Goals</h2>
        </div>
        <Button type="button" onClick={onCreate}>
          New goal
        </Button>
      </div>

      {goals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-border/70 p-10 text-center">
          <p className="text-lg font-medium text-mist-300">No goals yet</p>
        </div>
      ) : (
        <div className="space-y-8">
          {active.length > 0 && (
            <div className="space-y-4">
              {active.map((goal) => (
                <GoalCard key={goal.id} goal={goal} />
              ))}
            </div>
          )}

          {accomplished.length > 0 && (
            <section className="space-y-3">
              <h3 className="text-xs font-medium tracking-wide text-mist-500 uppercase">
                Accomplished
              </h3>
              <div className="space-y-3">
                {accomplished.map((goal) => (
                  <GoalCard key={goal.id} goal={goal} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

export function GoalsApp({ initialGoals }: GoalsAppProps) {
  const [createOpen, setCreateOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  useEffect(() => {
    setHydrated(true);
  }, []);
  const queryClient = useMemo(() => {
    const client = new QueryClient({
      defaultOptions: {
        queries: {
          staleTime: 30_000,
          refetchOnWindowFocus: true,
        },
      },
    });
    client.setQueryData(["goals"], initialGoals);
    return client;
  }, [initialGoals]);

  return (
    <QueryClientProvider client={queryClient}>
      <div data-hydrated={hydrated ? "true" : undefined}>
        <GoalsContent onCreate={() => setCreateOpen(true)} />
        {createOpen && (
          <GoalDialog open={createOpen} onOpenChange={setCreateOpen} mode="create" />
        )}
        <Toaster richColors />
      </div>
    </QueryClientProvider>
  );
}
