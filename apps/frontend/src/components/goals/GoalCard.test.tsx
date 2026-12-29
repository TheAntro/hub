import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { GoalsApp } from "./GoalsApp";
import { windowLabel } from "@/lib/goals/labels";
import {
  fakeClient,
  jsonResponse,
  makeGoal,
  makePeriod,
  makeTask,
  resetFakeClient,
} from "@/test/goals-mocks";

vi.mock("@/lib/api", async () => {
  const { fakeClient } = await import("@/test/goals-mocks");
  return { client: fakeClient };
});

describe("goal and task interactions", () => {
  beforeEach(() => {
    resetFakeClient();
    fakeClient.goals.$get.mockResolvedValue(jsonResponse({ goals: [] }));
  });

  it("adds, edits, and deletes a task", async () => {
    const user = userEvent.setup();
    const initial = makeGoal({ id: "goal-1", title: "Marathon", tasks: [] });
    render(<GoalsApp initialGoals={[initial]} />);

    await user.click(screen.getByRole("button", { name: "Add task" }));
    let dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Add task" }));
    expect(within(dialog).getByText("Title is required")).toBeTruthy();

    await user.type(within(dialog).getByLabelText("Title"), "Read");
    const withTask = makeGoal({
      id: "goal-1",
      title: "Marathon",
      tasks: [makeTask({ id: "task-new", title: "Read", targetCount: 3 })],
    });
    fakeClient.goals[":goalId"].tasks.$post.mockResolvedValue(
      jsonResponse({ goal: withTask }, 201),
    );
    await user.click(within(dialog).getByRole("button", { name: "Add task" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getAllByText("Read").length).toBeGreaterThan(0);
    expect(screen.getByText("3x / week")).toBeTruthy();
    expect(fakeClient.goals[":goalId"].tasks.$post).toHaveBeenCalledWith({
      param: { goalId: "goal-1" },
      json: { title: "Read", cadence: "weekly", targetCount: 3 },
    });

    await user.click(screen.getByLabelText("Task actions for Read"));
    await user.click(await screen.findByRole("menuitem", { name: "Edit" }));
    dialog = await screen.findByRole("dialog");
    const slider = within(dialog).getByRole("slider");
    slider.focus();
    await user.keyboard("{ArrowRight}{ArrowRight}");
    await waitFor(() => expect(within(dialog).getByText("5x / week")).toBeTruthy());

    const updatedTask = makeTask({ id: "task-new", title: "Read", targetCount: 5 });
    const withUpdated = makeGoal({
      id: "goal-1",
      title: "Marathon",
      tasks: [updatedTask],
    });
    fakeClient.tasks[":id"].$patch.mockResolvedValue(jsonResponse({ goal: withUpdated }));
    await user.click(within(dialog).getByRole("button", { name: "Save changes" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(screen.getByText("5x / week")).toBeTruthy();
    expect(fakeClient.tasks[":id"].$patch).toHaveBeenCalledWith({
      param: { id: "task-new" },
      json: { title: "Read", cadence: "weekly", targetCount: 5 },
    });

    await user.click(screen.getByLabelText("Task actions for Read"));
    await user.click(await screen.findByRole("menuitem", { name: "Delete" }));
    dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Delete task")).toBeTruthy();
    fakeClient.tasks[":id"].$delete.mockResolvedValue(
      jsonResponse({ goal: makeGoal({ id: "goal-1", title: "Marathon", tasks: [] }) }),
    );
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));

    await waitFor(() => expect(screen.queryByText("Read")).toBeNull());
    expect(fakeClient.tasks[":id"].$delete).toHaveBeenCalledWith({
      param: { id: "task-new" },
    });
  });

  it("closes a goal from the review dialog and moves it to accomplished", async () => {
    const user = userEvent.setup();
    const endDate = new Date(Date.now() - 4 * 86_400_000).toISOString();
    const task = makeTask({
      id: "task-1",
      title: "Run",
      done: 1,
      totalDone: 1,
      attainment: 0.5,
      periods: [makePeriod({ done: 1, target: 3, capped: 1, closed: true })],
    });
    const dueGoal = makeGoal({
      id: "goal-due",
      title: "Due goal",
      endDate,
      reviewDue: true,
      tasks: [task],
    });
    const detailed = makeGoal({
      id: "goal-due",
      title: "Due goal",
      endDate,
      reviewDue: true,
      tasks: [{ ...task }],
    });
    fakeClient.goals[":id"].$get.mockResolvedValue(jsonResponse({ goal: detailed }));
    render(<GoalsApp initialGoals={[dueGoal]} />);

    expect(screen.getByText("Time to review")).toBeTruthy();
    expect(screen.getByText("ended 4 days ago")).toBeTruthy();

    await user.click(screen.getByLabelText("Goal actions for Due goal"));
    await user.click(await screen.findByRole("menuitem", { name: "Review" }));

    const dialog = await screen.findByRole("dialog");
    await waitFor(() =>
      expect(within(dialog).getByText("Due goal")).toBeTruthy(),
    );
    expect(within(dialog).getByText("50%")).toBeTruthy();
    expect(within(dialog).getByText("Dec 28 - Jan 3")).toBeTruthy();
    expect(fakeClient.goals[":id"].$get).toHaveBeenCalledWith({
      param: { id: "goal-due" },
    });

    const closedGoal = makeGoal({
      id: "goal-due",
      title: "Due goal",
      endDate,
      status: "accomplished",
      closedAt: new Date().toISOString(),
      reviewDue: false,
      tasks: [{ ...task }],
    });
    fakeClient.goals[":id"].close.$post.mockResolvedValue(
      jsonResponse({ goal: closedGoal }),
    );
    await user.click(within(dialog).getByRole("button", { name: "Close goal" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() =>
      expect(screen.getByRole("heading", { name: "Accomplished" })).toBeTruthy(),
    );
    expect(screen.getByText("Due goal")).toBeTruthy();
    expect(screen.queryByText("Time to review")).toBeNull();
    expect(fakeClient.goals[":id"].close.$post).toHaveBeenCalledWith({
      param: { id: "goal-due" },
    });
  });

  it("continues a goal for two months and clears the review badge", async () => {
    const user = userEvent.setup();
    const endDate = new Date(Date.now() - 2 * 86_400_000).toISOString();
    const task = makeTask({ id: "task-1", title: "Run", done: 1, totalDone: 1 });
    const dueGoal = makeGoal({
      id: "goal-due",
      title: "Due goal",
      endDate,
      reviewDue: true,
      tasks: [task],
    });
    fakeClient.goals[":id"].$get.mockResolvedValue(
      jsonResponse({ goal: makeGoal({ ...dueGoal }) }),
    );
    render(<GoalsApp initialGoals={[dueGoal]} />);

    expect(screen.getByText("Time to review")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Review" }));

    const dialog = await screen.findByRole("dialog");
    await waitFor(() =>
      expect(within(dialog).getByText("Due goal")).toBeTruthy(),
    );

    await user.click(
      within(dialog).getByRole("combobox", { name: "Continue duration" }),
    );
    await user.click(await screen.findByRole("option", { name: "2 months" }));

    const extendedEnd = new Date(Date.now() + 61 * 86_400_000).toISOString();
    const continued = makeGoal({
      id: "goal-due",
      title: "Due goal",
      endDate: extendedEnd,
      reviewDue: false,
      tasks: [task],
    });
    fakeClient.goals[":id"].continue.$post.mockResolvedValue(
      jsonResponse({ goal: continued }),
    );
    await user.click(within(dialog).getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(screen.queryByText("Time to review")).toBeNull());
    expect(fakeClient.goals[":id"].continue.$post).toHaveBeenCalledWith({
      param: { id: "goal-due" },
      json: { durationMonths: 2 },
    });
    expect(screen.queryByText(/ended 2 days ago/)).toBeNull();
    expect(screen.getByText(windowLabel(extendedEnd, new Date()))).toBeTruthy();
  });

  it("shows completion history and undoes a completion by id", async () => {
    const user = userEvent.setup();
    const task = makeTask({
      id: "task-1",
      title: "Run",
      done: 2,
      totalDone: 2,
      lastCompletion: {
        id: "completion-2",
        completedAt: "2026-12-29T10:05:00.000Z",
      },
      periods: [makePeriod({ done: 2, target: 3, capped: 2 })],
      completions: [
        { id: "completion-1", completedAt: "2026-12-28T08:00:00.000Z" },
        { id: "completion-2", completedAt: "2026-12-29T10:05:00.000Z" },
      ],
    });
    const goal = makeGoal({ id: "goal-1", title: "Marathon", tasks: [task] });
    fakeClient.goals[":id"].$get.mockResolvedValue(jsonResponse({ goal }));
    render(<GoalsApp initialGoals={[goal]} />);

    await user.click(screen.getByLabelText("Task actions for Run"));
    await user.click(await screen.findByRole("menuitem", { name: "History" }));

    const dialog = await screen.findByRole("dialog");
    await waitFor(() =>
      expect(within(dialog).getByText("Dec 29, 2026, 12:05")).toBeTruthy(),
    );
    expect(within(dialog).getByText("Dec 28, 2026, 10:00")).toBeTruthy();
    expect(within(dialog).getByText("Dec 28 - Jan 3")).toBeTruthy();

    const updatedTask = makeTask({
      id: "task-1",
      title: "Run",
      done: 1,
      totalDone: 1,
      lastCompletion: {
        id: "completion-1",
        completedAt: "2026-12-28T08:00:00.000Z",
      },
      periods: [makePeriod({ done: 1, target: 3, capped: 1 })],
      completions: [{ id: "completion-1", completedAt: "2026-12-28T08:00:00.000Z" }],
    });
    fakeClient.tasks[":id"].completions[":completionId"].$delete.mockResolvedValue(
      jsonResponse({ goal: makeGoal({ id: "goal-1", title: "Marathon", tasks: [updatedTask] }) }),
    );

    const undoButtons = within(dialog).getAllByRole("button", { name: "Undo" });
    await user.click(undoButtons[0]!);

    await waitFor(() =>
      expect(
        fakeClient.tasks[":id"].completions[":completionId"].$delete,
      ).toHaveBeenCalledWith({
        param: { id: "task-1", completionId: "completion-2" },
      }),
    );
    await waitFor(() =>
      expect(within(dialog).queryByText("Dec 29, 2026, 12:05")).toBeNull(),
    );
  });
});
