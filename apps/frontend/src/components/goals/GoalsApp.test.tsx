import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GoalsApp } from "./GoalsApp";
import { errorText } from "./api";
import {
  fakeClient,
  jsonResponse,
  makeGoal,
  makeTask,
  resetFakeClient,
} from "@/test/goals-mocks";

vi.mock("@/lib/api", async () => {
  const { fakeClient } = await import("@/test/goals-mocks");
  return { client: fakeClient };
});

describe("GoalsApp", () => {
  beforeEach(() => {
    resetFakeClient();
    fakeClient.goals.$get.mockResolvedValue(jsonResponse({ goals: [] }));
  });

  it("renders goals from initial data without a loading flash", () => {
    const goal = makeGoal({
      title: "Marathon",
      tasks: [makeTask({ title: "Run", done: 1, totalDone: 1 })],
    });
    render(<GoalsApp initialGoals={[goal]} />);

    expect(screen.getByText("Marathon")).toBeTruthy();
    expect(screen.getAllByText("Run").length).toBeGreaterThan(0);
    expect(screen.getByText("1/3")).toBeTruthy();
    expect(screen.queryByText(/loading/i)).toBeNull();
  });

  it("renders a friendly empty state", () => {
    render(<GoalsApp initialGoals={[]} />);
    expect(screen.getByText("No goals yet")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "New goal" }),
    ).toBeTruthy();
  });

  it("optimistically increments on mark done and settles from the response", async () => {
    const user = userEvent.setup();
    const initial = makeGoal({
      id: "goal-1",
      tasks: [makeTask({ id: "task-1", title: "Run", done: 1, totalDone: 1 })],
    });
    render(<GoalsApp initialGoals={[initial]} />);

    let resolveRequest!: (response: Response) => void;
    fakeClient.tasks[":id"].completions.$post.mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveRequest = resolve;
      }),
    );

    await user.click(screen.getByRole("button", { name: /done/i }));
    await waitFor(() => expect(screen.getByText("2/3")).toBeTruthy());

    const settled = makeGoal({
      id: "goal-1",
      tasks: [
        makeTask({
          id: "task-1",
          title: "Run",
          done: 2,
          totalDone: 2,
          lastCompletion: { id: "completion-2", completedAt: new Date().toISOString() },
        }),
      ],
    });
    resolveRequest(jsonResponse({ goal: settled }, 201));

    await waitFor(() =>
      expect(screen.getByLabelText("Undo completion")).toBeTruthy(),
    );
    expect(screen.getByText("2/3")).toBeTruthy();
    expect(fakeClient.tasks[":id"].completions.$post).toHaveBeenCalledWith({
      param: { id: "task-1" },
    });
  });

  it("rolls back the optimistic increment and toasts on error", async () => {
    const user = userEvent.setup();
    const initial = makeGoal({
      id: "goal-1",
      tasks: [makeTask({ id: "task-1", title: "Run", done: 1, totalDone: 1 })],
    });
    render(<GoalsApp initialGoals={[initial]} />);

    let resolveRequest!: (response: Response) => void;
    fakeClient.tasks[":id"].completions.$post.mockReturnValue(
      new Promise<Response>((resolve) => {
        resolveRequest = resolve;
      }),
    );

    await user.click(screen.getByRole("button", { name: /done/i }));
    await waitFor(() => expect(screen.getByText("2/3")).toBeTruthy());

    resolveRequest(jsonResponse({ error: "goal_window_ended" }, 409));

    await waitFor(() => expect(screen.getByText("1/3")).toBeTruthy());
    await waitFor(() =>
      expect(
        screen.getByText("The goal's set time has ended - continue it to keep tracking"),
      ).toBeTruthy(),
    );
  });

  it("undoes the last completion using lastCompletion id", async () => {
    const user = userEvent.setup();
    const initial = makeGoal({
      id: "goal-1",
      tasks: [
        makeTask({
          id: "task-1",
          title: "Run",
          done: 1,
          totalDone: 1,
          lastCompletion: {
            id: "completion-1",
            completedAt: "2026-12-29T10:00:00.000Z",
          },
        }),
      ],
    });
    render(<GoalsApp initialGoals={[initial]} />);

    const afterUndo = makeGoal({
      id: "goal-1",
      tasks: [makeTask({ id: "task-1", title: "Run", done: 0, totalDone: 0 })],
    });
    fakeClient.tasks[":id"].completions[":completionId"].$delete.mockResolvedValue(
      jsonResponse({ goal: afterUndo }),
    );

    await user.click(screen.getByLabelText("Undo completion"));

    await waitFor(() => expect(screen.getByText("0/3")).toBeTruthy());
    expect(
      fakeClient.tasks[":id"].completions[":completionId"].$delete,
    ).toHaveBeenCalledWith({
      param: { id: "task-1", completionId: "completion-1" },
    });
    expect(screen.queryByLabelText("Undo completion")).toBeNull();
  });

  it("maps API error codes to human text", () => {
    expect(errorText("goal_closed")).toBe("This goal is already closed");
    expect(errorText("goal_window_ended")).toBe(
      "The goal's set time has ended - continue it to keep tracking",
    );
    expect(errorText("not_found")).toBe("Not found");
    expect(errorText("invalid_request", ["title: Required"])).toBe("title: Required");
  });

  it("validates, displays server issues, and creates a goal", async () => {
    const user = userEvent.setup();
    render(<GoalsApp initialGoals={[]} />);

    await user.click(screen.getByRole("button", { name: "New goal" }));
    const dialog = screen.getByRole("dialog");

    await user.click(within(dialog).getByRole("button", { name: "Create goal" }));
    expect(within(dialog).getByText("Title is required")).toBeTruthy();
    expect(fakeClient.goals.$post).not.toHaveBeenCalled();

    await user.type(within(dialog).getByLabelText("Title"), "Run a marathon");
    fakeClient.goals.$post.mockResolvedValueOnce(
      jsonResponse(
        {
          error: "invalid_request",
          issues: ["title: String must contain at most 200 character(s)"],
        },
        400,
      ),
    );
    await user.click(within(dialog).getByRole("button", { name: "Create goal" }));
    await waitFor(() =>
      expect(
        within(dialog).getByText("title: String must contain at most 200 character(s)"),
      ).toBeTruthy(),
    );

    const created = makeGoal({
      id: "goal-created",
      title: "Run a marathon",
      description: "Build a base",
    });
    fakeClient.goals.$post.mockResolvedValueOnce(jsonResponse({ goal: created }, 201));
    await user.clear(within(dialog).getByLabelText("Description"));
    await user.type(within(dialog).getByLabelText("Description"), "Build a base");
    await user.click(within(dialog).getByRole("button", { name: "Create goal" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText("Run a marathon")).toBeTruthy();
    expect(fakeClient.goals.$post).toHaveBeenLastCalledWith({
      json: {
        title: "Run a marathon",
        description: "Build a base",
        durationMonths: 3,
      },
    });
  });
});
